import argparse, asyncio, base64, hashlib, json, os, random, re, subprocess, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from supabase import create_client

BUCKET = "exam-media"
IMAGE_TASKS = {"celpip_s3", "celpip_s4", "celpip_s5", "celpip_s8", "celpip_r2", "describe_image", "di"}
AUDIO_TASKS = {"celpip_l1", "celpip_l2", "celpip_l3", "celpip_l4", "celpip_l6", "repeat_sentence", "rs", "retell_lecture"}
VIDEO_TASKS = {"celpip_l5"}

FEMALE_VOICES = [
    "en-US-AvaMultilingualNeural",
    "en-US-EmmaMultilingualNeural",
    "en-US-AriaNeural",
    "en-CA-ClaraNeural",
    "en-US-JennyNeural",
]
MALE_VOICES = [
    "en-US-AndrewMultilingualNeural",
    "en-US-BrianMultilingualNeural",
    "en-US-GuyNeural",
    "en-CA-LiamNeural",
    "en-US-ChristopherNeural",
]
ALL_MONOLOGUE_VOICES = [
    ("en-US-AvaMultilingualNeural", "female"),
    ("en-US-AndrewMultilingualNeural", "male"),
    ("en-US-EmmaMultilingualNeural", "female"),
    ("en-US-BrianMultilingualNeural", "male"),
    ("en-US-AriaNeural", "female"),
    ("en-US-GuyNeural", "male"),
    ("en-CA-ClaraNeural", "female"),
    ("en-CA-LiamNeural", "male"),
    ("en-US-JennyNeural", "female"),
    ("en-US-ChristopherNeural", "male"),
]
FALLBACK_VOICES = {
    "A": "en-CA-LiamNeural",
    "B": "en-CA-ClaraNeural",
    "C": "en-US-GuyNeural",
}

def _normalize_speaker_key(raw_label: str) -> str:
    s = re.sub(r"\s*\([^)]*\)", "", str(raw_label or "")).strip().upper()
    if s in ("A", "SPEAKER A", "SPEAKER 1", "1", "NARRATOR", "NEWSREADER", "HOST", "REPORTER"):
        return "A"
    if s in ("B", "SPEAKER B", "SPEAKER 2", "2"):
        return "B"
    if s in ("C", "SPEAKER C", "SPEAKER 3", "3"):
        return "C"
    return ""

def assign_monologue_voice(row_id: str, speaker_profiles=None) -> dict:
    """Deterministically rotate monologue narrator voices across all 10 North American neural voices.
    Honors speaker_profiles[0].gender when set; otherwise alternates male/female by row hash.
    Keeps variation natural and human (rate -5%..+4%, pitch -2Hz..+2Hz)."""
    digest = hashlib.sha256(f"mono:{row_id or 'default'}".encode("utf-8")).digest()
    h0 = int.from_bytes(digest[:8], "big")
    h1 = int.from_bytes(digest[8:16], "big")

    explicit_gender = ""
    if isinstance(speaker_profiles, list) and len(speaker_profiles) > 0 and isinstance(speaker_profiles[0], dict):
        g = str(speaker_profiles[0].get("gender") or "").strip().lower()
        if g in ("male", "female"):
            explicit_gender = g

    if explicit_gender == "female":
        voice = FEMALE_VOICES[h0 % len(FEMALE_VOICES)]
        gender = "female"
    elif explicit_gender == "male":
        voice = MALE_VOICES[h0 % len(MALE_VOICES)]
        gender = "male"
    else:
        voice, gender = ALL_MONOLOGUE_VOICES[h0 % len(ALL_MONOLOGUE_VOICES)]

    rate_val = -5 + (h1 % 10)          # -5% .. +4%
    pitch_val = -2 + ((h1 >> 8) % 5)   # -2Hz .. +2Hz
    return {
        "voice": voice,
        "gender": gender,
        "rate": f"{rate_val:+d}%",
        "pitch": f"{pitch_val:+d}Hz",
    }

