import asyncio, base64, io, json, os, re, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import edge_tts
from supabase import create_client

def load_env(path=".env.local"):
    env = {}
    if Path(path).exists():
        for line in Path(path).read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env

VOICES_F = ["en-US-AvaMultilingualNeural", "en-US-EmmaMultilingualNeural", "en-CA-ClaraNeural"]
VOICES_M = ["en-US-AndrewMultilingualNeural", "en-US-BrianMultilingualNeural", "en-CA-LiamNeural"]
COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#a78bfa"]
GEMINI_VISION_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
]

def get_font(size):
    for f in ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"]:
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()

def clean_spoken(t):
    t = re.sub(r"\*+|_+|#", "", t)
    t = re.sub(r"^\s*(?:Speaker\s*\d+|Woman|Man|Manager|Host|Interviewer|Employee|Colleague|Sarah|Mark|John|David|Lisa|Anna|Tom|Alex|Mike|Emily)(?:\s*\([^)]*\))?\s*:\s*", "", t, flags=re.I)
    t = re.sub(r"\[(?:pause|laughs?|sighs?|music|tone|inaudible)[^\]]*\]", "", t, flags=re.I)
    t = re.sub(r"\((?:laughs?|sighs?|chuckles?|clears throat|pauses?|smiling|nervously|excitedly)[^)]*\)", "", t, flags=re.I)
    return re.sub(r"\s{2,}", " ", t).strip()

def parse_turns(script):
    script = re.sub(r"\s+(?=(?:\*\*|\[)?(?:Speaker\s*\d+|Woman|Man|Manager|Host|Interviewer|Employee|Colleague)(?:\s*\([^)]*\))?(?:\*\*|\])?\s*:)", "\n", str(script or ""), flags=re.I)
    turns = []
    for raw in script.splitlines():
        line = raw.strip().replace("**", "").replace("__", "")
        if not line:
            continue
        m = re.match(r"^\[?([A-Za-z][A-Za-z0-9 ()_.-]{0,38})\]?:\s*(.+)$", line)
        if m:
            sp = re.sub(r"[\[\]*]", "", m.group(1)).strip()
            txt = clean_spoken(m.group(2))
            if txt:
                turns.append((sp, txt))
        elif turns:
            txt = clean_spoken(line)
            if txt:
                turns[-1] = (turns[-1][0], turns[-1][1] + " " + txt)
    return turns

def _norm_gender(val):
    low = str(val or "").strip().lower()
    if low in ("f", "female", "woman", "girl"):
        return "female"
    if low in ("m", "male", "man", "boy"):
        return "male"
    return None

def _infer_gender_from_name(sp):
    low = str(sp or "").lower()
    if any(k in low for k in ["woman", "female", "sarah", "lisa", "anna", "clara", "emily", "maria", "kate", "maya", "rachel", "susan", "claire", "priya", "hannah", "sophie", "jenny", "ava", "emma"]):
        return "female"
    if any(k in low for k in ["man", "male", "john", "mark", "david", "mike", "alex", "tom", "daniel", "james", "ryan", "liam", "kevin", "paul", "chris", "andrew", "brian"]):
        return "male"
    return None

