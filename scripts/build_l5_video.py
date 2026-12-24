import asyncio, os, re, subprocess, sys, tempfile, time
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

def assign_voices(speakers):
    fi, mi, out = 0, 0, {}
    for sp in speakers:
        low = sp.lower()
        if any(k in low for k in ["woman", "female", "sarah", "lisa", "anna", "clara", "emily", "maria", "kate", "maya", "rachel", "susan", "speaker 1"]):
            out[sp] = VOICES_F[fi % len(VOICES_F)]; fi += 1
        elif any(k in low for k in ["man", "male", "john", "mark", "david", "mike", "alex", "tom", "manager", "speaker 2", "speaker 3"]):
            out[sp] = VOICES_M[mi % len(VOICES_M)]; mi += 1
        else:
            out[sp] = (VOICES_F[fi % len(VOICES_F)] if fi <= mi else VOICES_M[mi % len(VOICES_M)])
            if fi <= mi: fi += 1
            else: mi += 1
    return out


def generate_l5_bg(title, env, out_path):
    import json, base64, urllib.request, urllib.parse
    pr = f"Realistic candid wide-angle photograph of three diverse Canadian office colleagues sitting side by side facing forward at a modern conference room table discussing {title}, bright natural daylight through office windows, balanced symmetrical 3-person composition (left woman, center man, right manager), no text, no logos"
    cf_acc, cf_tok = env.get("CLOUDFLARE_ACCOUNT_ID"), env.get("CLOUDFLARE_API_TOKEN")
    if cf_acc and cf_tok:
        try:
            url = f"https://api.cloudflare.com/client/v4/accounts/{cf_acc}/ai/run/@cf/black-forest-labs/flux-1-schnell"
            req = urllib.request.Request(url, data=json.dumps({"prompt": pr, "steps": 4}).encode(), headers={"Authorization": f"Bearer {cf_tok}", "Content-Type": "application/json"})
            resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode())
            Path(out_path).write_bytes(base64.b64decode(resp["result"]["image"]))
            return out_path
        except Exception as e:
            print(f"BG Cloudflare skipped ({e}), trying Pollinations...")
    try:
        q = urllib.parse.quote(pr[:450])
        data = urllib.request.urlopen(f"https://image.pollinations.ai/prompt/{q}?width=1280&height=720&nologo=true", timeout=60).read()
        if len(data) > 5000:
            Path(out_path).write_bytes(data)
            return out_path
    except Exception as e:
        print(f"BG Pollinations failed ({e}), using scripts/l5_meeting_bg.jpg")
    return None

def render_frame(title, speakers, active_idx, out_path, bg_override=None):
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

        zones = [(20, 420), (430, 850), (860, 1260)]
        for i, sp in enumerate(speakers[:3]):
            x1, x2 = zones[i]
            active = (i == active_idx)
            accent = COLORS[i % len(COLORS)]
            if active:
                od.rounded_rectangle([x1, 78, x2, 598], radius=22, outline=accent, width=6)
            label = f"● {sp[:20]}" if active else sp[:20]
            pw = max(180, len(label) * 12 + 34)
            cx = (x1 + x2) // 2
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
    if len(sys.argv) < 2:
        print("Usage: python scripts/build_l5_video.py <question_id>"); sys.exit(1)
    qid = sys.argv[1].strip()
    env = load_env()
    sb = create_client(env["NEXT_PUBLIC_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])
    row = sb.table("exam_questions").select("*").eq("id", qid).single().execute().data
    c = dict(row.get("content") or {})
    script = c.get("audio_script") or c.get("transcript") or ""
    if "--prompt" in sys.argv:
        t = row.get("title") or "workplace meeting"
        print(f"Realistic candid wide-angle 16:9 photograph of three diverse Canadian office colleagues sitting side by side facing forward at a modern conference room table during a friendly discussion about {t}: left a professional woman, center a friendly man, right a confident manager. Bright natural daylight, balanced symmetrical 3-person composition with clear space along the bottom edge, no text, no logos, no watermarks.")
        return
    if "--prompt" in sys.argv:
        t = row.get("title") or "workplace meeting"
        print(f"Realistic candid wide-angle 16:9 photograph of three diverse Canadian office colleagues sitting side by side facing forward at a modern conference room table during a friendly discussion about {t}: left a professional woman, center a friendly man, right a confident manager. Bright natural daylight, balanced symmetrical 3-person composition with clear space along the bottom edge, no text, no logos, no watermarks.")
        return
    turns = parse_turns(script)
    if not turns:
        print("No dialogue turns found in audio_script/transcript!"); sys.exit(1)

    speakers = list(dict.fromkeys(sp for sp, _ in turns))
    voices = assign_voices(speakers)
    if "--voices" in sys.argv:
        vi = sys.argv.index("--voices")
        if vi + 1 < len(sys.argv):
            seq = [x.strip().lower() for x in sys.argv[vi + 1].split(",")]
            fi, mi = 0, 0
            for idx, sp in enumerate(speakers):
                if idx < len(seq) and seq[idx] == "f":
                    voices[sp] = VOICES_F[fi % len(VOICES_F)]; fi += 1
                elif idx < len(seq) and seq[idx] == "m":
                    voices[sp] = VOICES_M[mi % len(VOICES_M)]; mi += 1
    print(f"Found {len(turns)} lines, speakers: {voices}")

    with tempfile.TemporaryDirectory() as tmp:
        bg_file = None
        if c.get("image_url"):
            try:
                import urllib.request
                bp = os.path.join(tmp, "uploaded_bg.jpg")
                urllib.request.urlretrieve(c["image_url"], bp)
                bg_file = bp
                print("Using uploaded Nano Banana image as L5 background!")
            except Exception as e:
                print(f"Could not download image_url ({e}), falling back...")
        if not bg_file and "--new-bg" in sys.argv:
            bg_file = generate_l5_bg(row.get("title") or "workplace meeting", env, os.path.join(tmp, "bg.jpg"))
        frames = {}
        for idx, sp in enumerate(speakers):
            fp = os.path.join(tmp, f"frame_{idx}.png")
            render_frame(row.get("title") or "Discussion", speakers, idx, fp, bg_override=bg_file)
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