def assign_speaker_voices(row_id: str, speaker_profiles=None) -> dict:
    """Deterministically assign distinct North American voices + subtle rate/pitch per speaker.
    Strictly honors content.speaker_profiles[*].gender ('male' | 'female') when provided."""
    seed = int.from_bytes(hashlib.sha256(str(row_id or "default").encode("utf-8")).digest()[:8], "big")
    rng = random.Random(seed)
    f_pool = list(FEMALE_VOICES)
    m_pool = list(MALE_VOICES)
    rng.shuffle(f_pool)
    rng.shuffle(m_pool)

    # Extract explicit gender constraints from content.speaker_profiles
    gender_map = {}
    if isinstance(speaker_profiles, list):
        for idx, p in enumerate(speaker_profiles):
            if not isinstance(p, dict):
                continue
            k = _normalize_speaker_key(p.get("label") or p.get("speaker") or "")
            if not k and idx < 3:
                k = ("A", "B", "C")[idx]
            g = str(p.get("gender") or "").strip().lower()
            if k in ("A", "B", "C") and g in ("male", "female"):
                gender_map[k] = g

    f_idx = 0
    m_idx = 0
    default_male_first = rng.random() < 0.5
    chosen = {}
    chosen_gender = {}
    for pos, spk in enumerate(("A", "B", "C")):
        g = gender_map.get(spk)
        if not g:
            if default_male_first:
                g = "male" if pos % 2 == 0 else "female"
            else:
                g = "female" if pos % 2 == 0 else "male"
        chosen_gender[spk] = g
        if g == "female":
            chosen[spk] = f_pool[f_idx % len(f_pool)]
            f_idx += 1
        else:
            chosen[spk] = m_pool[m_idx % len(m_pool)]
            m_idx += 1

    profiles = {}
    for spk in ("A", "B", "C"):
        rate_val = rng.randint(-5, 4)
        pitch_val = rng.randint(-2, 2)
        profiles[spk] = {
            "voice": chosen[spk],
            "gender": chosen_gender[spk],
            "rate": f"{rate_val:+d}%",
            "pitch": f"{pitch_val:+d}Hz",
        }
    return profiles

def clean_tts_text(raw: str) -> str:
    """Strip speaker labels, stage directions, and markdown so nothing robotic is read aloud."""
    s = str(raw or "").strip()
    # Strip leading speaker/role tags (including nested "Speaker A: Customer Representative:")
    for _ in range(3):
        prev = s
        s = re.sub(
            r"^\s*(?:Speaker\s+[A-C1-3]|[A-C]|Man|Woman|Host|Guest|Manager|Interviewer|Reporter|Narrator|Customer(?:\s+Representative)?|Homeowner|Clerk|Doctor|Student|Teacher|Friend|Agent|Caller|Tenant|Landlord)\s*(?:\([^)]*\))?\s*:\s*",
            "",
            s,
            flags=re.I,
        )
        s = re.sub(r"^\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s*(?:\([^)]*\))?\s*:\s*", "", s)
        if s == prev:
            break
    # Strip any stray inline "Speaker A/B/C:" prefixes so they are never spoken aloud
    s = re.sub(r"\bSpeaker\s+[A-C1-3]\s*(?:\([^)]*\))?\s*:\s*", "", s, flags=re.I)
    # Strip markdown bold (**text** -> text) BEFORE single-asterisk stage directions (*chuckles*)
    s = re.sub(r"\*\*([^*\n]+)\*\*", r"\1", s)
    # Strip bracketed/parenthesized/asterisk stage directions e.g. [laughs], [pause], (sighs), *chuckles*
    s = re.sub(r"\[[^\]]{1,60}\]", " ", s)
    s = re.sub(r"\((?:laughs?|chuckles?|sighs?|pauses?|clears?\s+throat|smiling|whispering|excitedly|nervously|softly|loudly|beat|silence|music|sound\s+effect)[^)]*\)", " ", s, flags=re.I)
    s = re.sub(r"(?<!\*)\*(?!\*)[^*\n]{1,40}(?<!\*)\*(?!\*)", " ", s)
    # Strip remaining markdown characters
    s = re.sub(r"[*_`~#]+", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

def load_env():
    env = dict(os.environ)
    p = Path(".env.local")
    if p.exists():
        for line in p.read_text(encoding="utf-8-sig", errors="ignore").splitlines():
            m = re.match(r"^([^#=]+)=(.*)$", line.strip())
            if m and m.group(1).strip() not in env:
                env[m.group(1).strip()] = m.group(2).strip().strip("\"'")
    return env

GEMINI_TEXT_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
]