def resolve_speakers_and_voices(speakers, content=None, voices_override=None):
    """Resolve exact gender ('female'|'male') and distinct TTS voice per speaker.
    Priority: --voices CLI override > content.speaker_profiles > name heuristic > alternating balance.
    """
    profiles = []
    if isinstance(content, dict) and isinstance(content.get("speaker_profiles"), list):
        profiles = [p for p in content["speaker_profiles"] if isinstance(p, dict)]

    override_seq = []
    if voices_override:
        override_seq = [_norm_gender(x) for x in str(voices_override).split(",")]

    genders = {}
    voices = {}
    fi, mi = 0, 0

    for idx, sp in enumerate(speakers):
        g = None
        if idx < len(override_seq) and override_seq[idx]:
            g = override_seq[idx]

        if not g and profiles:
            sp_low = sp.strip().lower()
            for p in profiles:
                p_label = str(p.get("label") or "").strip().lower()
                p_name = str(p.get("name") or "").strip().lower()
                p_role = str(p.get("role") or "").strip().lower()
                if sp_low in (p_label, p_name, p_role) or (p_name and p_name in sp_low):
                    g = _norm_gender(p.get("gender"))
                    if g:
                        break
            if not g and idx < len(profiles):
                g = _norm_gender(profiles[idx].get("gender"))

        if not g:
            g = _infer_gender_from_name(sp)

        if not g:
            g = "female" if fi <= mi else "male"

        genders[sp] = g
        if g == "female":
            voices[sp] = VOICES_F[fi % len(VOICES_F)]
            fi += 1
        else:
            voices[sp] = VOICES_M[mi % len(VOICES_M)]
            mi += 1

    return voices, genders

def _is_generic_speaker_label(sp):
    low = re.sub(r"\([^)]*\)", "", str(sp or "")).strip().lower()
    if not low:
        return True
    if re.match(r"^speaker\s*[a-z0-9]+$", low):
        return True
    return low in ("woman", "man", "manager", "host", "interviewer", "employee", "colleague", "person", "speaker")

def _clean_fallback_label(sp):
    m = re.search(r"\(([^)]+)\)", str(sp or ""))
    if m and m.group(1).strip():
        return m.group(1).strip()[:20]
    return str(sp or "Speaker").strip()[:20]

def resolve_speaker_display_names(speakers, turns, content=None, env=None):
    """Map raw transcript speaker keys to real names (e.g. 'Brenda', 'Mark', 'Arthur') for video pills."""
    profiles = []
    if isinstance(content, dict) and isinstance(content.get("speaker_profiles"), list):
        profiles = [p for p in content["speaker_profiles"] if isinstance(p, dict)]

    names = {}
    for idx, sp in enumerate(speakers):
        # 1. speaker_profiles match
        if profiles:
            sp_low = sp.strip().lower()
            for p in profiles:
                p_label = str(p.get("label") or "").strip().lower()
                p_name = str(p.get("name") or "").strip()
                p_role = str(p.get("role") or "").strip().lower()
                if p_name and (sp_low in (p_label, p_name.lower(), p_role) or (p_name.lower() in sp_low)):
                    names[sp] = p_name
                    break
            if sp not in names and idx < len(profiles):
                p_name = str(profiles[idx].get("name") or "").strip()
                if p_name:
                    names[sp] = p_name
        # 2. Already a real name
        if sp not in names and not _is_generic_speaker_label(sp):
            names[sp] = re.sub(r"\s*\([^)]*\)\s*", "", sp).strip()[:20]

    # 3. If any speaker still has a generic label, ask Gemini to extract names from the transcript
    missing = [sp for sp in speakers if sp not in names]
    if missing and turns and env:
        api_key = env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY") or ""
        if api_key:
            transcript_excerpt = "\n".join(f"{sp}: {txt}" for sp, txt in turns)[:3500]
            prompt = (
                "Extract the real first name of each speaker in this dialogue if mentioned in the conversation "
                "(e.g., when another speaker addresses them by name). "
                f"Speakers to identify: {json.dumps(speakers)}.\n"
                "Return ONLY valid JSON: {\"names\": [{\"label\": \"...\", \"name\": \"FirstName or empty string\"}]}.\n"
                "Never invent names that do not appear in the dialogue.\n\n"
                f"Dialogue:\n{transcript_excerpt}"
            )
            for model in GEMINI_VISION_MODELS:
                try:
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
                    body = {
                        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                        "generationConfig": {
                            "temperature": 0.0,
                            "maxOutputTokens": 256,
                            "responseMimeType": "application/json",
                            "responseSchema": {
                                "type": "OBJECT",
                                "properties": {
                                    "names": {
                                        "type": "ARRAY",
                                        "items": {
                                            "type": "OBJECT",
                                            "properties": {
                                                "label": {"type": "STRING"},
                                                "name": {"type": "STRING"},
                                            },
                                            "required": ["label", "name"],
                                        },
                                    }
                                },
                                "required": ["names"],
                            },
                        },
                    }
                    req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json"})
                    with urllib.request.urlopen(req, timeout=20) as resp:
                        data = json.loads(resp.read().decode("utf-8"))
                    raw_text = "".join(
                        part.get("text", "")
                        for part in (data.get("candidates", [{}])[0].get("content", {}).get("parts", []))
                    )
                    parsed = json.loads(_strip_json_fences(raw_text))
                    for item in parsed.get("names", []):
                        lbl = str(item.get("label") or "").strip()
                        nm = str(item.get("name") or "").strip()
                        if lbl in speakers and nm and lbl not in names:
                            names[lbl] = nm[:20]
                    break
                except Exception:
                    continue

    # 4. Clean fallback for any remaining unnamed speaker
    for sp in speakers:
        if sp not in names:
            names[sp] = _clean_fallback_label(sp)

    return names