def _parse_llm_output(txt: str, expect_json: bool):
    s = str(txt or "").strip()
    if expect_json:
        s = re.sub(r"^```json\s*|\s*```$", "", s, flags=re.I).strip()
        return json.loads(s)
    return s

def gemini_text(api_key, prompt, expect_json=False):
    cfg = {"temperature": 0.3}
    if expect_json:
        cfg["responseMimeType"] = "application/json"
    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": cfg,
    }).encode("utf-8")

    last_err = None
    retry_codes = {429, 500, 502, 503, 504}
    for model in GEMINI_TEXT_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
                resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode("utf-8"))
                txt = resp["candidates"][0]["content"]["parts"][0]["text"]
                return _parse_llm_output(txt, expect_json)
            except urllib.error.HTTPError as e:
                last_err = e
                if e.code in retry_codes and attempt < 2:
                    delay = 1.5 * (2 ** attempt)
                    print(f"  Gemini {model} HTTP {e.code}, retrying in {delay:.1f}s (attempt {attempt + 1}/3)...", flush=True)
                    time.sleep(delay)
                    continue
                if e.code in retry_codes or e.code == 404:
                    break  # move to next fallback model
                raise
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
                last_err = e
                if attempt < 2:
                    delay = 1.5 * (2 ** attempt)
                    time.sleep(delay)
                    continue
                break

    # Fallback to OpenRouter if Gemini stays unavailable
    or_key = load_env().get("OPENROUTER_API_KEY", "").strip()
    if or_key:
        try:
            print("  Gemini unavailable; falling back to OpenRouter...", flush=True)
            or_payload = {
                "model": "google/gemini-2.5-flash",
                "temperature": 0.3,
                "messages": [
                    {"role": "system", "content": "Return ONLY valid JSON." if expect_json else "You are a helpful CELPIP exam assistant."},
                    {"role": "user", "content": prompt},
                ],
            }
            if expect_json:
                or_payload["response_format"] = {"type": "json_object"}
            req = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions",
                data=json.dumps(or_payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {or_key}",
                    "Content-Type": "application/json",
                },
            )
            resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode("utf-8"))
            txt = resp["choices"][0]["message"]["content"]
            return _parse_llm_output(txt, expect_json)
        except Exception as or_err:
            last_err = or_err

    raise RuntimeError(f"gemini_text failed after retries and fallback: {last_err}")

def imagen_generate(api_key, prompt):
    body = json.dumps({
        "instances": [{"prompt": prompt}],
        "parameters": {"sampleCount": 1, "aspectRatio": "4:3"},
    }).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key={api_key}"
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    resp = json.loads(urllib.request.urlopen(req, timeout=90).read().decode("utf-8"))
    b64 = resp["predictions"][0]["bytesBase64Encoded"]
    return base64.b64decode(b64)

async def synth_dialogue(turns, out_mp3, row_id="default", speaker_profiles=None, task_code=""):
    import edge_tts
    profiles = assign_speaker_voices(row_id, speaker_profiles=speaker_profiles)
    unique_spks = {str(t.get("speaker", "A")).upper()[:1] for t in turns if clean_tts_text(t.get("text", ""))}
    if (task_code in ("celpip_l4", "celpip_l6") or len(unique_spks) <= 1) and len(unique_spks) <= 1:
        mono_prof = assign_monologue_voice(row_id, speaker_profiles=speaker_profiles)
        profiles["A"] = mono_prof
    seed = int.from_bytes(hashlib.sha256(f"{row_id}:pause".encode("utf-8")).digest()[:8], "big")
    pause_rng = random.Random(seed)
    used_speakers = {}

    with tempfile.TemporaryDirectory() as td:
        parts = []
        for idx, t in enumerate(turns):
            spk = str(t.get("speaker", "A")).upper()[:1]
            if spk not in profiles:
                spk = "A"
            prof = profiles[spk]
            text = clean_tts_text(t.get("text", ""))
            if not text:
                continue
            used_speakers[spk] = prof

            # Insert a natural 250-450ms pause between consecutive turns
            if parts:
                pause_ms = pause_rng.randint(250, 450)
                pause_f = Path(td) / f"pause_{idx:03d}.mp3"
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
                        "-t", f"{pause_ms / 1000.0:.3f}",
                        "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-q:a", "6",
                        str(pause_f),
                    ],
                    check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                )
                parts.append(pause_f)

            f = Path(td) / f"part_{idx:03d}.mp3"
            try:
                comm = edge_tts.Communicate(text, prof["voice"], rate=prof["rate"], pitch=prof["pitch"])
                await comm.save(str(f))
            except Exception:
                try:
                    comm = edge_tts.Communicate(text, prof["voice"], rate=prof["rate"])
                    await comm.save(str(f))
                except Exception:
                    pool = FEMALE_VOICES if prof.get("gender") == "female" else MALE_VOICES
                    alt_idx = (pool.index(prof["voice"]) + 1) % len(pool) if prof["voice"] in pool else 0
                    comm = edge_tts.Communicate(text, pool[alt_idx], rate=prof["rate"])
                    await comm.save(str(f))
            parts.append(f)

        if not parts:
            raise RuntimeError("No audio segments generated")
        lst = Path(td) / "concat.txt"
        lst.write_text("\n".join(f"file '{p.as_posix()}'" for p in parts), encoding="utf-8")
        subprocess.run(
            ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-q:a", "4", str(out_mp3)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    return used_speakers

def upload_public(sb, storage_path, data_bytes, content_type):
    sb.storage.from_(BUCKET).upload(
        storage_path, data_bytes, {"content-type": content_type, "upsert": "true"}
    )
    url = sb.storage.from_(BUCKET).get_public_url(storage_path)
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}v={int(time.time())}"

def detect_speaker_gender_cast(row_id: str, task_code: str, content: dict) -> str:
    """Detect exact speaker gender cast from stored speaker_voices or deterministic assign_speaker_voices(row_id)."""
    tc = str(task_code or "").lower()
    if tc not in ("celpip_l1", "celpip_l2", "celpip_l3", "celpip_l5"):
        return ""
    stored = content.get("speaker_voices") if isinstance(content, dict) else None
    spk_profs = content.get("speaker_profiles") if isinstance(content, dict) else None
    profiles = (
        assign_speaker_voices(row_id, speaker_profiles=spk_profs)
        if isinstance(spk_profs, list) and spk_profs
        else (stored if isinstance(stored, dict) and "A" in stored and "B" in stored else assign_speaker_voices(row_id))
    )
    female_set = set(FEMALE_VOICES)
    male_set = set(MALE_VOICES)
    keys = ("A", "B", "C") if tc == "celpip_l5" else ("A", "B")
    f_cnt, m_cnt = 0, 0
    for k in keys:
        v = str((profiles.get(k) or {}).get("voice") or "")
        if v in female_set:
            f_cnt += 1
        elif v in male_set:
            m_cnt += 1
    if tc == "celpip_l5":
        if m_cnt == 2 and f_cnt == 1:
            return "two men and one woman"
        if f_cnt == 2 and m_cnt == 1:
            return "two women and one man"
        return "three colleagues"
    if m_cnt == 1 and f_cnt == 1:
        return "one man and one woman"
    if f_cnt == 2:
        return "two women"
    if m_cnt == 2:
        return "two men"
    return "one man and one woman"

def process_image(sb, api_key, row):
    c = dict(row.get("content") or {})
    tc = str(row.get("task_code") or "").lower()
    cast = detect_speaker_gender_cast(str(row.get("id") or ""), tc, c)
    cast_rule = f"\nSTRICT SPEAKER CAST: The scene MUST depict exactly {cast} having a natural conversation (never the wrong gender mix)." if cast else ""
    prompt = gemini_text(
        api_key,
        f"Write ONE concise, realistic, clean photographic image prompt (no text overlays, no watermarks) "
        f"for an official CELPIP/PTE exam task.{cast_rule}\nTask: {row['task_code']}\nTitle: {row['title']}\nContext: {c.get('prompt_text') or c.get('prompt') or ''}"
    )
    if cast and cast not in prompt.lower():
        prompt = f"Realistic daylight photograph depicting {cast}: {prompt}"
    img_bytes = imagen_generate(api_key, prompt)
    url = upload_public(sb, f"images/{row['id']}.png", img_bytes, "image/png")
    c["image_url"] = url
    c["image_prompt"] = prompt
    return c