def build_l5_image_prompt(title, genders_list, attempt=0):
    padded = list(genders_list[:3])
    while len(padded) < 3:
        padded.append("female" if len(padded) % 2 == 0 else "male")
    g0, g1, g2 = [("woman" if g == "female" else "man") for g in padded]
    retry_emphasis = (
        ""
        if attempt == 0
        else " CRITICAL: Zoom out wider so ALL 3 people sit fully inside the frame with generous empty margin on both left and right edges — zero cropped shoulders, zero 4th person, zero background people."
    )
    return (
        f"Realistic candid wide-angle 16:9 photograph of EXACTLY 3 people seated side by side across a modern office table facing the camera, "
        f"clearly separated with generous margin on the left and right edges and no extra background people, left to right: "
        f"LEFT is a {g0}, CENTER is a {g1}, RIGHT is a {g2}. "
        f"Diverse Canadian office colleagues discussing {title} in bright natural daylight through office windows, "
        f"wide balanced symmetrical 3-person composition with all 3 people completely inside the frame and clear space along the bottom edge, no text, no logos, no watermarks.{retry_emphasis}"
    )

def _generate_l5_bg_once(prompt, env, out_path, seed=None):
    cf_acc, cf_tok = env.get("CLOUDFLARE_ACCOUNT_ID"), env.get("CLOUDFLARE_API_TOKEN")
    if cf_acc and cf_tok:
        try:
            url = f"https://api.cloudflare.com/client/v4/accounts/{cf_acc}/ai/run/@cf/black-forest-labs/flux-1-schnell"
            payload = {"prompt": prompt, "steps": 4}
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode(),
                headers={"Authorization": f"Bearer {cf_tok}", "Content-Type": "application/json"},
            )
            resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode())
            Path(out_path).write_bytes(base64.b64decode(resp["result"]["image"]))
            return out_path
        except Exception as e:
            print(f"BG Cloudflare skipped ({e}), trying Pollinations...")
    try:
        q = urllib.parse.quote(prompt[:480])
        seed_q = f"&seed={int(seed)}" if seed is not None else ""
        data = urllib.request.urlopen(
            f"https://image.pollinations.ai/prompt/{q}?width=1280&height=720&nologo=true{seed_q}",
            timeout=60,
        ).read()
        if len(data) > 5000:
            Path(out_path).write_bytes(data)
            return out_path
    except Exception as e:
        print(f"BG Pollinations failed ({e}), using scripts/l5_meeting_bg.jpg")
    return None

def _strip_json_fences(raw):
    s = str(raw or "").strip()
    s = re.sub(r"^```(?:json)?\s*", "", s, flags=re.I)
    s = re.sub(r"\s*```$", "", s)
    return s.strip()