AUDIO_SPECS = {
    "celpip_l1": ("2 speakers (A, B) across 3 short sequential problem-solving parts", "220-280 words"),
    "celpip_l2": ("2 speakers (A, B) in a natural everyday conversation", "200-250 words"),
    "celpip_l3": ("2 speakers (A, B) exchanging practical information", "220-280 words"),
    "celpip_l4": ("1 newsreader (A) reading a realistic ~1.5-minute news item", "210-240 words"),
    "celpip_l5": ("3 speakers (A, B, C) in a lively ~2-minute workplace/community discussion", "280-340 words"),
    "celpip_l6": ("2-3 speakers (A, B, C) discussing differing viewpoints (~3 minutes)", "380-450 words"),
}

NARRATOR_VOICES = [
    "en-US-JennyNeural",
    "en-CA-ClaraNeural",
    "en-US-AvaMultilingualNeural",
    "en-US-AriaNeural",
]

def pick_narrator_voice(row_id: str) -> str:
    """Pick a neutral narrator voice strictly distinct from Speaker A/B dialogue voices."""
    profiles = assign_speaker_voices(row_id)
    used = {profiles["A"]["voice"], profiles["B"]["voice"]}
    for v in NARRATOR_VOICES:
        if v not in used:
            return v
    return "en-US-JennyNeural"

async def synth_single_question_mp3(text: str, out_mp3: Path, voice: str):
    import edge_tts
    clean = clean_tts_text(text)
    if not clean:
        raise RuntimeError("Empty question text for TTS")
    try:
        comm = edge_tts.Communicate(clean, voice)
        await comm.save(str(out_mp3))
    except Exception:
        fb = "en-CA-ClaraNeural" if voice != "en-CA-ClaraNeural" else "en-US-JennyNeural"
        comm = edge_tts.Communicate(clean, fb)
        await comm.save(str(out_mp3))

def _is_valid_https_audio_url(u) -> bool:
    s = str(u or "").strip()
    return s.startswith("https://") and "/packTcy/" not in s and " " not in s

def populate_l123_question_audios(sb, row_id: str, tc: str, c: dict, force_own: bool = False) -> int:
    """Synthesize & upload per-question narrator MP3s for celpip_l1/l2/l3 mcq_items."""
    if tc not in ("celpip_l1", "celpip_l2", "celpip_l3"):
        return 0
    items = c.get("mcq_items")
    if not isinstance(items, list) or not items:
        return 0
    narrator_voice = pick_narrator_voice(row_id)
    generated = 0
    has_any_valid = False
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        existing_url = str(item.get("question_audio_url") or "").strip()
        is_official_r2 = ".r2.dev/" in existing_url
        if _is_valid_https_audio_url(existing_url) and (is_official_r2 or not force_own):
            has_any_valid = True
            continue
        q_text = clean_tts_text(item.get("question_transcript") or item.get("prompt") or "")
        if not q_text:
            continue
        item["question_transcript"] = q_text
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
            q_mp3 = Path(tf.name)
        try:
            asyncio.run(synth_single_question_mp3(q_text, q_mp3, narrator_voice))
            q_url = upload_public(sb, f"audio/{row_id}_q{idx + 1}.mp3", q_mp3.read_bytes(), "audio/mpeg")
            item["question_audio_url"] = q_url
            generated += 1
            has_any_valid = True
        finally:
            q_mp3.unlink(missing_ok=True)
    if has_any_valid:
        c["audio_only_questions"] = True
    if generated > 0:
        print(f"  Per-question narrator ({narrator_voice}): generated {generated} MP3(s) for {row_id}", flush=True)
    return generated