def detect_l5_speakers_vision(image_path, env):
    """Ask Gemini Vision (gemini-3.5-flash-lite) for foreground speakers with box_2d [ymin, xmin, ymax, xmax] (0..1000) & gender."""
    api_key = env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY") or ""
    if not api_key:
        return {"ok": False, "error": "GEMINI_API_KEY missing", "people": []}

    p = Path(image_path)
    if not p.exists():
        return {"ok": False, "error": f"Image not found: {image_path}", "people": []}

    img = Image.open(p).convert("RGB")
    img.thumbnail((1280, 720))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    vision_prompt = (
        "Inspect this office meeting photograph. Detect EVERY visible foreground speaker seated or standing at the meeting table. "
        "Return ONLY valid JSON matching this schema:\n"
        '{"people": [{"box_2d": [ymin, xmin, ymax, xmax], "gender": "male" | "female", "role_guess": "short role/position"}]}\n'
        "Rules:\n"
        "- box_2d must use normalized integers from 0 to 1000 [ymin, xmin, ymax, xmax] tightly framing each person's head and upper body.\n"
        "- gender must be strictly 'male' or 'female'.\n"
        "- Sort the people array strictly from LEFT to RIGHT by horizontal center."
    )

    last_err = "unknown"
    for model in GEMINI_VISION_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
        body = {
            "contents": [{
                "role": "user",
                "parts": [
                    {"text": vision_prompt},
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                ],
            }],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 512,
                "responseMimeType": "application/json",
                "responseSchema": {
                    "type": "OBJECT",
                    "properties": {
                        "people": {
                            "type": "ARRAY",
                            "items": {
                                "type": "OBJECT",
                                "properties": {
                                    "box_2d": {
                                        "type": "ARRAY",
                                        "items": {"type": "INTEGER"},
                                    },
                                    "gender": {
                                        "type": "STRING",
                                        "enum": ["male", "female"],
                                    },
                                    "role_guess": {"type": "STRING"},
                                },
                                "required": ["box_2d", "gender", "role_guess"],
                            },
                        }
                    },
                    "required": ["people"],
                },
            },
        }
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            raw_text = "".join(
                part.get("text", "")
                for part in (data.get("candidates", [{}])[0].get("content", {}).get("parts", []))
            )
            parsed = json.loads(_strip_json_fences(raw_text))
            raw_people = parsed.get("people") if isinstance(parsed, dict) else parsed
            if not isinstance(raw_people, list):
                last_err = f"{model}: invalid people list"
                continue
            cleaned = []
            for item in raw_people:
                if not isinstance(item, dict):
                    continue
                b = item.get("box_2d")
                g = _norm_gender(item.get("gender"))
                if not isinstance(b, list) or len(b) != 4 or not g:
                    continue
                ymin, xmin, ymax, xmax = [max(0, min(1000, int(round(float(v))))) for v in b]
                if ymax <= ymin or xmax <= xmin:
                    continue
                cleaned.append({
                    "box_2d": [ymin, xmin, ymax, xmax],
                    "gender": g,
                    "role_guess": str(item.get("role_guess") or "").strip()[:60],
                })
            cleaned.sort(key=lambda x: (x["box_2d"][1] + x["box_2d"][3]) / 2.0)
            return {"ok": True, "people": cleaned, "model": model}
        except Exception as e:
            last_err = f"{model}: {e}"
            continue

    return {"ok": False, "error": last_err, "people": []}

def verify_l5_cast(people, expected_genders):
    target = list(expected_genders[:3])
    if len(people) != 3:
        return False, f"expected 3 people, detected {len(people)}"
    for idx, p in enumerate(people):
        ymin, xmin, ymax, xmax = p["box_2d"]
        width = xmax - xmin
        if width < 140:
            return False, f"person #{idx+1} box too narrow/cropped (width={width} < 140, box={p['box_2d']})"
        if xmin <= 10 or xmax >= 990:
            return False, f"person #{idx+1} cropped at frame edge (xmin={xmin}, xmax={xmax}, box={p['box_2d']})"
    got = [p["gender"] for p in people]
    if sorted(got) != sorted(target):
        return False, f"gender mix mismatch: detected {got}, expected {target}"
    return True, f"matched 3 full-frame people ({got})"

def generate_l5_bg(title, expected_genders, env, out_path, max_retries=2):
    for attempt in range(max_retries + 1):
        cand_path = f"{out_path}.try{attempt}.jpg"
        prompt = build_l5_image_prompt(title, expected_genders, attempt=attempt)
        seed = int(time.time()) + attempt * 7919
        gen = _generate_l5_bg_once(prompt, env, cand_path, seed=seed)
        if not gen:
            break
        vis = detect_l5_speakers_vision(gen, env)
        if not vis["ok"]:
            print(f"[Vision] Skipped/fallback on attempt {attempt+1}: {vis['error']}")
            Path(out_path).write_bytes(Path(gen).read_bytes())
            return out_path, None
        people = vis["people"]
        ok, msg = verify_l5_cast(people, expected_genders)
        print(f"[Vision] Attempt {attempt+1} ({vis['model']}): {msg}")
        if ok:
            Path(out_path).write_bytes(Path(gen).read_bytes())
            return out_path, people
        if attempt < max_retries:
            print(f"[Vision] Retrying L5 background generation ({attempt+2}/{max_retries+1})...")

    print("[Vision] No generated image passed strict 3-person full-frame check; falling back to verified default background.")
    return None, None

def map_speakers_to_boxes(speakers, genders_dict, detected_people, W=1280, H=720):
    """Map each speaker (up to 3) to a pixel bounding box (x1, y1, x2, y2).
    Matches by gender against Vision-detected boxes; falls back gracefully to thirds if Vision failed.
    """
    fallback_zones = [(20, 78, 420, 598), (430, 78, 850, 598), (860, 78, 1260, 598)]
    if not detected_people or len(detected_people) < len(speakers[:3]):
        return {sp: fallback_zones[i] for i, sp in enumerate(speakers[:3])}

    px_boxes = []
    for p in detected_people:
        ymin, xmin, ymax, xmax = p["box_2d"]
        x1 = max(12, int(xmin / 1000.0 * W) - 16)
        y1 = max(72, int(ymin / 1000.0 * H) - 12)
        x2 = min(W - 12, int(xmax / 1000.0 * W) + 16)
        y2 = min(598, int(ymax / 1000.0 * H) + 12)
        px_boxes.append({"rect": (x1, y1, x2, y2), "gender": p["gender"]})

    used = set()
    assigned = {}
    # Pass 1: exact gender match left-to-right
    for sp in speakers[:3]:
        want_g = genders_dict.get(sp)
        for j, box in enumerate(px_boxes):
            if j not in used and box["gender"] == want_g:
                assigned[sp] = box["rect"]
                used.add(j)
                break
    # Pass 2: assign any remaining speaker to nearest unused detected box
    for i, sp in enumerate(speakers[:3]):
        if sp not in assigned:
            for j, box in enumerate(px_boxes):
                if j not in used:
                    assigned[sp] = box["rect"]
                    used.add(j)
                    break
        if sp not in assigned:
            assigned[sp] = fallback_zones[i]
    return assigned