def _split_turns_into_3(turns):
    n = len(turns)
    if n < 3:
        return [turns, turns, turns]
    c1 = max(1, n // 3)
    c2 = max(c1 + 1, (2 * n) // 3)
    return [turns[:c1], turns[c1:c2], turns[c2:]]

_INLINE_ROLE_RE = re.compile(
    r"(?:^|(?<=\n)|(?<=[.?!\"'”’]\s))"
    r"(?:Speaker\s+[A-C1-3]\s*:\s*)?"
    r"((?:Speaker\s+[A-C1-3](?:\s*\([^)]*\))?|[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}(?:\s*\([^)]*\))?))\s*:\s*"
)

def _map_role_to_speaker(raw_label: str, role_map: dict) -> str:
    norm = re.sub(r"\s*\([^)]*\)", "", str(raw_label or "")).strip().lower()
    if norm in ("speaker a", "a", "speaker 1", "man"):
        return "A"
    if norm in ("speaker b", "b", "speaker 2", "woman"):
        return "B"
    if norm in ("speaker c", "c", "speaker 3"):
        return "C"
    if norm not in role_map:
        slots = ("A", "B", "C")
        role_map[norm] = slots[len(role_map) % len(slots)]
    return role_map[norm]

def _parse_transcript_to_turns(text: str, role_map: dict | None = None):
    if role_map is None:
        role_map = {}
    raw = str(text or "").strip()
    if not raw:
        return []
    # Strip [Section N] headers before splitting turns
    raw = re.sub(r"\[Section\s*\d+\]\s*", "\n", raw, flags=re.I)
    # Normalize inline role labels onto their own lines so single-line scripts split cleanly
    matches = list(_INLINE_ROLE_RE.finditer(raw))
    if len(matches) >= 2:
        turns = []
        for idx, m in enumerate(matches):
            start = m.end()
            end = matches[idx + 1].start() if idx + 1 < len(matches) else len(raw)
            utterance = raw[start:end].strip()
            if not utterance:
                continue
            spk = _map_role_to_speaker(m.group(1), role_map)
            turns.append({"speaker": spk, "text": utterance})
        if turns:
            return turns

    turns = []
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        m = re.match(r"^(?:Speaker\s+[A-C1-3]\s*:\s*)?((?:Speaker\s+)?(?:[A-C1-3]|Man|Woman)|[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*(?:\([^)]*\))?\s*:\s*(.+)$", line)
        if m:
            spk = _map_role_to_speaker(m.group(1), role_map)
            turns.append({"speaker": spk, "text": m.group(2).strip()})
        elif turns:
            turns[-1]["text"] += " " + line
        else:
            turns.append({"speaker": "A", "text": line})
    return turns

def process_audio(sb, api_key, row, three_speakers=False, force_q_audio=False):
    c = dict(row.get("content") or {})
    tc = str(row.get("task_code") or "").lower()
    spk_rule, length_rule = AUDIO_SPECS.get(tc, ("3 speakers (A, B, C)" if three_speakers else "2 speakers (A, B)", "150-220 words"))

    # Official CELPIP L1: generate & upload 3 separate sequential MP3s with consistent Speaker A/B voices
    if tc == "celpip_l1":
        seg_turns_list = None
        existing_segs = c.get("audio_segments")
        shared_role_map = {}
        if isinstance(existing_segs, list) and len(existing_segs) == 3:
            parsed_segs = [
                _parse_transcript_to_turns(s.get("script") or s.get("transcript") or "", shared_role_map)
                for s in existing_segs if isinstance(s, dict)
            ]
            if len(parsed_segs) == 3 and all(len(p) >= 1 for p in parsed_segs):
                seg_turns_list = parsed_segs

        if seg_turns_list is None:
            existing_tr = str(c.get("transcript") or c.get("audio_script") or "").strip()
            if len(existing_tr) >= 180:
                parsed_all = _parse_transcript_to_turns(existing_tr, shared_role_map)
                if len(parsed_all) >= 6:
                    seg_turns_list = _split_turns_into_3(parsed_all)

        if seg_turns_list is None:
            gen_obj = gemini_text(
                api_key,
                f"Write a natural Canadian-English official CELPIP Listening Part 1 dialogue ({spk_rule}, total length {length_rule}) "
                f"divided into EXACTLY 3 sequential conversation parts (Part 1: introducing the problem, Part 2: discussing options, Part 3: reaching a solution).\n"
                f"Title: {row['title']}\nContext: {c.get('prompt_text') or c.get('prompt') or ''}\n"
                'Return ONLY JSON object: {"segments": [[{"speaker":"A","text":"..."}], [{"speaker":"A","text":"..."}], [{"speaker":"A","text":"..."}]]}',
                expect_json=True,
            )
            raw_segs = gen_obj.get("segments") if isinstance(gen_obj, dict) else None
            if isinstance(raw_segs, list) and len(raw_segs) == 3 and all(isinstance(s, list) and s for s in raw_segs):
                seg_turns_list = raw_segs
            else:
                flat = raw_segs if isinstance(raw_segs, list) else []
                seg_turns_list = _split_turns_into_3(flat)

        audio_segments = []
        all_turns = []
        full_transcript_parts = []
        for s_idx, seg_turns in enumerate(seg_turns_list):
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
                mp3_path = Path(tf.name)
            try:
                # Same row_id + speaker_profiles guarantees identical gender-matched Speaker A/B voices across all 3 segments
                used_voices = asyncio.run(synth_dialogue(seg_turns, mp3_path, row_id=row["id"], speaker_profiles=c.get("speaker_profiles")))
                if s_idx == 0:
                    print(f"  L1 3-seg Voices for {row['id']}: {json.dumps(used_voices)}", flush=True)
                seg_url = upload_public(sb, f"audio/{row['id']}_seg{s_idx + 1}.mp3", mp3_path.read_bytes(), "audio/mpeg")
            finally:
                mp3_path.unlink(missing_ok=True)
            seg_tr = "\n".join(
                f"Speaker {t.get('speaker','A')}: {clean_tts_text(t.get('text',''))}"
                for t in seg_turns if clean_tts_text(t.get("text", ""))
            )
            prev_seg = existing_segs[s_idx] if isinstance(existing_segs, list) and s_idx < len(existing_segs) and isinstance(existing_segs[s_idx], dict) else {}
            seg_obj = {
                "index": s_idx,
                "label": f"Conversation Section {s_idx + 1}",
                "audio_url": seg_url,
                "script": seg_tr,
                "transcript": seg_tr,
            }
            if prev_seg.get("image_url"):
                seg_obj["image_url"] = prev_seg["image_url"]
            audio_segments.append(seg_obj)
            all_turns.extend(seg_turns)
            full_transcript_parts.append(f"[Section {s_idx + 1}]\n{seg_tr}")

        c["audio_segments"] = audio_segments
        c["audio_url"] = audio_segments[0]["audio_url"]
        c["transcript"] = "\n\n".join(full_transcript_parts)
        c["audio_script"] = c["transcript"]
        c["speaker_voices"] = assign_speaker_voices(row["id"], speaker_profiles=c.get("speaker_profiles"))
        # Ensure L1 default segment_index mapping (Q1-2 -> 0, Q3-5 -> 1, Q6-8 -> 2)
        default_map = [0, 0, 1, 1, 1, 2, 2, 2]
        if isinstance(c.get("mcq_items"), list):
            for idx, item in enumerate(c["mcq_items"]):
                if isinstance(item, dict) and item.get("segment_index") is None:
                    item["segment_index"] = default_map[idx] if idx < len(default_map) else 2
        populate_l123_question_audios(sb, row["id"], tc, c, force_own=force_q_audio)
        return c, all_turns

    # Parse clean existing Speaker A/B/C transcript locally FIRST (faster + zero 503 risk)
    turns = None
    existing_tr = str(c.get("transcript") or c.get("audio_script") or "").strip()
    if len(existing_tr) >= 120:
        parsed_local = _parse_transcript_to_turns(existing_tr)
        min_turns = 1 if tc in ("celpip_l4", "celpip_l6", "repeat_sentence", "rs", "retell_lecture") else 2
        if len(parsed_local) >= min_turns:
            turns = parsed_local
            print(f"  Parsed {len(turns)} existing speaker turn(s) locally for {row['id']} (skipped Gemini)", flush=True)

    if not turns:
        turns = gemini_text(
            api_key,
            f"Write a natural Canadian-English official CELPIP listening script ({spk_rule}, total length {length_rule}).\n"
            f"Task: {tc}\nTitle: {row['title']}\nContext: {c.get('prompt_text') or c.get('prompt') or ''}\n"
            'Return ONLY JSON array: [{"speaker":"A","text":"..."}]',
            expect_json=True,
        )
        if isinstance(turns, dict):
            for v in turns.values():
                if isinstance(v, list):
                    turns = v
                    break
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
        mp3_path = Path(tf.name)
    try:
        used_voices = asyncio.run(
            synth_dialogue(
                turns,
                mp3_path,
                row_id=row["id"],
                speaker_profiles=c.get("speaker_profiles"),
                task_code=tc,
            )
        )
        print(f"  Voices for {row['id']}: {json.dumps(used_voices)}", flush=True)
        url = upload_public(sb, f"audio/{row['id']}.mp3", mp3_path.read_bytes(), "audio/mpeg")
    finally:
        mp3_path.unlink(missing_ok=True)
    c["audio_url"] = url
    c["speaker_voices"] = used_voices
    c["transcript"] = "\n".join(f"Speaker {t.get('speaker','A')}: {clean_tts_text(t.get('text',''))}" for t in turns if clean_tts_text(t.get("text", "")))
    c["audio_script"] = c["transcript"]
    populate_l123_question_audios(sb, row["id"], tc, c, force_own=force_q_audio)
    return c, turns

def build_flow_prompts(api_key, row, turns):
    script = "\n".join(f"{t.get('speaker','A')}: {t.get('text','')}" for t in turns)
    return gemini_text(
        api_key,
        "Create 6 sequential Google Flow / Veo 3.1 video prompts (each 8s-10s, 16:9 realistic Canadian office/table discussion, "
        "keeping the exact same 3 speakers' appearance across every clip, matching the conversation arc below for a ~1-2 min CELPIP L5 discussion):\n"
        f"Title: {row['title']}\nScript:\n{script}\n"
        'Return ONLY JSON array of strings.',
        expect_json=True,
    )

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", help="Process a single question ID")
    ap.add_argument("--task", help="Filter by task_code (e.g. celpip_s3, celpip_l5)")
    ap.add_argument("--limit", type=int, default=3)
    ap.add_argument("--apply", action="store_true", help="Upload & update Supabase")
    ap.add_argument("--replace-video", nargs=2, metavar=("QUESTION_ID", "MP4_PATH"), help="Upload Google Flow MP4 and attach video_url")
    args = ap.parse_args()

    env = load_env()
    sb = create_client(env["NEXT_PUBLIC_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])
    api_key = env.get("GEMINI_API_KEY")

    if args.replace_video:
        qid, mp4_file = args.replace_video
        mp4_path = Path(mp4_file)
        if not mp4_path.exists():
            raise SystemExit(f"MP4 not found: {mp4_path}")
        row = sb.table("exam_questions").select("id, content").eq("id", qid).single().execute().data
        url = upload_public(sb, f"video/{qid}.mp4", mp4_path.read_bytes(), "video/mp4")
        c = dict(row.get("content") or {})
        c["video_url"] = url
        sb.table("exam_questions").update({"content": c}).eq("id", qid).execute()
        print(f"Replaced video_url for {qid} -> {url}")
        return

    if not api_key:
        raise SystemExit("Missing GEMINI_API_KEY in .env.local")

    q = sb.table("exam_questions").select("id, task_code, title, status, content")
    if args.id:
        q = q.eq("id", args.id)
    else:
        q = q.eq("status", "quarantined")
    if args.task:
        q = q.eq("task_code", args.task)
    rows = q.limit(args.limit).execute().data or []
    print(f"Selected {len(rows)} row(s).")

    for row in rows:
        tc = str(row.get("task_code", "")).lower()
        print(f"-> {row['id']} [{tc}] {row['title']}")
        if not args.apply:
            continue
        if tc in IMAGE_TASKS:
            new_c = process_image(sb, api_key, row)
        elif tc in AUDIO_TASKS:
            new_c, _ = process_audio(sb, api_key, row, three_speakers=False, force_q_audio=bool(args.id))
        elif tc in VIDEO_TASKS:
            new_c = process_image(sb, api_key, row)
            audio_c, turns = process_audio(sb, api_key, row, three_speakers=True)
            new_c.update(audio_c)
            new_c["video_prompts"] = build_flow_prompts(api_key, row, turns)
            print("  Saved Flow prompts:", json.dumps(new_c["video_prompts"], ensure_ascii=False))
        else:
            print("  Skip (text-only task)")
            continue
        sb.table("exam_questions").update({"content": new_c}).eq("id", row["id"]).execute()
        print(f"  Updated {row['id']}")

if __name__ == "__main__":
    main()