def render_frame(title, speakers, active_idx, out_path, bg_override=None, speaker_boxes=None, display_names=None):
    W, H = 1280, 720
    bg_path = Path(bg_override) if (bg_override and Path(bg_override).exists()) else Path("scripts/l5_meeting_bg.jpg")
    if not bg_path.exists():
        bg_path = Path("scripts/l5_meeting_bg.png")
    f_title, f_pill = get_font(26), get_font(20)

    if bg_path.exists():
        img = Image.open(bg_path).convert("RGBA").resize((W, H))
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        od.rectangle([0, 0, W, 64], fill=(15, 23, 42, 185))
        od.rectangle([0, 610, W, H], fill=(15, 23, 42, 200))
        od.text((32, 18), f"CELPIP Listening Part 5  |  {title[:52]}", fill=(248, 250, 252, 255), font=f_title)

        fallback_zones = [(20, 78, 420, 598), (430, 78, 850, 598), (860, 78, 1260, 598)]
        for i, sp in enumerate(speakers[:3]):
            x1, y1, x2, y2 = (speaker_boxes.get(sp) if speaker_boxes else None) or fallback_zones[i]
            active = (i == active_idx)
            accent = COLORS[i % len(COLORS)]
            if active:
                od.rounded_rectangle([x1, y1, x2, y2], radius=22, outline=accent, width=6)
            disp = (display_names.get(sp) if display_names else None) or sp
            label = f"● {disp[:20]}" if active else disp[:20]
            pw = max(170, len(label) * 12 + 34)
            cx = max(pw // 2 + 12, min(W - pw // 2 - 12, (x1 + x2) // 2))
            od.rounded_rectangle([cx - pw // 2, 560, cx + pw // 2, 602], radius=21, fill=accent if active else (30, 41, 59, 210))
            lb = od.textbbox((0, 0), label, font=f_pill)
            od.text((cx - (lb[2] - lb[0]) // 2, 569), label, fill="#0f172a" if active else "#e2e8f0", font=f_pill)
        Image.alpha_composite(img, ov).convert("RGB").save(out_path)
        return

    img = Image.new("RGB", (W, H), "#0f172a")
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([40, 28, W - 40, 108], radius=18, fill="#1e293b", outline="#334155", width=2)
    d.text((68, 52), f"CELPIP Listening Part 5  |  {title[:48]}", fill="#f8fafc", font=f_title)
    img.save(out_path)

async def make_audio(text, voice, out_mp3):
    fb = "en-CA-ClaraNeural" if any(k in voice for k in ["Ava", "Emma", "Clara", "Jenny"]) else "en-CA-LiamNeural"
    for v in [voice, fb, "en-US-AriaNeural", "en-US-GuyNeural"]:
        try:
            await edge_tts.Communicate(text, v).save(out_mp3)
            if os.path.exists(out_mp3) and os.path.getsize(out_mp3) > 200:
                return
        except Exception:
            await asyncio.sleep(0.5)
    raise RuntimeError(f"TTS failed for: {text[:40]}")

def main():
    if "--check-vision" in sys.argv:
        ci = sys.argv.index("--check-vision")
        img_path = sys.argv[ci + 1] if ci + 1 < len(sys.argv) else "scripts/l5_meeting_bg.jpg"
        env = load_env()
        res = detect_l5_speakers_vision(img_path, env)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return

    if len(sys.argv) < 2:
        print("Usage: python scripts/build_l5_video.py <question_id> [--new-bg] [--voices f,m,f] [--prompt] | --check-vision <image>")
        sys.exit(1)
    qid = sys.argv[1].strip()
    env = load_env()
    sb = create_client(env["NEXT_PUBLIC_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])
    row = sb.table("exam_questions").select("*").eq("id", qid).single().execute().data
    c = dict(row.get("content") or {})
    script = c.get("audio_script") or c.get("transcript") or ""
    turns = parse_turns(script)
    speakers = list(dict.fromkeys(sp for sp, _ in turns))

    voices_arg = None
    if "--voices" in sys.argv:
        vi = sys.argv.index("--voices")
        if vi + 1 < len(sys.argv):
            voices_arg = sys.argv[vi + 1]

    voices, genders = resolve_speakers_and_voices(speakers, content=c, voices_override=voices_arg)
    display_names = resolve_speaker_display_names(speakers, turns, content=c, env=env)
    expected_genders = [genders[sp] for sp in speakers[:3]]

    if "--prompt" in sys.argv:
        t = row.get("title") or "workplace meeting"
        print(build_l5_image_prompt(t, expected_genders))
        return

    if not turns:
        print("No dialogue turns found in audio_script/transcript!"); sys.exit(1)

    print(f"Found {len(turns)} lines, speakers: {voices}, genders: {genders}, display_names: {display_names}")

    force_new_bg = "--new-bg" in sys.argv
    with tempfile.TemporaryDirectory() as tmp:
        bg_file = None
        detected_people = None
        if c.get("image_url") and not force_new_bg:
            try:
                bp = os.path.join(tmp, "uploaded_bg.jpg")
                urllib.request.urlretrieve(c["image_url"], bp)
                bg_file = bp
                print("Using uploaded image as L5 background!")
                vis = detect_l5_speakers_vision(bg_file, env)
                if vis["ok"]:
                    detected_people = vis["people"]
                    ok, msg = verify_l5_cast(detected_people, expected_genders)
                    print(f"[Vision] Uploaded BG check ({vis['model']}): {msg}")
                else:
                    print(f"[Vision] Uploaded BG check skipped: {vis['error']}")
            except Exception as e:
                print(f"Could not download image_url ({e}), falling back...")

        if not bg_file and force_new_bg:
            bg_file, detected_people = generate_l5_bg(
                row.get("title") or "workplace meeting",
                expected_genders,
                env,
                os.path.join(tmp, "bg.jpg"),
                max_retries=2,
            )

        if not bg_file:
            default_bg = Path("scripts/l5_meeting_bg.jpg")
            if default_bg.exists():
                vis = detect_l5_speakers_vision(default_bg, env)
                if vis["ok"]:
                    detected_people = vis["people"]
                    print(f"[Vision] Default BG check ({vis['model']}): {len(detected_people)} people detected")

        speaker_boxes = map_speakers_to_boxes(speakers, genders, detected_people, W=1280, H=720)
        print(f"Speaker highlight boxes: {speaker_boxes}")

        frames = {}
        for idx, sp in enumerate(speakers):
            fp = os.path.join(tmp, f"frame_{idx}.png")
            render_frame(
                row.get("title") or "Discussion",
                speakers,
                idx,
                fp,
                bg_override=bg_file,
                speaker_boxes=speaker_boxes,
                display_names=display_names,
            )
            frames[sp] = fp

        clips = []
        for i, (sp, text) in enumerate(turns):
            mp3 = os.path.join(tmp, f"line_{i:03d}.mp3")
            mp4 = os.path.join(tmp, f"clip_{i:03d}.mp4")
            asyncio.run(make_audio(text, voices[sp], mp3))
            subprocess.run([
                "ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", frames[sp], "-i", mp3,
                "-filter_complex", "[1:a]showwaves=s=1200x64:mode=cline:rate=24:colors=#38bdf8@0.95[w];[0:v]fps=24[v];[v][w]overlay=40:638:shortest=1[out]",
                "-map", "[out]", "-map", "1:a", "-c:v", "libx264",
                "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
                "-pix_fmt", "yuv420p", "-shortest", mp4
            ], check=True)
            clips.append(mp4)
            print(f"  Rendered line {i+1}/{len(turns)} ({sp})")

        lst = os.path.join(tmp, "concat.txt")
        Path(lst).write_text("\n".join(f"file '{p.replace(chr(92), '/')}'" for p in clips), encoding="utf-8")
        out_mp4 = os.path.join(tmp, f"{qid}_l5.mp4")
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
            "-i", lst, "-c", "copy", "-movflags", "+faststart", out_mp4
        ], check=True)

        sp_path = f"videos/{qid}_l5_{int(time.time())}.mp4"
        data = Path(out_mp4).read_bytes()
        sb.storage.from_("exam-media").upload(sp_path, data, {"content-type": "video/mp4", "upsert": "true"})
        url = sb.storage.from_("exam-media").get_public_url(sp_path) + f"?v={int(time.time())}"
        c["video_url"] = url
        c.pop("image_url", None)
        sb.table("exam_questions").update({"content": c}).eq("id", qid).execute()
        print("DONE! Uploaded L5 video:", url)

if __name__ == "__main__":
    main()
