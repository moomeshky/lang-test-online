import time
import urllib.request
import re
CELPIP_2D_SUFFIX = "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, simple everyday cartoon people and objects, clean uncluttered light background:"

CELPIP_2D_TASKS = {"celpip_s3", "celpip_s4", "celpip_s8"}
CELPIP_S8_EXTRA = "isolated on a plain uncluttered white background, simple sketchy shadows"

def apply_celpip_2d_style(prompt: str, task_type: str) -> str:
    t = (task_type or "").lower().strip()
    s = (prompt or "").strip()
    if not any(k in t for k in ("celpip_s3", "celpip_s4", "celpip_s8", "pair_s3", "pair_s4", "s3", "s4", "s8")):
        return s
    # Strip photography/camera phrasing that forces realistic photos
    for pat in (
        r",?\s*shot in[^,.]*",
        r",?\s*with a?\s*shallow depth of field",
        r",?\s*depth of field",
        r",?\s*(clear\s+)?natural daylight",
        r",?\s*cinematic lighting",
        r",?\s*photorealistic",
        r",?\s*photo[- ]realistic",
        r",?\s*dslr",
        r",?\s*bokeh",
        r",?\s*3d render",
        r",?\s*pixar style",
        r"photograph of",
        r"photo of",
    ):
        s = re.sub(pat, "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,.;")
    if "naive hand-drawn 2d" not in s.lower():
        s = f"{CELPIP_2D_SUFFIX} {s}"
    if t == "celpip_s8" and "plain uncluttered white background" not in s.lower():
        s = f"{s}, {CELPIP_S8_EXTRA}"
    return s

import base64, hashlib, http.server, io, json, mimetypes, os, queue, re, socketserver, subprocess, sys, threading, urllib.error, urllib.parse, urllib.request
from pathlib import Path
from supabase import create_client

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import rebuild_chart

PORT = 8777
ROOT = Path(__file__).resolve().parent.parent
GEN_SCRIPT = ROOT / "scripts" / "generate_exam_media.py"
CHART_IN_DIR = ROOT / "scripts" / "input_charts"
CHART_OUT_DIR = ROOT / "scripts" / "output_charts"
CORE_P_OUT_DIR = ROOT / "scripts" / "output_core_p"
BUCKET = "exam-media"

def load_env():
    env = dict(os.environ)
    p = ROOT / ".env.local"
    if p.exists():
        for line in p.read_text(encoding="utf-8-sig", errors="ignore").splitlines():
            m = re.match(r"^([^#=]+)=(.*)$", line.strip())
            if m and m.group(1).strip() not in env:
                env[m.group(1).strip()] = m.group(2).strip().strip("\"'")
    return env

ENV = load_env()
SB = create_client(ENV["NEXT_PUBLIC_SUPABASE_URL"], ENV["SUPABASE_SERVICE_ROLE_KEY"])

SHARED_S34 = (
    "OFFICIAL CELPIP SHARED S3+S4 SCENE: Busy, vibrant multi-person everyday scene "
    "(5-8 distinct people doing clear activities across foreground, midground, and background) "
    "that ALSO includes 1-2 unmistakable mid-action tension clues right before something happens "
    "(works for both Task 3 Describing a Scene AND Task 4 Making Predictions)."
)

TASK_VISUAL_RULES = {
    "celpip_s3": SHARED_S34,
    "celpip_s4": SHARED_S34,
    "celpip_s5": "OFFICIAL CELPIP S5 OPTION COMPARISON: Clear, realistic product/venue/option photo showcasing distinctive comparable features, materials, layout, and quality/value cues for choosing between Option A and Option B and persuading someone against a 3rd counter-option.",
    "celpip_s8": "UNMISTAKABLY UNUSUAL & BIZARRE: Make the main subject genuinely weird, quirky, surprising, and one-of-a-kind — absurd sculptural design, unexpected mismatched parts, hilarious visual juxtaposition, strange proportions, or bizarre surreal detail in an ordinary setting. NEVER generate a normal or plain everyday photo.",
    "celpip_r2": "OFFICIAL CELPIP R2 DIAGRAM: Bright, crisp, organized flat informational brochure, flyer, schedule, or comparison chart WITH clear readable English headings, short labels, prices, and bullet sections (text IS required for R2).",
    "describe_image": "INFORMATIVE VISUAL: Crisp, uncluttered real-world scene, chart, or visual with clear focal elements to describe.",
    "di": "INFORMATIVE VISUAL: Crisp, uncluttered real-world scene, chart, or visual with clear focal elements to describe.",
}

def get_row(qid):
    return SB.table("exam_questions").select("*").eq("id", qid).single().execute().data

def _xml_esc(s):
    return (
        str(s or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&apos;")
    )

def _wrap_words(text, max_chars):
    words = re.sub(r"\s+", " ", str(text or "")).strip().split(" ")
    words = [w for w in words if w]
    lines, cur = [], ""
    for w in words:
        if not cur:
            cur = w
        elif len(cur) + 1 + len(w) <= max_chars:
            cur += " " + w
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

def _compress_to_jpeg_data_uri(raw_bytes, ct="image/jpeg"):
    try:
        import io
        from PIL import Image
        im = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        im.thumbnail((384, 272))
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=84, optimize=True)
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return f"data:{ct};base64," + base64.b64encode(raw_bytes).decode("ascii")

def _fetch_pixabay_data_uri(query, used_urls):
    px_key = ENV.get("PIXABAY_API_KEY")
    if not px_key or not str(query or "").strip():
        return None
    words = re.sub(r"[^a-zA-Z0-9\s]", " ", str(query)).strip().split()
    candidates = [" ".join(words[:3]), " ".join(words[:2]), words[0] if words else ""]
    for q in candidates:
        if not q:
            continue
        try:
            u = f"https://pixabay.com/api/?key={urllib.parse.quote(px_key)}&q={urllib.parse.quote(q)}&image_type=photo&orientation=horizontal&safesearch=true&per_page=8"
            req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
            data = json.loads(urllib.request.urlopen(req, timeout=12).read().decode("utf-8"))
            hits = data.get("hits") or []
            chosen = next((h for h in hits if h.get("webformatURL") and h["webformatURL"] not in used_urls), hits[0] if hits else None)
            img_url = (chosen or {}).get("webformatURL") or (chosen or {}).get("previewURL")
            if not img_url:
                continue
            used_urls.add(img_url)
            ireq = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0"})
            ibytes = urllib.request.urlopen(ireq, timeout=15).read()
            if len(ibytes) > 1000:
                return _compress_to_jpeg_data_uri(ibytes)
        except Exception:
            continue
    return None

def _gen_spot_photo_data_uri(photo_prompt, pixabay_query=None, used_urls=None):
    if used_urls is None:
        used_urls = set()
    clean_pr = (
        "Clean commercial daylight product or subject photograph, centered subject, crisp focus, plain clean background, "
        "strictly NO text, NO words, NO letters, NO numbers, NO watermarks: " + str(photo_prompt or "")
    )[:520]
    cf_acc = ENV.get("CLOUDFLARE_ACCOUNT_ID")
    cf_tok = ENV.get("CLOUDFLARE_API_TOKEN")
    if cf_acc and cf_tok:
        try:
            url = f"https://api.cloudflare.com/client/v4/accounts/{cf_acc}/ai/run/@cf/black-forest-labs/flux-1-schnell"
            body = json.dumps({"prompt": clean_pr, "steps": 4, "width": 384, "height": 256}).encode("utf-8")
            req = urllib.request.Request(url, data=body, headers={"Authorization": f"Bearer {cf_tok}", "Content-Type": "application/json"})
            resp = json.loads(urllib.request.urlopen(req, timeout=30).read().decode("utf-8"))
            b64 = (resp.get("result") or {}).get("image")
            if b64:
                return _compress_to_jpeg_data_uri(base64.b64decode(b64), "image/png")
        except Exception as cf_err:
            if not ENV.get("PIXABAY_API_KEY") and "429" in str(cf_err):
                time.sleep(5)
                try:
                    resp = json.loads(urllib.request.urlopen(req, timeout=30).read().decode("utf-8"))
                    b64 = (resp.get("result") or {}).get("image")
                    if b64:
                        return _compress_to_jpeg_data_uri(base64.b64decode(b64), "image/png")
                except Exception:
                    pass
    if pixabay_query:
        px_uri = _fetch_pixabay_data_uri(pixabay_query, used_urls)
        if px_uri:
            return px_uri
    return None

def generate_r2_svg(row):
    api_key = ENV.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("Missing GEMINI_API_KEY in .env.local")
    c = dict(row.get("content") or {})
    title = str(row.get("title") or "Informational Brochure").strip()
    text = str(c.get("passage_text") or c.get("passage") or c.get("document_2") or c.get("prompt_text") or "").strip()
    cloze = str(c.get("inline_cloze_text") or c.get("document_2") or "").strip()
    mcqs = "\n".join(
        f"Q{i+1}: {q.get('prompt','')} -> {' | '.join(q.get('options') or [])}"
        for i, q in enumerate(c.get("mcq_items") or [])
        if isinstance(q, dict)
    )
    if len(text) < 20:
        raise RuntimeError("No readable passage_text found to build R2 brochure diagram.")

    extract_prompt = f"""You are designing an authentic, visually rich CELPIP Reading Part 2 brochure/catalog/flyer diagram.
Convert the source material below into a structured JSON specification for our hybrid photo+vector brochure renderer.
STRICT RULES:
1. NEVER write "CELPIP", "Reading Part 2", or "Apply a Diagram" in brand_header or brand_subheader! Make it a realistic Canadian business catalog, menu, hotel listing, or event flyer.
2. Preserve EVERY SINGLE factual detail, price, time, duration, date, phone/website, location, warranty rule, and footnote verbatim so all questions are 100% answerable from the diagram alone.
3. Choose "layout": "photo_catalog" (3-4 stacked comparison rows with left photo, middle bullets, right price/time box) OR "illustrated_flyer" (2-column flyer cards with photo thumbnails + bottom guidelines box).
4. Provide 3-4 items in "items", each with a vivid text-free "photo_prompt" describing ONLY the physical object/food/place/activity.
Return ONLY valid JSON:
{{"layout":"photo_catalog","brand_header":"...","brand_subheader":"...","accent_color":"#1e3a8a","items":[{{"name":"...","badge_or_price":"...","secondary_meta":"...","rating_stars":0,"bullets":["..."],"photo_prompt":"...","pixabay_query":"2-3 simple English photo nouns"}}],"footer_notes":["..."]}}

Title: {title}
Source Text:
{text[:3200]}
Questions/Email Context:
{cloze[:1000]}
{mcqs[:1200]}"""

    models = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"]
    spec = None
    last_err = None
    for model in models:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            body = json.dumps({
                "contents": [{"parts": [{"text": extract_prompt}]}],
                "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json", "maxOutputTokens": 3000},
            }).encode("utf-8")
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            raw_json = re.sub(r"^```json\s*|```$", "", data["candidates"][0]["content"]["parts"][0]["text"].strip(), flags=re.I).strip()
            parsed = json.loads(raw_json)
            if isinstance(parsed.get("items"), list) and len(parsed["items"]) >= 2:
                spec = parsed
                break
        except Exception as e:
            last_err = e
    if not spec:
        raise RuntimeError(f"Gemini R2 spec extraction failed: {last_err}")

    items = spec["items"][:4]
    used_urls = set()
    for it in items:
        q_fallback = it.get("pixabay_query") or " ".join(re.sub(r"[^a-zA-Z0-9\s]", " ", str(it.get("name") or "")).split()[:3])
        it["photo_uri"] = _gen_spot_photo_data_uri(it.get("photo_prompt") or it.get("name"), q_fallback, used_urls)

    palettes = [
        ("#1e3a8a", "#eff6ff", "#dbeafe", "#1e40af"),
        ("#0f5132", "#ecfdf5", "#d1fae5", "#065f46"),
        ("#7c2d12", "#fff7ed", "#ffedd5", "#9a3412"),
        ("#155e75", "#ecfeff", "#cffafe", "#0e7490"),
    ]
    primary, light_bg, badge_bg, badge_txt = palettes[len(title) % len(palettes)]
    header_title = re.sub(r"celpip|reading\s+part\s*2|apply\s+a\s+diagram", "", str(spec.get("brand_header") or title), flags=re.I).strip() or title
    subheader = re.sub(r"celpip|reading\s+part\s*2|apply\s+a\s+diagram", "", str(spec.get("brand_subheader") or ""), flags=re.I).strip()

    W, pad_x = 980, 24
    inner_w = W - pad_x * 2
    header_h = 86 if subheader else 68
    cursor_y = 20 + header_h + 16
    defs, blocks = [], []

    if spec.get("layout") == "illustrated_flyer":
        gap = 16
        card_w = (inner_w - gap) // 2
        for r in range(0, len(items), 2):
            pair = items[r:r + 2]
            heights = []
            for it in pair:
                bl_cnt = sum(max(1, len(_wrap_words(b, 50))) for b in (it.get("bullets") or []))
                m_extra = (22 if it.get("badge_or_price") else 0) + (20 if it.get("secondary_meta") else 0)
                heights.append(max(255, 154 + m_extra + bl_cnt * 19 + len(it.get("bullets") or []) * 4 + 18))
            row_h = max(heights)
            for c_idx, it in enumerate(pair):
                g_idx = r + c_idx
                cx = pad_x + c_idx * (card_w + gap)
                cy = cursor_y
                tw, th, tx, ty = 148, 104, cx + 14, cy + 48
                cid = f"r2f_{g_idx}"
                defs.append(f'<clipPath id="{cid}"><rect x="{tx}" y="{ty}" width="{tw}" height="{th}" rx="7"/></clipPath>')
                if it.get("photo_uri"):
                    p_svg = f'<rect x="{tx-1}" y="{ty-1}" width="{tw+2}" height="{th+2}" rx="8" fill="#e2e8f0" stroke="#cbd5e1"/><image href="{it["photo_uri"]}" x="{tx}" y="{ty}" width="{tw}" height="{th}" preserveAspectRatio="xMidYMid slice" clip-path="url(#{cid})"/>'
                else:
                    p_svg = f'<rect x="{tx}" y="{ty}" width="{tw}" height="{th}" rx="7" fill="{light_bg}" stroke="#cbd5e1"/>'
                rx, ry, sm = tx + tw + 14, ty + 22, ""
                if it.get("badge_or_price"):
                    for pl in _wrap_words(it["badge_or_price"], 28):
                        sm += f'<text x="{rx}" y="{ry}" fill="{badge_txt}" font-size="14.5" font-weight="800">{_xml_esc(pl)}</text>'
                        ry += 19
                    ry += 4
                if it.get("secondary_meta"):
                    for sl in _wrap_words(it["secondary_meta"], 30):
                        sm += f'<text x="{rx}" y="{ry}" fill="#334155" font-size="13" font-weight="600">{_xml_esc(sl)}</text>'
                        ry += 18
                by, b_svg = ty + th + 22, ""
                for b in (it.get("bullets") or []):
                    for li, ln in enumerate(_wrap_words(b, 54)):
                        if li == 0:
                            b_svg += f'<circle cx="{cx+19}" cy="{by-4.5}" r="2.6" fill="{primary}"/>'
                        b_svg += f'<text x="{cx+29}" y="{by}" fill="#1e293b" font-size="13.5" font-weight="500">{_xml_esc(ln)}</text>'
                        by += 18.5
                    by += 4
                blocks.append(f'<g><rect x="{cx}" y="{cy}" width="{card_w}" height="{row_h}" rx="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/><rect x="{cx}" y="{cy}" width="{card_w}" height="36" rx="10" fill="{badge_bg}"/><rect x="{cx}" y="{cy+24}" width="{card_w}" height="12" fill="{badge_bg}"/><text x="{cx+14}" y="{cy+24}" fill="{primary}" font-size="15.5" font-weight="800">{_xml_esc(str(it.get("name") or "")[:46])}</text>{p_svg}{sm}{b_svg}</g>')
            cursor_y += row_h + gap
    else:
        img_col_w, meta_col_w = 216, 224
        body_col_w = inner_w - img_col_w - meta_col_w
        for idx, it in enumerate(items):
            wb = [_wrap_words(b, 56) for b in (it.get("bullets") or [])]
            b_cnt = sum(max(1, len(x)) for x in wb)
            t_lines = _wrap_words(it.get("name") or f"Option {idx+1}", 42)
            row_h = max(164, 24 + len(t_lines) * 22 + b_cnt * 20 + len(wb) * 5 + 16)
            row_y = cursor_y
            ix, iw = pad_x + 14, img_col_w - 28
            ih = min(136, row_h - 28)
            iy = row_y + (row_h - ih) // 2
            cid = f"r2c_{idx}"
            defs.append(f'<clipPath id="{cid}"><rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" rx="8"/></clipPath>')
            if it.get("photo_uri"):
                p_svg = f'<rect x="{ix-1}" y="{iy-1}" width="{iw+2}" height="{ih+2}" rx="9" fill="#e2e8f0" stroke="#cbd5e1"/><image href="{it["photo_uri"]}" x="{ix}" y="{iy}" width="{iw}" height="{ih}" preserveAspectRatio="xMidYMid slice" clip-path="url(#{cid})"/>'
            else:
                p_svg = f'<rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" rx="8" fill="{light_bg}" stroke="#cbd5e1"/>'
            bx, ty, body_svg = pad_x + img_col_w + 14, row_y + 28, ""
            for tl in t_lines:
                body_svg += f'<text x="{bx}" y="{ty}" fill="{primary}" font-size="18" font-weight="800">{_xml_esc(tl)}</text>'
                ty += 22
            ty += 4
            for bl in wb:
                for li, ln in enumerate(bl):
                    if li == 0:
                        body_svg += f'<circle cx="{bx+5}" cy="{ty-4.5}" r="2.8" fill="{primary}"/>'
                    body_svg += f'<text x="{bx+16}" y="{ty}" fill="#1e293b" font-size="14" font-weight="500">{_xml_esc(ln)}</text>'
                    ty += 19.5
                ty += 5
            mx = pad_x + img_col_w + body_col_w
            my = row_y + 32
            meta_svg = f'<rect x="{mx}" y="{row_y+1}" width="{meta_col_w-1}" height="{row_h-2}" fill="{light_bg}"/><line x1="{mx}" y1="{row_y}" x2="{mx}" y2="{row_y+row_h}" stroke="#cbd5e1" stroke-width="1.2"/>'
            if it.get("badge_or_price"):
                for pl in _wrap_words(it["badge_or_price"], 22):
                    meta_svg += f'<text x="{mx + meta_col_w/2}" y="{my}" fill="{badge_txt}" font-size="16" font-weight="800" text-anchor="middle">{_xml_esc(pl)}</text>'
                    my += 21
                my += 8
            if it.get("secondary_meta"):
                for sl in _wrap_words(it["secondary_meta"], 25):
                    meta_svg += f'<text x="{mx + meta_col_w/2}" y="{my}" fill="#334155" font-size="13.5" font-weight="600" text-anchor="middle">{_xml_esc(sl)}</text>'
                    my += 18.5
            blocks.append(f'<g><rect x="{pad_x}" y="{row_y}" width="{inner_w}" height="{row_h}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/><line x1="{pad_x+img_col_w}" y1="{row_y+10}" x2="{pad_x+img_col_w}" y2="{row_y+row_h-10}" stroke="#e2e8f0" stroke-width="1.2"/>{p_svg}{body_svg}{meta_svg}</g>')
            cursor_y += row_h + 14

    notes = [n for n in (spec.get("footer_notes") or []) if str(n).strip()]
    if notes:
        wn = [ln for n in notes[:5] for ln in _wrap_words(n, 112)]
        fh = 34 + len(wn) * 19 + 10
        ny = cursor_y + 24
        nsvg = f'<rect x="{pad_x}" y="{cursor_y}" width="{inner_w}" height="{fh}" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.3"/><text x="{pad_x+16}" y="{ny}" fill="{primary}" font-size="13.5" font-weight="800">IMPORTANT INFORMATION &amp; NOTES:</text>'
        ny += 20
        for nl in wn:
            nsvg += f'<text x="{pad_x+16}" y="{ny}" fill="#1e293b" font-size="13" font-weight="500">• {_xml_esc(nl)}</text>'
            ny += 19
        blocks.append(nsvg)
        cursor_y += fh + 14

    total_h = cursor_y + 10
    sub_svg = f'<text x="{W/2}" y="76" fill="{badge_bg}" font-size="14.5" font-weight="600" text-anchor="middle">{_xml_esc(subheader)}</text>' if subheader else ""
    svg_out = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {total_h}" width="{W}" height="{total_h}" font-family="Arial, Helvetica, sans-serif">
  <defs>{"".join(defs)}</defs>
  <rect width="{W}" height="{total_h}" fill="#f1f5f9"/>
  <rect x="10" y="10" width="{W-20}" height="{total_h-20}" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <rect x="{pad_x}" y="20" width="{inner_w}" height="{header_h}" rx="10" fill="{primary}"/>
  <text x="{W/2}" y="{52 if subheader else 61}" fill="#ffffff" font-size="24" font-weight="800" text-anchor="middle">{_xml_esc(header_title.upper())}</text>
  {sub_svg}
  {"".join(blocks)}
</svg>'''
    return svg_out.encode("utf-8")

def sync_pair_image(qid, new_url, new_prompt=None):
    row = SB.table("exam_questions").select("id, task_code, content").eq("id", qid).single().execute().data
    c = dict(row.get("content") or {})
    pid = c.get("shared_pair_id")
    if not pid or row.get("task_code") not in ("celpip_s3", "celpip_s4"):
        return 0
    other_tc = "celpip_s4" if row.get("task_code") == "celpip_s3" else "celpip_s3"
    others = SB.table("exam_questions").select("id, content").eq("task_code", other_tc).execute().data or []
    cnt = 0
    for o in others:
        oc = dict(o.get("content") or {})
        if oc.get("shared_pair_id") == pid:
            oc["image_url"] = new_url
            if new_prompt:
                oc["image_prompt"] = new_prompt
            SB.table("exam_questions").update({"content": oc}).eq("id", o["id"]).execute()
            cnt += 1
    return cnt

def make_free_image_prompt(row):
    api_key = ENV.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY missing in .env.local")
    c = row.get("content") or {}
    tc = str(row.get("task_code") or "").lower()
    rule = TASK_VISUAL_RULES.get(tc, "Clean, realistic, exam-appropriate photograph with clear visual details.")

    # Gather ALL available student-report / reference descriptions first
    student_parts = []
    for key in ("source_summary", "scene_description", "description", "sample_answer", "model_answer", "transcript", "passage_text"):
        val = c.get(key)
        if val and str(val).strip():
            student_parts.append(f"{key}: {str(val).strip()[:900]}")
    notes = str(row.get("audit_notes") or "").strip()
    if notes and "auto-quarantined" not in notes.lower():
        student_parts.append(f"notes: {notes[:400]}")
    student_block = "\n".join(student_parts) if student_parts else "(none available)"

    txt = (
        "Write ONE vivid, concrete English photographic image prompt (no text overlays, no watermarks, 1-3 sentences).\n"
        "PRIORITY RULE:\n"
        "1) STRICTLY base the image on the STUDENT / SOURCE DESCRIPTION below whenever details exist — keep every object, color, shape, action, and setting they described faithful.\n"
        "2) ONLY if the description is missing or too vague to visualize, fill in the missing details following the task visual rule.\n\n"
        f"TASK VISUAL RULE ({tc}): {rule}\n"
        f"Title: {row.get('title')}\n"
        f"Question Context: {c.get('prompt_text') or c.get('prompt') or ''}\n"
        f"STUDENT / SOURCE DESCRIPTION:\n{student_block}"
    )
    body = json.dumps({"contents": [{"parts": [{"text": txt}]}], "generationConfig": {"temperature": 0.45}}).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={api_key}"
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode("utf-8"))
    return resp["candidates"][0]["content"]["parts"][0]["text"].strip()


def upload_to_storage(sp, b, ct):
    sp = sp.lstrip("/")
    SB.storage.from_("exam-media").upload(sp, b, {"content-type": ct, "upsert": "true"})
    return SB.storage.from_("exam-media").get_public_url(sp) + f"?v={int(time.time())}"

def _load_brand_font(size_px: int):
    from PIL import ImageFont
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
        r"C:\Windows\Fonts\seguisb.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for fp in candidates:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size_px)
            except Exception:
                continue
    return ImageFont.load_default()

def stamp_clbtrack_brand(raw_bytes: bytes):
    from PIL import Image, ImageDraw
    im = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")
    W, H = im.size
    scale = max(0.65, min(2.2, W / 1000.0))

    # Proportional bottom-right patch (~150x42 at W=1000, safely covering old footer text)
    patch_w = min(W, max(120, int(round(150 * scale))))
    patch_h = min(max(32, int(round(42 * scale))), max(28, int(round(H * 0.075))))
    x0, y0 = W - patch_w, H - patch_h

    corner_gray = im.crop((x0, y0, W, H)).convert("L")
    px = list(corner_gray.getdata())
    avg_lum = (sum(px) / len(px)) if px else 0
    light_ratio = (sum(1 for v in px if v >= 215) / len(px)) if px else 0
    is_light = avg_lum >= 220 or light_ratio >= 0.80

    font_size = max(13, min(30, int(round(18 * scale))))
    font = _load_brand_font(font_size)
    label = "CLBTrack"

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    tb = draw.textbbox((0, 0), label, font=font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]

    if is_light:
        # Paint clean solid white cover over bottom-right corner and draw muted slate CLBTrack
        cover_w = max(patch_w, tw + int(round(28 * scale)))
        cover_h = max(patch_h, th + int(round(18 * scale)))
        draw.rectangle([(W - cover_w, H - cover_h), (W, H)], fill=(255, 255, 255, 255))
        pad_x = max(10, int(round(14 * scale)))
        pad_y = max(8, int(round(10 * scale)))
        tx = W - pad_x - tw - tb[0]
        ty = H - pad_y - th - tb[1]
        draw.text((tx, ty), label, font=font, fill=(100, 116, 139, 255))
        mode = "light"
    else:
        # Semi-transparent white rounded pill with crisp dark slate text
        pad_x = max(10, int(round(12 * scale)))
        pad_y = max(6, int(round(7 * scale)))
        margin = max(10, int(round(12 * scale)))
        pill_w = tw + pad_x * 2
        pill_h = th + pad_y * 2
        px0 = W - margin - pill_w
        py0 = H - margin - pill_h
        px1 = W - margin
        py1 = H - margin
        radius = max(8, pill_h // 2)
        draw.rounded_rectangle(
            [(px0, py0), (px1, py1)],
            radius=radius,
            fill=(255, 255, 255, 218),
            outline=(226, 232, 240, 235),
            width=max(1, int(round(scale))),
        )
        tx = px0 + (pill_w - tw) / 2 - tb[0]
        ty = py0 + (pill_h - th) / 2 - tb[1]
        draw.text((tx, ty), label, font=font, fill=(15, 23, 42, 255))
        mode = "pill"

    out_im = Image.alpha_composite(im, overlay).convert("RGB")
    buf = io.BytesIO()
    out_im.save(buf, format="PNG", optimize=True)
    return buf.getvalue(), mode

def update_row_content(qid, c):
    SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()

def generate_free_image_bytes(prompt):
    try:
        return _generate_free_image_bytes_once(prompt)
    except urllib.error.HTTPError as e:
        if e.code == 429:
            print("429 rate limit, waiting 6s and retrying...", flush=True)
            time.sleep(6)
            return _generate_free_image_bytes_once(prompt)
        raise

def _generate_free_image_bytes_once(prompt):
    cf_acc = ENV.get("CLOUDFLARE_ACCOUNT_ID")
    cf_tok = ENV.get("CLOUDFLARE_API_TOKEN")
    if cf_acc and cf_tok:
        try:
            url = f"https://api.cloudflare.com/client/v4/accounts/{cf_acc}/ai/run/@cf/black-forest-labs/flux-1-schnell"
            body = json.dumps({"prompt": prompt, "steps": 4}).encode("utf-8")
            req = urllib.request.Request(url, data=body, headers={"Authorization": f"Bearer {cf_tok}", "Content-Type": "application/json"})
            resp = json.loads(urllib.request.urlopen(req, timeout=90).read().decode("utf-8"))
            return base64.b64decode(resp["result"]["image"]), "image/png", "png"
        except Exception as _cf_err:
            print(f"Cloudflare failed ({_cf_err}), falling back to Pollinations...", flush=True)
    q = urllib.parse.quote(prompt[:480])
    url = f"https://image.pollinations.ai/prompt/{q}?width=768&height=576&nologo=true"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    data = urllib.request.urlopen(req, timeout=120).read()
    if len(data) < 2000:
        raise RuntimeError("Image service rate-limited (wait ~45s) or returned empty data.")
    ct = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    ext = "png" if ct == "image/png" else "jpg"
    return data, ct, ext

HTML = r"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<title>Media Studio — CLBTrack</title>
<style>
  body{font-family:Vazirmatn,Tahoma,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;}
  .wrap{max-width:1050px;margin:auto;}
  h1{font-size:20px;margin:0 0 16px;}
  .bar{display:flex;flex-wrap:wrap;gap:10px;background:#1e293b;padding:14px;border-radius:12px;margin-bottom:16px;align-items:center;}
  select,input,textarea,button{font-family:inherit;font-size:13px;padding:8px 12px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f8fafc;}
  button,label.btn{cursor:pointer;font-weight:700;background:#2563eb;border:1px solid #2563eb;color:#fff;padding:8px 12px;border-radius:8px;font-size:12px;display:inline-flex;align-items:center;}
  button.sec{background:#475569;border-color:#475569;}
  button.auto{background:#9333ea;border-color:#9333ea;}
  button.pub{background:#16a34a;border-color:#16a34a;}
  label.imgbtn{background:#7c3aed;border-color:#7c3aed;}
  label.vidbtn{background:#059669;border-color:#059669;}
  button:disabled{opacity:.5;cursor:not-allowed;}
  .card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:14px;margin-bottom:12px;}
  .row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;}
  .title{font-weight:700;font-size:14px;}
  .meta{font-size:12px;color:#94a3b8;direction:ltr;text-align:right;margin-top:2px;}
  .badges{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;}
  .b{font-size:11px;padding:3px 8px;border-radius:99px;background:#334155;}
  .b.y{background:#065f46;color:#6ee7b7;}
  .prompts{background:#0f172a;border:1px solid #334155;border-radius:8px;padding:10px;margin-top:10px;direction:ltr;text-align:left;font-size:12px;white-space:pre-wrap;color:#cbd5e1;}
  .note{margin-top:6px;font-size:11px;color:#fbbf24;}
  #log{position:fixed;bottom:14px;left:16px;right:16px;max-width:1050px;margin:0 auto;z-index:999;background:#020617;border:1px solid #475569;border-radius:10px;padding:10px 36px 10px 12px;font-size:12px;color:#e2e8f0;direction:ltr;white-space:pre-wrap;max-height:140px;overflow-y:auto;box-shadow:0 10px 30px rgba(0,0,0,.6);display:none;}
  #logClose{position:absolute;top:6px;right:8px;background:transparent;border:0;color:#94a3b8;font-size:16px;padding:2px 6px;cursor:pointer;}
  .tabs{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;}
  .tabbtn{background:#1e293b;color:#cbd5e1;border:1px solid #334155;padding:8px 14px;border-radius:10px;font-weight:700;font-size:13px;cursor:pointer;}
  .tabbtn.active{background:#0284c7;color:#fff;border-color:#0284c7;}
  .paste-zone{border:2px dashed #475569;border-radius:12px;padding:16px;text-align:center;background:#0f172a;color:#cbd5e1;font-size:13px;cursor:pointer;transition:.15s;}
  .paste-zone:hover,.paste-zone.focus{border-color:#38bdf8;background:#0c192c;}
  .chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px;}
  @media (max-width:760px){.chart-grid{grid-template-columns:1fr;}}
  .chart-box{background:#0f172a;border:1px solid #334155;border-radius:8px;padding:8px;text-align:center;}
  .chart-box img{width:100%;max-height:280px;object-fit:contain;border-radius:6px;background:#fff;}
  .st-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;}
  .st-queued{background:#334155;color:#e2e8f0;}
  .st-processing{background:#b45309;color:#fef3c7;}
  .st-ready{background:#047857;color:#d1fae5;}
  .st-other{background:#1d4ed8;color:#dbeafe;}
  .st-error{background:#b91c1c;color:#fee2e2;}
  body{padding-bottom:110px;}
</style>
</head>
<body>
<div class="wrap">
  <h1>استودیوی گرافیکی تولید عکس، صدا و ویدیو (نسخه رایگان)</h1>
  <div class="tabs">
    <button type="button" id="btnTabMedia" class="tabbtn active" onclick="switchStudioTab('media')">تولید مدیا و صدا (همه آزمون‌ها)</button>
    <button type="button" id="btnTabCharts" class="tabbtn" onclick="switchStudioTab('charts')">شکارچی اسکرین‌شات و ساخت تمرین (PTE Core &amp; CELPIP)</button>
  </div>
  <div id="tabMedia">
  <div class="bar">
    <select id="mediaExam" onchange="onMediaExamChange()">
      <option value="celpip">CELPIP General</option>
      <option value="pte">PTE Core</option>
      <option value="tcf">TCF Canada</option>
    </select>
    <select id="task"></select>
    <input id="limit" type="number" min="1" max="100" value="50" style="width:70px;" />
    <button type="button" onclick="loadRows()">نمایش سوالات قرنطینه</button>
  </div>
  <div id="list"></div>
  </div>
  <div id="tabCharts" style="display:none;">
    <div class="card">
      <div class="row" style="align-items:center;gap:10px;">
        <button type="button" id="btnWatcher" onclick="toggleChartWatcher()" style="background:#334155;border:1px solid #475569;padding:10px 16px;font-size:13px;">پایش خودکار کلیپ‌بورد: خاموش (OFF)</button>
        <div style="display:flex;align-items:center;gap:6px;">
          <label for="chartExamType" style="font-size:12px;color:#cbd5e1;font-weight:700;">آزمون:</label>
          <select id="chartExamType" onchange="onChartExamChange()" style="min-width:130px;">
            <option value="pte">PTE Core</option>
            <option value="celpip">CELPIP General</option>
          </select>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <label for="chartTaskType" style="font-size:12px;color:#cbd5e1;font-weight:700;">تسک:</label>
          <select id="chartTaskType" onchange="onChartTaskTypeChange()" style="min-width:230px;"></select>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <label for="chartBrand" style="font-size:12px;color:#cbd5e1;font-weight:700;">فوتر برند:</label>
          <input id="chartBrand" type="text" value="CLBTrack" style="width:120px;direction:ltr;" />
        </div>
        <label style="background:#1e293b;border:1px solid #475569;padding:8px 12px;border-radius:8px;font-size:12px;cursor:pointer;color:#e2e8f0;font-weight:700;">
          انتخاب چند فایل تصویری
          <input id="chartFiles" type="file" multiple accept="image/*" style="display:none;" onchange="handleChartFiles(this.files)" />
        </label>
        <label style="display:inline-flex;align-items:center;gap:6px;background:#0f172a;border:1px solid #334155;padding:7px 10px;border-radius:8px;font-size:12px;cursor:pointer;color:#cbd5e1;font-weight:700;" title="برای سوالات طولانی مثل FIB-RW یا R3 یا W1 که در ۲ تا ۳ اسکرین‌شات جا شده‌اند">
          <input id="chartMergeSingle" type="checkbox" style="accent-color:#6366f1;width:14px;height:14px;cursor:pointer;" />
          <span>ارسال چند عکس به‌عنوان یک سوال واحد</span>
        </label>
        <button type="button" class="sec" onclick="pollChartJobs()">به‌روزرسانی لیست</button>
        <button type="button" id="btnSendTaskQ" class="auto" onclick="sendTaskToQuarantine(this)">ارسال تسک فعلی به قرنطینه</button>
        <button type="button" id="btnSendAllCoreP" class="pub" onclick="sendAllToQuarantine(this)">ارسال همه آماده‌ها به قرنطینه</button>
      </div>
      <div id="chartPasteZone" class="paste-zone" tabindex="0" style="margin-top:10px;">
        <strong>Ctrl+V</strong> را همین‌جا بزنید (یا وقتی پایش خودکار روشن است، در هر جای ویندوز <strong>Win+Shift+S</strong> بگیرید تا خودکار به صف اضافه و تبدیل شود)
      </div>
    </div>
    <div id="chartJobsList"></div>
  </div>
  <div id="log"><button id="logClose" type="button" onclick="document.getElementById('log').style.display='none'">×</button><span id="logTxt"></span></div>
</div>
<script>
const logEl = document.getElementById('log');
const logTxt = document.getElementById('logTxt');
function showLog(txt){ logEl.style.display='block'; logTxt.textContent=txt; }
function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function displayTitle(r){
  const raw = String(r.title || '').trim();
  const isGeneric = !raw || /^(?:listening\s+to\s+)?(?:problem\s+solving|daily\s+(?:life\s+)?conversation|listening\s+for\s+information|news\s+item|discussion|viewpoints)(?:\s*:\s*(?:\(section\)|$))?$/i.test(raw);
  if (!isGeneric) return raw;
  const c = r.content || {};
  const src = String(c.transcript || c.audio_script || c.prompt_text || '').replace(/\[Section\s*\d+\]/gi,'').replace(/(?:Speaker\s+[A-C]|Man|Woman)\s*:/gi,'').replace(/\s+/g,' ').trim();
  if (!src) return raw || r.id;
  return (raw || r.task_code) + ' — ' + src.slice(0, 72) + (src.length > 72 ? '…' : '');
}
const MEDIA_TASK_REGISTRY = {
  celpip: [
    { code: 'celpip_s3', label: 'CELPIP S3 (تصویر مشترک S3+S4)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'celpip_s4', label: 'CELPIP S4 (تصویر مشترک S3+S4)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'celpip_s5', label: 'CELPIP S5 (تصویر مقایسه‌ای)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'celpip_s8', label: 'CELPIP S8 (موقعیت عجیب)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'celpip_r2', label: 'CELPIP R2 (دیاگرام)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: true },
    { code: 'celpip_l1', label: 'CELPIP L1 (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'celpip_l2', label: 'CELPIP L2 (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'celpip_l3', label: 'CELPIP L3 (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'celpip_l4', label: 'CELPIP L4 (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'celpip_l5', label: 'CELPIP L5 (صدا + ویدیو)', needsImage: true, needsAudio: true, needsVideo: true, hasMcq: true },
    { code: 'celpip_l6', label: 'CELPIP L6 (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
  ],
  pte: [
    { code: 'di', label: 'PTE DI — Describe Image (تصویر)', needsImage: true, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'rs', label: 'PTE RS — Repeat Sentence (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'wfd', label: 'PTE WFD — Write from Dictation (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'asq', label: 'PTE ASQ — Answer Short Question (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'rts', label: 'PTE RTS — Respond to a Situation (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'sst', label: 'PTE SST — Summarize Spoken Text (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'fib_l', label: 'PTE FIB-L — Listening FIB (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
    { code: 'mcm_l', label: 'PTE MCM-L — Listening MCQ Multiple (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'mcs_l', label: 'PTE MCS-L — Listening MCQ Single (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'smw', label: 'PTE SMW — Select Missing Word (صدا + بوق 1kHz)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'hiw', label: 'PTE HIW — Highlight Incorrect Words (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: false },
  ],
  tcf: [
    { code: 'tcf_co', label: 'TCF CO — Compréhension orale (صدا)', needsImage: false, needsAudio: true, needsVideo: false, hasMcq: true },
    { code: 'tcf_ce', label: 'TCF CE — Compréhension écrite', needsImage: false, needsAudio: false, needsVideo: false, hasMcq: true },
    { code: 'tcf_ee_t1', label: 'TCF EE T1 — Message simple', needsImage: false, needsAudio: false, needsVideo: false, hasMcq: false },
    { code: 'tcf_eo_t1', label: 'TCF EO T1 — Entretien dirigé', needsImage: false, needsAudio: false, needsVideo: false, hasMcq: false },
  ],
};

function getMediaTaskCaps(exam, taskCode){
  const ex = String(exam || '').toLowerCase();
  const tc = String(taskCode || '').toLowerCase();
  const pools = ex && MEDIA_TASK_REGISTRY[ex] ? [MEDIA_TASK_REGISTRY[ex]] : Object.values(MEDIA_TASK_REGISTRY);
  for (const list of pools) {
    const hit = list.find(x => x.code === tc);
    if (hit) return hit;
  }
  return { code: tc, needsImage: false, needsAudio: false, needsVideo: false, hasMcq: false };
}

function onMediaExamChange(){
  const exam = (document.getElementById('mediaExam')?.value || 'celpip').trim();
  const sel = document.getElementById('task');
  if (!sel) return;
  const list = MEDIA_TASK_REGISTRY[exam] || MEDIA_TASK_REGISTRY.celpip;
  sel.innerHTML = list.map(t => `<option value="${t.code}">${t.label}</option>`).join('');
}
onMediaExamChange();

async function loadRows(preserveScroll){
  const prevY = preserveScroll ? window.scrollY : null;
  const exam = (document.getElementById('mediaExam')?.value || 'celpip').trim();
  const task = document.getElementById('task').value;
  const limit = document.getElementById('limit').value;
  const res = await fetch(`/api/rows?exam=${encodeURIComponent(exam)}&task=${encodeURIComponent(task)}&limit=${limit}`);
  const rows = await res.json();
  const list = document.getElementById('list');
  if(!rows.length){ list.innerHTML='<div class="card">سوال قرنطینه‌ای برای این تسک پیدا نشد.</div>'; return; }
  const bust = Date.now();
  list.innerHTML = rows.map(r => {
    const c = r.content || {};
    const caps = getMediaTaskCaps(r.exam_type || exam, r.task_code);
    const isCelpipRow = String(r.exam_type || exam).toLowerCase() === 'celpip';
    const prompts = Array.isArray(c.video_prompts) ? c.video_prompts : [];
    const imgSrc = c.image_url ? `${c.image_url}${c.image_url.includes('?')?'&':'?'}v=${bust}` : '';
    const s5Opts = r.task_code==='celpip_s5' ? [...(c.compare_options||[]), ...(c.compare_counter_option?[c.compare_counter_option]:[])] : [];
    const s5Grid = s5Opts.length ? '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px;">' + s5Opts.map((o,i)=>'<div style="background:#0f172a;border:1px solid #334155;border-radius:8px;padding:6px;text-align:center;"><div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;">'+(o?.name||o?.title||('Option '+(i+1)))+'</div>'+(o?.image_url?'<a href="'+o.image_url+'" target="_blank"><img src="'+o.image_url+(o.image_url.includes('?')?'&':'?')+'v='+bust+'" style="width:100%;height:150px;object-fit:cover;border-radius:6px;"/></a>':'<div style="height:150px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:11px;">بدون عکس</div>')+'</div>').join('') + '</div>' : '';
    const badgesHtml = [
      caps.needsImage ? `<span class="b ${(r.task_code==='celpip_s5'?([c.compare_options?.[0]?.image_url,c.compare_options?.[1]?.image_url,c.compare_counter_option?.image_url].filter(Boolean).length===3):!!c.image_url)?'y':''}">${r.task_code==='celpip_s5'?(`${[c.compare_options?.[0]?.image_url,c.compare_options?.[1]?.image_url,c.compare_counter_option?.image_url].filter(Boolean).length}/3 عکس`):(c.image_url?'عکس دارد':'بدون عکس')}</span>` : '',
      caps.needsAudio ? `<span class="b ${c.audio_url?'y':''}">${c.audio_url?'صدا دارد':'بدون صدا'}</span>` : '',
      caps.needsVideo ? `<span class="b ${c.video_url?'y':''}">${c.video_url?'ویدیو دارد':'بدون ویدیو'}</span>` : '',
    ].filter(Boolean).join('');

    const capBtns = [
      isCelpipRow ? `<button type="button" class="sec" onclick="autoRepairRow('${r.id}', this, false)" style="background:#0d9488;border-color:#0d9488;">تکمیل خودکار (MCQ/متن)</button>` : '',
      isCelpipRow && caps.hasMcq ? `<button type="button" class="sec" onclick="autoRepairRow('${r.id}', this, true)" style="background:#d97706;border-color:#d97706;">بازسازی MCQ</button>` : '',
      caps.needsImage ? `<button type="button" class="auto" onclick="autoGenImg('${r.id}', this)">تولید خودکار عکس</button>` : '',
      caps.needsImage ? `<button type="button" class="sec" onclick="makePrompt('${r.id}', this)">پرامپت عکس</button>` : '',
      caps.needsImage ? `<label class="btn imgbtn">آپلود عکس<input type="file" accept="image/*" style="display:none" onchange="uploadImg('${r.id}', this)"></label>` : '',
      caps.needsImage && c.image_url ? `<button type="button" class="sec" style="background:#4f46e5;border-color:#4f46e5;color:#fff;" onclick="stampBrand('${r.id}', this)">مهر CLBTrack</button>` : '',
      caps.needsAudio ? `<button type="button" onclick="genAudio('${r.id}', this)">تولید صدا</button>` : '',
      caps.needsVideo ? `<button type="button" style="background:#0284c7;color:#fff;border:0;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer;" onclick="buildL5Video('${r.id}', this)">ساخت ویدیوی L5</button>` : '',
      caps.needsVideo ? `<label class="btn vidbtn">آپلود MP4<input type="file" accept="video/mp4" style="display:none" onchange="uploadMp4('${r.id}', this)"></label>` : '',
      `<button type="button" class="pub" onclick="publishRow('${r.id}', this)">انتشار در سایت</button>`,
      `<button type="button" style="background:#dc2626;color:#fff;border:0;border-radius:8px;padding:7px 12px;font-weight:700;cursor:pointer;" onclick="deleteRow('${r.id}', this)">حذف</button>`,
    ].filter(Boolean).join('');

    return `<div class="card">
      <div class="row">
        <div style="flex:1;min-width:260px;">
          <div class="title">${esc(displayTitle(r))}</div>
          <div class="meta">${esc(r.exam_type || exam)} | ${esc(r.id)} | ${esc(r.task_code)}${c.shared_pair_id ? ` | pair:${esc(c.shared_pair_id)}` : ''}</div>
          <div class="badges">${badgesHtml}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${capBtns}</div>
      </div>
      ${s5Grid}
      <div style="margin-top:8px;display:grid;gap:6px;">
        <input id="t_${r.id}" value="${esc(r.title||'')}" placeholder="عنوان سوال" style="width:100%;box-sizing:border-box;direction:ltr;text-align:left;" />
        <textarea id="p_${r.id}" rows="2" placeholder="متن سوال / اسکریپت" style="width:100%;box-sizing:border-box;direction:ltr;text-align:left;">${esc(c.audio_script||c.prompt_text||c.prompt||c.passage_text||'')}</textarea>
        ${caps.needsImage ? `<textarea id="ip_${r.id}" rows="2" placeholder="پرامپت عکس" style="width:100%;box-sizing:border-box;direction:ltr;text-align:left;color:#cbd5e1;">${esc(c.image_prompt||'')}</textarea>` : ''}
        <div><button type="button" class="sec" onclick="saveEdit('${r.id}', this)">ذخیره ویرایش</button></div>
      </div>
      ${r.audit_notes ? `<div class="note">${esc(r.audit_notes)}</div>` : ''}
      ${(function(){const tx=[c.transcript,c.audio_script,c.dialogue,c.script,c.passage_text].find(x=>typeof x==="string"&&x.trim())||(Array.isArray(c.segments)?c.segments.map(sg=>sg&&((sg.transcript||sg.text)||"")).filter(Boolean).join("\n\n"):"")||"";return tx?"<div style=\"margin-top:10px;background:#0f172a;border:1px solid #334155;border-radius:8px;padding:10px;font-size:12px;line-height:1.6;max-height:180px;overflow-y:auto;white-space:pre-wrap;direction:ltr;text-align:left;\"><div style=\"font-weight:700;color:#93c5fd;margin-bottom:4px;\">Transcript / Script:</div>"+esc(tx)+"</div>":"";})()}
      ${(function(){const segs=Array.isArray(c.audio_segments)?c.audio_segments.filter(sg=>sg&&sg.audio_url):[]; if(segs.length){return '<div style="margin-top:8px;display:grid;gap:6px;">'+segs.map((sg,si)=>{const u=sg.audio_url+(sg.audio_url.includes('?')?'&':'?')+'v='+bust; return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span style="font-size:11px;font-weight:700;color:#93c5fd;min-width:68px;">بخش '+(si+1)+':</span><audio controls preload="none" src="'+esc(u)+'" style="height:34px;max-width:100%;" onerror="this.nextElementSibling.style.display=\'inline\'"></audio><span style="display:none;color:#fca5a5;font-size:12px;">لینک فایل صوتی خراب است (404)</span><a href="'+esc(u)+'" target="_blank" style="font-size:11px;color:#60a5fa;">باز کردن</a></div>';}).join('')+'</div>';} if(c.audio_url){const u=c.audio_url+(c.audio_url.includes('?')?'&':'?')+'v='+bust; return '<div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><audio controls preload="none" src="'+esc(u)+'" style="height:36px;max-width:100%;" onerror="this.nextElementSibling.style.display=\'inline\'"></audio><span style="display:none;color:#fca5a5;font-size:12px;">لینک فعلی فایل صوتی خراب است (404)</span><a href="'+esc(u)+'" target="_blank" style="font-size:11px;color:#60a5fa;">باز کردن فایل صوتی</a></div>';} return '';})()}
      ${imgSrc ? `<div style="margin-top:8px;"><a href="${esc(imgSrc)}" target="_blank" rel="noopener" title="باز کردن عکس در اندازه اصلی" style="display:inline-block;"><img src="${esc(imgSrc)}" style="max-height:240px;max-width:100%;border-radius:8px;border:1px solid #334155;cursor:zoom-in;" onerror="this.parentElement.outerHTML='<span style=&quot;color:#fca5a5;font-size:12px;&quot;>لینک فعلی تصویر خراب است (404)</span>'"></a><div style="margin-top:4px;"><a href="${esc(imgSrc)}" target="_blank" rel="noopener" style="font-size:11px;color:#60a5fa;">باز کردن عکس با اندازه کامل ↗</a></div></div>` : ''}
      ${prompts.length ? `<div class="prompts"><b>Google Flow Prompts:</b>\n${prompts.map((p,i)=>`[${i+1}] ${esc(p)}`).join('\n\n')}</div><div style="margin-top:6px;"><button type="button" class="sec" onclick="copyText(${JSON.stringify(prompts.join('\n\n'))})">کپی پرامپت‌های Flow</button></div>` : ''}
    </div>`;
  }).join('');
  if (prevY !== null) {
    requestAnimationFrame(() => window.scrollTo(0, prevY));
  }
}
function copyText(t){ navigator.clipboard.writeText(t); showLog('کپی شد.'); }
async function buildL5Video(id, btn){
  btn.disabled = true; btn.textContent = 'در حال ساخت...';
  showLog('Building L5 video + 3-person photo for ' + id + ' (takes ~60s)...');
  try {
    const res = await fetch('/api/build-l5-video', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.ok ? 'L5 Video ready! ' + (d.url||'') : (d.error || 'Error'));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = 'ساخت ویدیوی L5'; }
}
async function autoRepairRow(id, btn, forceMcq){
  const origLabel = btn.textContent;
  btn.disabled = true; btn.textContent = forceMcq ? 'در حال بازسازی...' : 'در حال تکمیل...';
  showLog((forceMcq ? 'Force-rebuilding MCQs for ' : 'Auto-repairing missing fields / MCQs for ') + id + '...');
  try {
    const res = await fetch('/api/auto-repair', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id, forceMcq: !!forceMcq}) });
    const d = await res.json();
    showLog(d.ok ? ('Repaired ' + id + ': ' + (d.repaired||[]).join(', ') + (d.remaining && d.remaining.length ? '\\nRemaining: ' + d.remaining.join(' | ') : '\\nAll text/MCQ checks passed!')) : (d.error || 'Repair error'));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = origLabel; }
}
async function autoGenImg(id, btn){
  btn.disabled = true; btn.textContent = 'در حال ساخت...';
  showLog(`Generating image for ${id}...`);
  try {
    const res = await fetch('/api/generate-image', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.s5 ? `S5: ${d.generated||0}/3 photos generated` + ((d.errors&&d.errors.length)?'\n'+d.errors.join('\n'):'') : (d.ok ? `Generated & synced (${d.synced||0} pair)!\n${d.url}` : (d.error || 'Error')));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = 'تولید خودکار عکس'; }
}
async function makePrompt(id, btn){
  btn.disabled = true; showLog(`Creating image prompt for ${id}...`);
  try {
    const res = await fetch('/api/image-prompt', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.ok ? `Image prompt saved!\n${d.prompt}` : (d.error || 'Error'));
    await loadRows(true);
  } finally { btn.disabled = false; }
}
async function saveEdit(id, btn){
  btn.disabled = true; btn.textContent = 'در حال ذخیره...';
  const title = document.getElementById(`t_${id}`)?.value || '';
  const prompt_text = document.getElementById(`p_${id}`)?.value || '';
  const image_prompt = document.getElementById(`ip_${id}`)?.value || '';
  try {
    const res = await fetch('/api/save-edit', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id, title, prompt_text, image_prompt}) });
    const d = await res.json();
    showLog(d.ok ? `Saved edits for ${id}.` : (d.error || 'Error'));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = 'ذخیره ویرایش'; }
}
async function uploadImg(id, inp){
  const f = inp.files[0]; if(!f) return;
  showLog(`Uploading ${f.name} for ${id}...`);
  const res = await fetch(`/api/upload-image?id=${encodeURIComponent(id)}&ct=${encodeURIComponent(f.type||'image/png')}`, { method:'POST', body: f });
  const d = await res.json();
  showLog(d.ok ? `Uploaded & synced (${d.synced||0} pair)!\n${d.url}` : (d.error || 'Upload error'));
  await loadRows(true);
}
async function stampBrand(id, btn){
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = 'در حال مهر...';
  showLog(`Stamping CLBTrack brand on ${id}...`);
  try {
    const res = await fetch('/api/stamp-brand', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.ok ? `Stamped CLBTrack (${d.mode}) & synced (${d.synced||0} pair)!\n${d.url}` : (d.error || 'Stamp error'));
    await loadRows(true);
  } catch (e) {
    showLog('Stamp request failed: ' + (e?.message || e));
  } finally { btn.disabled = false; btn.textContent = orig; }
}
async function genAudio(id, btn){
  btn.disabled = true; btn.textContent = 'در حال تولید صدا...';
  showLog(`Generating audio for ${id}...`);
  try {
    const res = await fetch('/api/generate', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!res.ok || !d.ok) {
      showLog('❌ خطا در تولید صدا:\n' + (d.error || d.output || `HTTP ${res.status}`));
    } else {
      showLog('✅ ' + (d.output || d.url || 'Audio generated!'));
    }
    await loadRows(true);
  } catch (e) {
    showLog('❌ Audio generation request failed: ' + (e?.message || e));
  } finally { btn.disabled = false; btn.textContent = 'تولید صدا'; }
}
async function uploadMp4(id, inp){
  const f = inp.files[0]; if(!f) return;
  showLog(`Uploading ${f.name} for ${id}...`);
  const res = await fetch(`/api/upload-video?id=${encodeURIComponent(id)}`, { method:'POST', body: f });
  const d = await res.json();
  showLog(d.ok ? `Replaced video_url:\n${d.url}` : (d.error || 'Upload error'));
  await loadRows();
}
async function publishRow(id, btn){
  btn.disabled = true; btn.textContent = 'در حال انتشار...';
  try {
    const res = await fetch('/api/publish', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.ok ? `Published ${id}!` : (d.error || 'Error'));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = 'انتشار در سایت'; }
}
async function deleteRow(id, btn) {
  if (!confirm('آیا مطمئن هستی که سوال ' + id + ' برای همیشه از Supabase حذف شود؟')) return;
  btn.disabled = true; btn.textContent = 'در حال حذف...';
  try {
    const res = await fetch('/api/delete', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.ok ? 'Deleted ' + id + '!' : (d.error || 'Error'));
    await loadRows(true);
  } finally { btn.disabled = false; btn.textContent = 'حذف'; }
}
loadRows();

let activeStudioTab = 'media';
let chartWatcherOn = false;
let chartPollTimer = null;

function switchStudioTab(tab){
  activeStudioTab = tab;
  document.getElementById('tabMedia').style.display = tab === 'media' ? 'block' : 'none';
  document.getElementById('tabCharts').style.display = tab === 'charts' ? 'block' : 'none';
  document.getElementById('btnTabMedia').className = 'tabbtn' + (tab === 'media' ? ' active' : '');
  document.getElementById('btnTabCharts').className = 'tabbtn' + (tab === 'charts' ? ' active' : '');
  if (tab === 'charts') {
    pollChartJobs();
    if (!chartPollTimer) chartPollTimer = setInterval(pollChartJobs, 1500);
  } else if (chartPollTimer) {
    clearInterval(chartPollTimer);
    chartPollTimer = null;
  }
}

function updateWatcherBtn(){
  const btn = document.getElementById('btnWatcher');
  if (!btn) return;
  if (chartWatcherOn) {
    btn.textContent = '🟢 پایش خودکار کلیپ‌بورد: روشن (ON)';
    btn.style.background = '#059669';
    btn.style.borderColor = '#10b981';
  } else {
    btn.textContent = 'پایش خودکار کلیپ‌بورد: خاموش (OFF)';
    btn.style.background = '#334155';
    btn.style.borderColor = '#475569';
  }
}

const EXAM_TASK_OPTIONS = {
  pte: [
    ['describe_image', 'DI — Describe Image (نمودار / تصویر)'],
    ['ra', 'RA — Read Aloud'],
    ['rs', 'RS — Repeat Sentence'],
    ['rts', 'RTS — Respond to a Situation'],
    ['asq', 'ASQ — Answer Short Question'],
    ['swt', 'SWT — Summarize Written Text'],
    ['write_email', 'WE — Write Email'],
    ['rw_fib', 'FIB-RW — R&W Fill in the Blanks'],
    ['mcm_r', 'MCM-R — Reading MCQ (Multiple)'],
    ['reorder_paragraphs', 'RO — Re-order Paragraphs'],
    ['r_fib', 'FIB-R — Reading Fill in the Blanks'],
    ['mcs_r', 'MCS-R — Reading MCQ (Single)'],
    ['sst', 'SST — Summarize Spoken Text'],
    ['mcm_l', 'MCM-L — Listening MCQ (Multiple)'],
    ['fib_l', 'FIB-L — Listening Fill in the Blanks'],
    ['mcs_l', 'MCS-L — Listening MCQ (Single)'],
    ['smw', 'SMW — Select Missing Word'],
    ['hiw', 'HIW — Highlight Incorrect Words'],
    ['wfd', 'WFD — Write from Dictation'],
  ],
  celpip: [
    ['celpip_w1', 'W1 — Writing an Email'],
    ['celpip_w2', 'W2 — Survey Response'],
    ['celpip_s1', 'S1 — Giving Advice'],
    ['celpip_s2', 'S2 — Personal Experience'],
    ['celpip_s3', 'S3 — Describing a Scene (جفت خودکار S3+S4)'],
    ['celpip_s4', 'S4 — Making Predictions'],
    ['celpip_s5', 'S5 — Comparing & Persuading'],
    ['celpip_s6', 'S6 — Difficult Situation'],
    ['celpip_s7', 'S7 — Expressing Opinions'],
    ['celpip_s8', 'S8 — Unusual Situation'],
    ['celpip_r1', 'R1 — Reading Correspondence'],
    ['celpip_r2', 'R2 — Apply a Diagram'],
    ['celpip_r3', 'R3 — Reading for Information'],
    ['celpip_r4', 'R4 — Reading for Viewpoints'],
    ['celpip_l1', 'L1 — Listening Problem Solving'],
    ['celpip_l2', 'L2 — Daily Life Conversation'],
    ['celpip_l3', 'L3 — Listening for Information'],
    ['celpip_l4', 'L4 — News Item'],
    ['celpip_l5', 'L5 — Discussion (Video)'],
    ['celpip_l6', 'L6 — Viewpoints'],
  ],
};

function populateChartTasks(exam){
  const sel = document.getElementById('chartTaskType');
  if (!sel) return;
  const list = EXAM_TASK_OPTIONS[exam] || EXAM_TASK_OPTIONS.pte;
  sel.innerHTML = list.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
}

function onChartExamChange(){
  const exam = (document.getElementById('chartExamType')?.value || 'pte').trim();
  populateChartTasks(exam);
  onChartTaskTypeChange();
}

populateChartTasks('pte');

async function toggleChartWatcher(){
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  const exam_type = (document.getElementById('chartExamType')?.value || 'pte').trim();
  const task_type = (document.getElementById('chartTaskType')?.value || 'describe_image').trim();
  const next = !chartWatcherOn;
  try {
    const res = await fetch('/api/chart-watcher', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ enabled: next, brand, exam_type, task_type })
    });
    const d = await res.json();
    if (d.ok) {
      chartWatcherOn = !!d.watcher_enabled;
      updateWatcherBtn();
      showLog(chartWatcherOn ? 'پایش خودکار کلیپ‌بورد فعال شد (' + exam_type.toUpperCase() + ' / ' + task_type + ') — در هر جای ویندوز Win+Shift+S بگیرید.' : 'پایش خودکار کلیپ‌بورد متوقف شد.');
      pollChartJobs();
    } else {
      showLog('Watcher error: ' + (d.error || 'unknown'));
    }
  } catch (e) {
    showLog('Watcher error: ' + e);
  }
}

async function onChartTaskTypeChange(){
  if (!chartWatcherOn) return;
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  const exam_type = (document.getElementById('chartExamType')?.value || 'pte').trim();
  const task_type = (document.getElementById('chartTaskType')?.value || 'describe_image').trim();
  await fetch('/api/chart-watcher', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ enabled: true, brand, exam_type, task_type })
  }).catch(() => {});
}

function fileToBase64(file){
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function submitChartFile(file){
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  const exam_type = (document.getElementById('chartExamType')?.value || 'pte').trim();
  const task_type = (document.getElementById('chartTaskType')?.value || 'describe_image').trim();
  const b64 = await fileToBase64(file);
  showLog('ارسال تصویر (' + exam_type.toUpperCase() + ' / ' + task_type + '): ' + (file.name || 'clipboard.png'));
  const res = await fetch('/api/chart-rebuild', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ image_base64: b64, filename: file.name || 'paste.png', brand, exam_type, task_type })
  });
  const d = await res.json();
  if (!d.ok) showLog('خطا در پردازش: ' + (d.error || 'unknown'));
  else showLog('آماده شد (' + (d.chart_type || task_type) + ')');
  pollChartJobs();
}

async function submitChartFilesMerged(files){
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  const exam_type = (document.getElementById('chartExamType')?.value || 'pte').trim();
  const task_type = (document.getElementById('chartTaskType')?.value || 'describe_image').trim();
  const arr = Array.from(files);
  const images_base64 = [];
  const filenames = [];
  for (const f of arr) {
    images_base64.push(await fileToBase64(f));
    filenames.push(f.name || 'part.png');
  }
  showLog('ارسال ' + arr.length + ' تصویر به‌عنوان یک سوال واحد (' + exam_type.toUpperCase() + ' / ' + task_type + ')...');
  const res = await fetch('/api/chart-rebuild', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ images_base64, filenames, filename: filenames[0] || 'merged.png', brand, exam_type, task_type })
  });
  const d = await res.json();
  if (!d.ok) showLog('خطا در پردازش ترکیبی: ' + (d.error || 'unknown'));
  else showLog('آماده شد (ترکیب ' + arr.length + ' تصویر -> ' + (d.chart_type || task_type) + ')');
  pollChartJobs();
}

async function handleChartFiles(fileList){
  if (!fileList || !fileList.length) return;
  const mergeSingle = !!document.getElementById('chartMergeSingle')?.checked;
  if (mergeSingle && fileList.length > 1) {
    await submitChartFilesMerged(fileList);
  } else {
    for (const f of Array.from(fileList)) {
      await submitChartFile(f);
    }
  }
  const inp = document.getElementById('chartFiles');
  if (inp) inp.value = '';
}

document.addEventListener('paste', async (ev) => {
  if (activeStudioTab !== 'charts') return;
  const items = ev.clipboardData?.items || [];
  for (const it of items) {
    if (it.type && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) {
        ev.preventDefault();
        await submitChartFile(f);
      }
    }
  }
});

async function rerenderChartJob(id, jsonPath, btn){
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  if (btn) { btn.disabled = true; btn.textContent = 'در حال بازرندر...'; }
  try {
    const res = await fetch('/api/chart-rerender', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ id, json_path: jsonPath, brand })
    });
    const d = await res.json();
    showLog(d.ok ? 'بازرندر آفلاین با برند «' + brand + '» انجام شد (بدون مصرف API).' : ('خطا: ' + (d.error || 'unknown')));
    pollChartJobs();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'بازرندر با برند'; }
  }
}

async function genOtherChartImg(id, jsonPath, btn){
  const brand = (document.getElementById('chartBrand')?.value || 'CLBTrack').trim();
  if (btn) { btn.disabled = true; btn.textContent = 'در حال تولید تصویر...'; }
  try {
    const res = await fetch('/api/chart-gen-other', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ id, json_path: jsonPath, brand })
    });
    const d = await res.json();
    showLog(d.ok ? 'تصویر تازه بدون واترمارک تولید شد!' : ('خطا: ' + (d.error || 'unknown')));
    pollChartJobs();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'تولید تصویر تازه از JSON'; }
  }
}

async function copyChartJson(id){
  const pre = document.getElementById('cjson_' + id);
  if (!pre) return;
  try {
    await navigator.clipboard.writeText(pre.textContent || '');
    showLog('JSON در کلیپ‌بورد کپی شد!');
  } catch (e) {
    showLog('خطا در کپی: ' + e);
  }
}

async function deleteChartJob(id){
  await fetch('/api/chart-delete', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ id })
  });
  pollChartJobs();
}

async function sendToQuarantine(id, btn){
  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'در حال ارسال...'; }
  try {
    const res = await fetch('/api/send-to-quarantine', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ id })
    });
    const d = await res.json();
    showLog(d.ok ? (d.message || 'ارسال شد به قرنطینه Core P') : ('خطا: ' + (d.error || 'unknown')));
    await pollChartJobs();
  } catch (e) {
    showLog('خطا در ارسال به قرنطینه: ' + e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = orig; }
  }
}

async function sendTaskToQuarantine(btn){
  const exam_type = (document.getElementById('chartExamType')?.value || 'pte').trim();
  const task_type = (document.getElementById('chartTaskType')?.value || 'describe_image').trim();
  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'در حال ارسال تسک...'; }
  try {
    const res = await fetch('/api/send-to-quarantine', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ all: true, exam_type, task_type })
    });
    const d = await res.json();
    if (d.ok) {
      showLog(`ارسال تسک (${exam_type.toUpperCase()} / ${task_type}): ${d.inserted||0} جدید | ${d.promoted||0} ارتقا | ${d.duplicates||0} تکراری | ${d.errors||0} خطا`);
    } else {
      showLog('خطا: ' + (d.error || 'unknown'));
    }
    await pollChartJobs();
  } catch (e) {
    showLog('خطا در ارسال تسک: ' + e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = orig; }
  }
}

async function sendAllToQuarantine(btn){
  const orig = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'در حال ارسال همه...'; }
  try {
    const res = await fetch('/api/send-to-quarantine', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ all: true })
    });
    const d = await res.json();
    if (d.ok) {
      showLog(`ارسال گروهی انجام شد: ${d.inserted||0} جدید | ${d.promoted||0} ارتقا به Core P | ${d.duplicates||0} تکراری | ${d.errors||0} خطا`);
    } else {
      showLog('خطا: ' + (d.error || 'unknown'));
    }
    await pollChartJobs();
  } catch (e) {
    showLog('خطا در ارسال گروهی: ' + e);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = orig; }
  }
}

function statusBadgeHtml(st){
  if (st === 'queued') return '<span class="st-badge st-queued">در صف</span>';
  if (st === 'processing') return '<span class="st-badge st-processing">در حال تبدیل...</span>';
  if (st === 'ready') return '<span class="st-badge st-ready">آماده</span>';
  if (st === 'other') return '<span class="st-badge st-other">فقط JSON (other)</span>';
  return '<span class="st-badge st-error">خطا</span>';
}

async function pollChartJobs(){
  try {
    const res = await fetch('/api/chart-jobs');
    const d = await res.json();
    chartWatcherOn = !!d.watcher_enabled;
    updateWatcherBtn();
    const jobs = Array.isArray(d.jobs) ? d.jobs : [];
    const el = document.getElementById('chartJobsList');
    if (!el) return;
    if (!jobs.length) {
      el.innerHTML = '<div class="card" style="text-align:center;color:#94a3b8;font-size:13px;">هنوز اسکرین‌شاتی در صف نیست. کلید پایش خودکار را روشن کنید یا با Ctrl+V تصویر را بچسبانید.</div>';
      return;
    }
    el.innerHTML = jobs.map(j => {
      const isDi = !j.task_type || j.task_type === 'describe_image';
      const canGenImage = !isDi && ['celpip_s3', 'celpip_s4', 'celpip_s8'].includes(j.task_type || '') && j.json_path;
      const origBox = j.original_url
        ? '<a href="' + esc(j.original_url) + '" target="_blank"><img src="' + esc(j.original_url) + '" /></a>'
        : '<div style="height:220px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;">—</div>';
      const rightTitle = isDi ? 'نمودار بازسازی‌شده (200 DPI)' : ('خروجی تمرین استاندارد (' + esc((j.exam_type || 'pte').toUpperCase()) + ' / ' + esc(j.task_type) + ')');
      let rightBox = '';
      if (!isDi) {
        const imgPreview = j.clean_url
          ? '<div style="margin-bottom:8px;"><a href="' + esc(j.clean_url) + '" target="_blank"><img src="' + esc(j.clean_url) + '" style="max-height:180px;" /></a></div>'
          : '';
        rightBox = imgPreview + (j.json_preview
          ? '<pre id="cjson_' + esc(j.id) + '" style="margin:0;text-align:left;direction:ltr;max-height:240px;overflow:auto;font-size:11px;color:#e2e8f0;background:#020617;padding:8px;border-radius:6px;white-space:pre-wrap;">' + esc(j.json_preview) + '</pre>'
          : '<div style="height:220px;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:12px;">' + (j.status === 'error' ? esc(j.error || 'خطا') : 'در حال ساخت تمرین استاندارد...') + '</div>');
      } else {
        rightBox = j.clean_url
          ? '<a href="' + esc(j.clean_url) + '" target="_blank"><img src="' + esc(j.clean_url) + '" /></a>'
          : '<div style="height:220px;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:12px;">' + (j.status === 'error' ? esc(j.error || 'خطا') : (j.status === 'other' ? 'نوع other — روی «تولید تصویر تازه از JSON» کلیک کنید' : 'در حال پردازش...')) + '</div>';
      }
      const jpEsc = esc(j.json_path || '').replace(/\\/g, '\\\\');
      const actionBtns = isDi
        ? ((j.status === 'other' || (j.chart_type === 'other' && !j.clean_url)) && j.json_path
            ? '<button type="button" class="auto" style="background:#7c3aed;" onclick="genOtherChartImg(\'' + esc(j.id) + '\', \'' + jpEsc + '\', this)">تولید تصویر تازه از JSON</button>'
            : '')
          + (j.json_path && j.chart_type && j.chart_type !== 'other'
            ? '<button type="button" class="sec" onclick="rerenderChartJob(\'' + esc(j.id) + '\', \'' + jpEsc + '\', this)">بازرندر با برند</button>'
            : '')
          + (j.clean_url
            ? '<a href="' + esc(j.clean_url) + '" download="' + esc((j.stem || j.id) + '_clean.png') + '" style="background:#059669;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;">دانلود PNG</a>'
            : '')
        : ((canGenImage
            ? '<button type="button" class="auto" style="background:#7c3aed;" onclick="genOtherChartImg(\'' + esc(j.id) + '\', \'' + jpEsc + '\', this)">' + (j.clean_url ? 'بازتولید تصویر' : 'تولید تصویر تمرین') + '</button>'
            : '')
          + (j.json_preview
            ? '<button type="button" class="sec" onclick="copyChartJson(\'' + esc(j.id) + '\')">کپی JSON</button>'
            : '')
          + (j.json_url
            ? '<a href="' + esc(j.json_url) + '" download="' + esc((j.stem || j.id) + '.json') + '" style="background:#059669;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;">دانلود JSON</a>'
            : ''));

      const examLabel = (j.exam_type || 'pte') === 'celpip' ? 'CELPIP' : 'PTE Core';
      const sendLabel = (j.exam_type || 'pte') === 'celpip' ? 'ارسال به قرنطینه CELPIP' : 'ارسال به قرنطینه Core P';
      const qBadge = j.quarantine_status
        ? '<span class="st-badge ' + (j.quarantine_status === 'duplicate' ? 'st-other' : 'st-ready') + '">' + esc(j.quarantine_label || (j.quarantine_status === 'promoted' ? 'ارتقا به Core P' : j.quarantine_status === 'duplicate' ? 'تکراری' : 'ارسال شد به قرنطینه')) + '</span>'
        : '';
      const sendBtn = (!j.quarantine_status && (j.status === 'ready' || j.status === 'other') && j.json_path)
        ? '<button type="button" class="pub" onclick="sendToQuarantine(\'' + esc(j.id) + '\', this)">' + sendLabel + '</button>'
        : '';

      return '<div class="card">'
        + '<div class="row" style="align-items:center;justify-content:space-between;gap:8px;">'
        + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">'
        + statusBadgeHtml(j.status)
        + qBadge
        + '<span class="b" style="background:#1e3a8a;color:#bfdbfe;">' + esc(examLabel) + '</span>'
        + '<span class="b">' + esc(j.task_type || 'describe_image') + '</span>'
        + '<strong style="font-size:13px;direction:ltr;">' + esc(j.stem || j.id) + '</strong>'
        + (j.chart_type ? '<span class="b y">' + esc(j.chart_type) + '</span>' : '')
        + '</div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;">'
        + sendBtn
        + actionBtns
        + '<button type="button" class="sec" style="background:#7f1d1d;border-color:#991b1b;" onclick="deleteChartJob(\'' + esc(j.id) + '\')">حذف</button>'
        + '</div></div>'
        + '<div class="chart-grid">'
        + '<div class="chart-box"><div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">اسکرین‌شات اصلی</div>' + origBox + '</div>'
        + '<div class="chart-box"><div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">' + rightTitle + '</div>' + rightBox + '</div>'
        + '</div>'
        + (j.error && j.status === 'error' ? '<div class="note">' + esc(j.error) + '</div>' : '')
        + '</div>';
    }).join('');
  } catch {}
}
</script>
</body></html>"""

# --- Thread-safe PTE Core Chart / Core-P Queue & Clipboard Watcher ---
CHART_LOCK = threading.Lock()
CHART_JOBS: list[dict] = []
CHART_SEEN_HASHES: set[str] = set()
LAST_CLIP_GRAB_TS = 0.0
CHART_QUEUE: "queue.Queue[str]" = queue.Queue()
CHART_WORKER_STARTED = False
WATCHER_STOP_EVENT = threading.Event()
WATCHER_ENABLED = False
WATCHER_BRAND = "CLBTrack"
WATCHER_EXAM = "pte"
WATCHER_TASK_TYPE = "describe_image"
WATCHER_THREAD = None

def _image_pixel_hash(raw_bytes: bytes) -> str:
    """Hash decoded RGB pixel bytes + dimensions so Snipping Tool PNG metadata changes never duplicate."""
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        h = hashlib.sha256()
        h.update(f"{img.width}x{img.height}:".encode("ascii"))
        h.update(img.tobytes())
        return h.hexdigest()
    except Exception:
        return hashlib.sha256(raw_bytes).hexdigest()

def _normalize_pte_fib_data(task_type: str, data: dict) -> dict:
    """Normalize PTE Core fib_rw / fib_r / fib_l extracted JSON so passage_text uses {{N}} and
    content.blanks + content.dropdown_gaps are always populated & deduplicated."""
    tt = str(task_type or "").strip().lower()
    if tt not in ("rw_fib", "fib_rw", "r_fib", "fib_r", "fib_l"):
        return data
    if not isinstance(data, dict):
        return data

    raw_passage = str(data.get("passage_text") or data.get("passage_with_blanks") or "").strip()
    if raw_passage:
        norm_passage = re.sub(r"\[\[BLANK:(\d+)\]\]", r"{{\1}}", raw_passage, flags=re.I)
        norm_passage = re.sub(r"\[(\d{1,2})\]", r"{{\1}}", norm_passage)
        data["passage_text"] = norm_passage

    def _resolve_ans(raw_ans, opts: list[str]) -> str:
        s = str(raw_ans or "").strip()
        if not s:
            return ""
        if opts:
            for o in opts:
                if o.lower() == s.lower():
                    return o
            if re.fullmatch(r"[1-9]", s):
                idx = int(s) - 1
                if 0 <= idx < len(opts):
                    return opts[idx]
            if re.fullmatch(r"[A-Ea-e]", s):
                idx = ord(s.upper()) - 65
                if 0 <= idx < len(opts):
                    return opts[idx]
        return s

    raw_list = (
        data.get("blanks")
        if isinstance(data.get("blanks"), list) and data.get("blanks")
        else data.get("dropdown_gaps")
        if isinstance(data.get("dropdown_gaps"), list) and data.get("dropdown_gaps")
        else data.get("mcq_items")
        if isinstance(data.get("mcq_items"), list) and data.get("mcq_items")
        else []
    )

    by_idx: dict[int, dict] = {}
    for i, item in enumerate(raw_list):
        if not isinstance(item, dict):
            continue
        raw_i = item.get("index") or item.get("blankNumber") or item.get("blank_index") or (i + 1)
        try:
            idx_num = int(raw_i)
        except Exception:
            idx_num = i + 1
        opts = [str(x).strip() for x in (item.get("options") or item.get("choices") or []) if str(x).strip()]
        ans = _resolve_ans(item.get("correct_answer") or item.get("answer"), opts)
        score = len(opts) * 10 + (20 if ans else 0)
        prev = by_idx.get(idx_num)
        prev_score = (len(prev["options"]) * 10 + (20 if prev["correct_answer"] else 0)) if prev else -1
        if prev is None or score > prev_score:
            by_idx[idx_num] = {"index": idx_num, "options": opts, "correct_answer": ans}

    if not by_idx and isinstance(data.get("correct_answers"), list):
        for i, a in enumerate(data["correct_answers"]):
            s = str(a or "").strip()
            if s:
                by_idx[i + 1] = {"index": i + 1, "options": [], "correct_answer": s}

    if by_idx:
        ordered = [by_idx[k] for k in sorted(by_idx.keys())]
        data["blanks"] = ordered
        data["dropdown_gaps"] = [
            {"index": b["index"], "options": b["options"], "answer": b["correct_answer"]}
            for b in ordered
        ]

    if tt in ("r_fib", "fib_r"):
        bank = [str(x).strip() for x in (data.get("word_bank") or data.get("options") or []) if str(x).strip()]
        if bank:
            data["word_bank"] = bank
            data["options"] = bank

    return data

def _extract_core_p_json(image_path: Path, task_type: str, api_key: str, exam_type: str = "pte", extra_image_paths: list[Path] | None = None) -> tuple[dict, str]:
    all_paths = [image_path] + [p for p in (extra_image_paths or []) if p and p.exists()]
    image_parts = []
    for p in all_paths:
        mime_type, _ = mimetypes.guess_type(str(p))
        if not mime_type or not mime_type.startswith("image/"):
            mime_type = "image/png"
        b64_item = base64.b64encode(p.read_bytes()).decode("ascii")
        image_parts.append({"inline_data": {"mime_type": mime_type, "data": b64_item}})
    multi_note = (
        f" You are given {len(image_parts)} sequential screenshots of ONE single exam question. "
        "Merge all visible text, blanks, options, and answers into ONE unified question JSON and deduplicate any repeated/truncated lines at screenshot boundaries."
        if len(image_parts) > 1
        else ""
    )
    ex_low = (exam_type or "pte").strip().lower()
    tt_low = (task_type or "").strip().lower()

    if ex_low == "celpip" or tt_low.startswith("celpip_"):
        if tt_low == "celpip_w1":
            schema_hint = (
                '{"task_type":"celpip_w1","title":"...","prompt_text":"Full official CELPIP Writing Task 1 scenario + instructions",'
                '"email_recipient":"...","email_tone":"formal|semi-formal|informal","email_bullets":["...","...","..."],"sample_answer":"..."}'
            )
        elif tt_low == "celpip_w2":
            schema_hint = (
                '{"task_type":"celpip_w2","title":"...","prompt_text":"Full official CELPIP Writing Task 2 survey scenario",'
                '"survey_options":["Option A: ...","Option B: ..."],"sample_answer":"..."}'
            )
        elif tt_low in ("celpip_s3", "celpip_s4", "celpip_s8"):
            schema_hint = (
                f'{{"task_type":"{tt_low}","title":"...","prompt_text":"Official CELPIP speaking prompt",'
                '"image_prompt":"Detailed description of the scene/object in simple 2D hand-drawn CELPIP illustration style (no text overlays)","sample_answer":"..."}}'
            )
        elif tt_low == "celpip_s5":
            schema_hint = (
                '{"task_type":"celpip_s5","title":"...","prompt_text":"Official CELPIP S5 scenario",'
                '"compare_options":[{"name":"Option A","price":"","specs":["...","...","..."],"image_prompt":"..."},{"name":"Option B","price":"","specs":["...","...","..."],"image_prompt":"..."}],'
                '"compare_counter_option":{"name":"Option C","price":"","specs":["...","...","..."],"image_prompt":"..."},"sample_answer":"..."}'
            )
        elif tt_low == "celpip_s6":
            schema_hint = (
                '{"task_type":"celpip_s6","title":"...","prompt_text":"Official CELPIP S6 scenario ending with Choose ONE:\\nEITHER\\n...\\nOR\\n...","sample_answer":"..."}'
            )
        elif tt_low in ("celpip_r1", "celpip_r2", "celpip_r4"):
            schema_hint = (
                f'{{"task_type":"{tt_low}","title":"...","passage_text":"Full formatted passage (with \\n\\n paragraphs)",'
                '"inline_cloze_text":"Reply/email/comment with [[BLANK:1]], [[BLANK:2]], ...","image_prompt":"Diagram/brochure description if R2 else empty",'
                '"mcq_items":[{"id":"q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}}'
            )
        elif tt_low == "celpip_r3":
            schema_hint = (
                '{"task_type":"celpip_r3","title":"...","passage_text":"Paragraphs A, B, C, D separated by \\n\\n ending with E. Information not given in any of the above paragraphs.",'
                '"mcq_items":[{"id":"r3-q1","prompt":"...","options":["A","B","C","D","E"],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}'
            )
        elif tt_low.startswith("celpip_l"):
            schema_hint = (
                f'{{"task_type":"{tt_low}","title":"...","speaker_profiles":[{{"label":"Speaker A","name":"...","role":"...","gender":"male|female"}}],'
                '"audio_script":"Full natural Canadian dialogue/talk transcript","mcq_items":[{"id":"q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}}'
            )
        else:
            schema_hint = (
                f'{{"task_type":"{tt_low}","title":"...","prompt_text":"Full official CELPIP prompt","sample_answer":"..."}}'
            )
        prompt = (
            f"You are an official CELPIP General exam question studio engine creating a standard {tt_low.upper()} practice exercise from this screenshot. "
            "The screenshot may show exam text, student recall notes, a chart/diagram, or a visual scene. "
            "Convert it faithfully into ONE complete, official-format CELPIP exercise matching the exact target task. Ignore website menus/watermarks.\n"
            f"Return ONLY valid JSON matching:\n{schema_hint}"
        )
    else:
        if tt_low in ("rw_fib", "fib_rw"):
            schema_hint = (
                '{"task_type":"rw_fib","title":"...","passage_text":"Full passage with numbered blanks {{1}}, {{2}}, ...",'
                '"blanks":[{"index":1,"options":["opt1","opt2","opt3","opt4"],"correct_answer":"exact option word"}],"notes":"..."}'
            )
        elif tt_low in ("r_fib", "fib_r"):
            schema_hint = (
                '{"task_type":"r_fib","title":"...","passage_text":"Full passage with numbered blanks {{1}}, {{2}}, ...",'
                '"word_bank":["word1","word2",...],"blanks":[{"index":1,"correct_answer":"ans1"}],"notes":"..."}'
            )
        elif tt_low == "fib_l":
            schema_hint = (
                '{"task_type":"fib_l","title":"...","passage_text":"Transcript with numbered blanks {{1}}, {{2}}, ...",'
                '"audio_script":"Full spoken transcript with all answers filled in","blanks":[{"index":1,"correct_answer":"ans1"}],"notes":"..."}'
            )
        elif tt_low == "reorder_paragraphs":
            schema_hint = (
                '{"task_type":"reorder_paragraphs","title":"...","paragraphs":[{"label":"A","text":"..."}],'
                '"correct_order":["B","A","D","C"],"notes":"..."}'
            )
        else:
            schema_hint = (
                f'{{"task_type":"{tt_low}","title":"...","prompt_text":"...","passage_text":"...",'
                '"audio_script":null,"options":[],"correct_answer":null,"sample_answer":null,"notes":"..."}}'
            )
        prompt = (
            f"You are extracting and formatting an official PTE Core ({tt_low}) exam question from this screenshot.{multi_note} "
            "Transcribe ALL visible English text, numbered blanks ({{1}}, {{2}}, ...), dropdown options, word bank items, paragraphs, prompts, and any visible answer key with 100% accuracy. "
            "For FIB tasks, ALWAYS emit matching deduplicated entries in \"blanks\" (deduplicate any partial/truncated OCR lines such as a cut-off '1. word1, word2,' appearing before the full '1.' line — keep ONLY the complete entry per blank index). "
            "CRITICAL: Set \"title\" to a short, specific 3-6 word topic title describing the passage/subject (e.g. 'Soft Drink Production', 'Antarctica Ice Sheet') — NEVER use generic task names like 'Read Aloud', 'Repeat Sentence', 'Describe Image', or 'Look at the text below'. "
            "Ignore website chrome/watermarks/menus.\n"
            f"Return ONLY valid JSON matching:\n{schema_hint}"
        )

    fallback_models = [
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash",
    ]
    for m in getattr(rebuild_chart, "GEMINI_VISION_MODELS", []):
        if m and m not in fallback_models:
            fallback_models.append(m)

    last_err = "No model succeeded"
    for model in fallback_models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(api_key)}"
        body = {
            "contents": [{"role": "user", "parts": [{"text": prompt + (multi_note if (ex_low == "celpip" or tt_low.startswith("celpip_")) else "")}] + image_parts}],
            "generationConfig": {
                "temperature": 0.1,
                "maxOutputTokens": 8192,
                "responseMimeType": "application/json",
            },
        }
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            cands = data.get("candidates") or []
            parts_out = (cands[0].get("content") or {}).get("parts") or [] if cands else []
            non_thought_texts = [
                str(p.get("text") or "")
                for p in parts_out
                if isinstance(p, dict) and not p.get("thought") and str(p.get("text") or "").strip()
            ]
            raw_text = "\n".join(non_thought_texts).strip()
            if not raw_text:
                last_err = f"{model}: empty response text"
                continue
            cleaned = rebuild_chart.strip_json_fences(raw_text).strip()
            try:
                parsed = json.loads(cleaned)
            except json.JSONDecodeError:
                start_i = cleaned.find("{")
                end_i = cleaned.rfind("}")
                if start_i >= 0 and end_i > start_i:
                    parsed = json.loads(cleaned[start_i : end_i + 1])
                else:
                    last_err = f"{model}: invalid JSON ({cleaned[:80]!r})"
                    continue
            if isinstance(parsed, dict):
                parsed.setdefault("task_type", task_type)
                parsed = _normalize_pte_fib_data(task_type, parsed)
                return parsed, model
            last_err = f"{model}: non-object JSON"
        except Exception as exc:
            last_err = f"{model}: {exc}"
            continue
    raise RuntimeError(f"Gemini Vision Core-P extraction failed: {last_err}")

def _find_chart_job(job_id: str):
    for j in CHART_JOBS:
        if j["id"] == job_id:
            return j
    return None

def _process_chart_job(job_id: str) -> dict:
    with CHART_LOCK:
        job = _find_chart_job(job_id)
        if not job:
            return {"ok": False, "error": "Job not found"}
        job["status"] = "processing"
        in_path = Path(job["_in_path"])
        extra_paths = [Path(p) for p in (job.get("_extra_in_paths") or []) if p]
        brand = job.get("brand") or "CLBTrack"
        exam_type = job.get("exam_type") or ("celpip" if str(job.get("task_type") or "").startswith("celpip_") else "pte")
        task_type = job.get("task_type") or "describe_image"
        stem = job["stem"]

    api_key = ENV.get("GEMINI_API_KEY") or ENV.get("GOOGLE_API_KEY") or ""
    if not api_key:
        with CHART_LOCK:
            job["status"] = "error"
            job["error"] = "GEMINI_API_KEY missing in .env.local"
        return {"ok": False, "id": job_id, "error": "GEMINI_API_KEY missing in .env.local"}

    if task_type != "describe_image" or exam_type == "celpip":
        CORE_P_OUT_DIR.mkdir(parents=True, exist_ok=True)
        out_json = CORE_P_OUT_DIR / f"{stem}.json"
        try:
            data, _model = _extract_core_p_json(in_path, task_type, api_key, exam_type=exam_type, extra_image_paths=extra_paths)
            pretty = json.dumps(data, indent=2, ensure_ascii=False)
            out_json.write_text(pretty, encoding="utf-8")
            json_url = f"/chart-files/core_p/{urllib.parse.quote(out_json.name)}?v={int(time.time())}"
            with CHART_LOCK:
                job["status"] = "ready"
                job["exam_type"] = exam_type
                job["chart_type"] = task_type
                job["json_path"] = str(out_json)
                job["json_url"] = json_url
                job["json_preview"] = pretty
                job["error"] = ""
            return {
                "ok": True,
                "id": job_id,
                "exam_type": exam_type,
                "task_type": task_type,
                "chart_type": task_type,
                "original_url": job["original_url"],
                "clean_url": "",
                "json_path": str(out_json),
                "json_url": json_url,
                "error": "",
            }
        except Exception as exc:
            with CHART_LOCK:
                job["status"] = "error"
                job["error"] = str(exc)
            return {"ok": False, "id": job_id, "error": str(exc)}

    CHART_OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_json = CHART_OUT_DIR / f"{stem}.json"
    out_png = CHART_OUT_DIR / f"{stem}_clean.png"
    try:
        data, _model = rebuild_chart.extract_chart_json(in_path, api_key)
        out_json.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        chart_type = str(data.get("chart_type") or "other").strip().lower()
        clean_url = ""
        if chart_type in rebuild_chart.RENDERABLE_TYPES:
            rebuild_chart.render_clean_chart(data, out_png, brand_name=brand)
            clean_url = f"/chart-files/output/{urllib.parse.quote(out_png.name)}?v={int(time.time())}"
            status = "ready"
        else:
            status = "other"
        with CHART_LOCK:
            job["status"] = status
            job["chart_type"] = chart_type
            job["json_path"] = str(out_json)
            job["clean_url"] = clean_url
            job["error"] = ""
        return {
            "ok": True,
            "id": job_id,
            "task_type": "describe_image",
            "chart_type": chart_type,
            "original_url": job["original_url"],
            "clean_url": clean_url,
            "json_path": str(out_json),
            "error": "",
        }
    except Exception as exc:
        with CHART_LOCK:
            job["status"] = "error"
            job["error"] = str(exc)
        return {"ok": False, "id": job_id, "error": str(exc)}

def _chart_worker_loop():
    while True:
        job_id = CHART_QUEUE.get()
        try:
            _process_chart_job(job_id)
        except Exception:
            pass
        finally:
            CHART_QUEUE.task_done()

def _ensure_chart_worker():
    global CHART_WORKER_STARTED
    with CHART_LOCK:
        if CHART_WORKER_STARTED:
            return
        t = threading.Thread(target=_chart_worker_loop, daemon=True)
        t.start()
        CHART_WORKER_STARTED = True

def _enqueue_chart_bytes(raw_bytes: bytes, prefix: str, brand: str, ext: str = ".png", sync: bool = False, task_type: str = "describe_image", exam_type: str = "pte", extra_images: list[tuple[bytes, str]] | None = None) -> dict:
    CHART_IN_DIR.mkdir(parents=True, exist_ok=True)
    digest = _image_pixel_hash(raw_bytes)
    short_h = digest[:8]
    ts = int(time.time())
    safe_prefix = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(prefix).stem)[:28] or "chart"
    stem = f"{safe_prefix}_{ts}_{short_h}"
    in_path = CHART_IN_DIR / f"{stem}{ext}"
    in_path.write_bytes(raw_bytes)
    extra_in_paths: list[str] = []
    for idx, (eb, eext) in enumerate(extra_images or [], start=2):
        ep = CHART_IN_DIR / f"{stem}_p{idx}{eext}"
        ep.write_bytes(eb)
        extra_in_paths.append(str(ep))
    job_id = f"cj_{ts}_{short_h}"
    resolved_exam = (exam_type or ("celpip" if str(task_type or "").startswith("celpip_") else "pte")).strip().lower()
    job = {
        "id": job_id,
        "stem": stem,
        "exam_type": resolved_exam,
        "task_type": task_type or "describe_image",
        "status": "queued",
        "chart_type": "",
        "brand": brand or "CLBTrack",
        "original_url": f"/chart-files/input/{urllib.parse.quote(in_path.name)}?v={ts}",
        "clean_url": "",
        "json_path": "",
        "json_url": "",
        "json_preview": "",
        "error": "",
        "_extra_in_paths": extra_in_paths,
        "created_at": ts,
        "_in_path": str(in_path),
    }
    with CHART_LOCK:
        CHART_SEEN_HASHES.add(digest)
        CHART_JOBS.insert(0, job)
        if len(CHART_JOBS) > 60:
            CHART_JOBS[:] = CHART_JOBS[:60]
    if sync:
        return _process_chart_job(job_id)
    _ensure_chart_worker()
    CHART_QUEUE.put(job_id)
    return {"ok": True, "id": job_id, "status": "queued"}

def _grab_clipboard_png_bytes():
    try:
        from PIL import ImageGrab, Image
        obj = ImageGrab.grabclipboard()
        if isinstance(obj, Image.Image):
            buf = io.BytesIO()
            obj.save(buf, format="PNG")
            return buf.getvalue()
    except Exception:
        pass
    try:
        ps_cmd = (
            "Add-Type -AssemblyName System.Windows.Forms; "
            "$img=[System.Windows.Forms.Clipboard]::GetImage(); "
            "if($img){$ms=New-Object System.IO.MemoryStream; "
            "$img.Save($ms,[System.Drawing.Imaging.ImageFormat]::Png); "
            "[Convert]::ToBase64String($ms.ToArray())}"
        )
        p = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_cmd],
            capture_output=True, text=True, timeout=4,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        b64 = (p.stdout or "").strip()
        if b64 and len(b64) > 64:
            return base64.b64decode(b64)
    except Exception:
        pass
    return None

def _chart_watcher_loop():
    global LAST_CLIP_GRAB_TS
    # Seed current clipboard pixel hash on start so existing old clipboard image isn't re-processed
    initial = _grab_clipboard_png_bytes()
    if initial:
        with CHART_LOCK:
            CHART_SEEN_HASHES.add(_image_pixel_hash(initial))
    while not WATCHER_STOP_EVENT.is_set():
        try:
            raw = _grab_clipboard_png_bytes()
            if raw and len(raw) > 200:
                h = _image_pixel_hash(raw)
                now = time.time()
                with CHART_LOCK:
                    already = h in CHART_SEEN_HASHES
                    in_cooldown = (now - LAST_CLIP_GRAB_TS) < 2.0
                    brand = WATCHER_BRAND
                    exam_type = WATCHER_EXAM
                    task_type = WATCHER_TASK_TYPE
                if not already and not in_cooldown:
                    with CHART_LOCK:
                        LAST_CLIP_GRAB_TS = now
                    _enqueue_chart_bytes(raw, "clip", brand, ext=".png", sync=False, task_type=task_type, exam_type=exam_type)
        except Exception:
            pass
        WATCHER_STOP_EVENT.wait(0.8)

def _set_chart_watcher(enabled: bool, brand: str | None = None, task_type: str | None = None, exam_type: str | None = None):
    global WATCHER_ENABLED, WATCHER_BRAND, WATCHER_EXAM, WATCHER_TASK_TYPE, WATCHER_THREAD
    with CHART_LOCK:
        if brand is not None and brand.strip():
            WATCHER_BRAND = brand.strip()
        if exam_type is not None and exam_type.strip():
            WATCHER_EXAM = exam_type.strip().lower()
        if task_type is not None and task_type.strip():
            WATCHER_TASK_TYPE = task_type.strip()
            if WATCHER_TASK_TYPE.startswith("celpip_"):
                WATCHER_EXAM = "celpip"
        if enabled:
            if not WATCHER_ENABLED or not (WATCHER_THREAD and WATCHER_THREAD.is_alive()):
                WATCHER_STOP_EVENT.clear()
                WATCHER_ENABLED = True
                WATCHER_THREAD = threading.Thread(target=_chart_watcher_loop, daemon=True)
                WATCHER_THREAD.start()
        else:
            WATCHER_ENABLED = False
            WATCHER_STOP_EVENT.set()
        return {"ok": True, "watcher_enabled": WATCHER_ENABLED, "brand": WATCHER_BRAND, "task_type": WATCHER_TASK_TYPE}

PTE_CORE_TASK_SPECS = {
    "describe_image": ("di", "speaking", "DI — Describe Image", 25, 40),
    "di": ("di", "speaking", "DI — Describe Image", 25, 40),
    "ra": ("ra", "speaking", "RA — Read Aloud", 35, 35),
    "rs": ("rs", "speaking", "RS — Repeat Sentence", 3, 15),
    "rts": ("rts", "speaking", "RTS — Respond to a Situation", 20, 40),
    "asq": ("asq", "speaking", "ASQ — Answer Short Question", 0, 10),
    "swt": ("swt", "writing", "SWT — Summarize Written Text", 0, 600),
    "write_email": ("we", "writing", "WE — Write Email", 0, 540),
    "we": ("we", "writing", "WE — Write Email", 0, 540),
    "rw_fib": ("fib_rw", "reading", "FIB-RW — Reading & Writing: Fill in the Blanks", 0, 180),
    "fib_rw": ("fib_rw", "reading", "FIB-RW — Reading & Writing: Fill in the Blanks", 0, 180),
    "mcm_r": ("mcm_r", "reading", "MCM-R — Multiple Choice, Multiple Answers", 0, 120),
    "mcq": ("mcm_r", "reading", "MCM-R — Multiple Choice, Multiple Answers", 0, 120),
    "reorder_paragraphs": ("ro", "reading", "RO — Re-order Paragraphs", 0, 120),
    "ro": ("ro", "reading", "RO — Re-order Paragraphs", 0, 120),
    "r_fib": ("fib_r", "reading", "FIB-R — Reading: Fill in the Blanks", 0, 120),
    "fib_r": ("fib_r", "reading", "FIB-R — Reading: Fill in the Blanks", 0, 120),
    "mcs_r": ("mcs_r", "reading", "MCS-R — Multiple Choice, Single Answer", 0, 90),
    "sst": ("sst", "listening", "SST — Summarize Spoken Text", 0, 480),
    "mcm_l": ("mcm_l", "listening", "MCM-L — Multiple Choice, Multiple Answers", 0, 90),
    "fib_l": ("fib_l", "listening", "FIB-L — Fill in the Blanks", 0, 90),
    "mcs_l": ("mcs_l", "listening", "MCS-L — Multiple Choice, Single Answer", 0, 90),
    "smw": ("smw", "listening", "SMW — Select Missing Word", 0, 60),
    "hiw": ("hiw", "listening", "HIW — Highlight Incorrect Words", 0, 90),
    "wfd": ("wfd", "listening", "WFD — Write from Dictation", 0, 60),
}

def _norm_corep_text(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", str(s or "").lower())).strip()

def _corep_tokens(s: str) -> set[str]:
    stop = {"the", "and", "for", "with", "from", "that", "this", "into", "your", "you", "are", "have", "will"}
    return {w for w in _norm_corep_text(s).split() if len(w) >= 3 and w not in stop}

def _corep_jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return (inter / union) if union else 0.0

GENERIC_TASK_TITLES = {
    "read aloud",
    "repeat sentence",
    "describe image",
    "respond to a situation",
    "respond situation",
    "answer short question",
    "summarize written text",
    "write email",
    "reading writing fill in the blanks",
    "reading and writing fill in the blanks",
    "reading fill in the blanks",
    "listening fill in the blanks",
    "fill in the blanks",
    "re order paragraphs",
    "reorder paragraphs",
    "multiple choice",
    "multiple choice single answer",
    "multiple choice multiple answers",
    "summarize spoken text",
    "select missing word",
    "highlight incorrect words",
    "write from dictation",
    "writing an email",
    "survey response",
    "giving advice",
    "personal experience",
    "describing a scene",
    "making predictions",
    "comparing and persuading",
    "difficult situation",
    "expressing opinions",
    "unusual situation",
    "correspondence",
    "apply a diagram",
    "reading for information",
    "reading for viewpoints",
    "problem solving",
    "daily life conversation",
    "listening for information",
    "news item",
    "discussion",
    "viewpoints",
    "ra", "rs", "di", "rts", "asq", "swt", "we", "ro", "sst", "smw", "hiw", "wfd",
    "fib r", "fib rw", "fib l", "mcm r", "mcs r", "mcm l", "mcs l",
}

GENERIC_TITLE_PREFIXES = (
    "look at the text below",
    "look at the image below",
    "look at the chart below",
    "look at the graph below",
    "read the text below",
    "read this text aloud",
    "you will hear",
    "listen to the",
    "in 40 seconds",
    "in 35 seconds",
    "in 25 seconds",
    "please speak into the microphone",
    "reproduce the text aloud",
    "represent the text aloud",
)

PASSAGE_BASED_TASKS = {
    "ra", "rs", "swt", "fib_rw", "fib_r", "ro", "sst", "fib_l", "hiw", "wfd",
    "mcm_r", "mcs_r", "mcm_l", "mcs_l", "smw",
}

_STATIC_INSTRUCTION_RE = re.compile(
    r"(?:look at the (?:text|image|chart|graph|table|diagram) below[^.\n]*\.?\s*"
    r"|in \d+ seconds,?\s*(?:you must|please)[^.\n]*\.?\s*"
    r"|you will (?:not hear a recording|have \d+ seconds to give your response)[^.\n]*\.?\s*"
    r"|(?:reproduce|represent|read) the text aloud[^.\n]*\.?\s*)",
    re.IGNORECASE,
)

def _strip_static_instructions(text: str) -> str:
    cleaned = _STATIC_INSTRUCTION_RE.sub(" ", str(text or ""))
    return re.sub(r"\s+", " ", cleaned).strip()

def _is_generic_title(title: str) -> bool:
    norm = _norm_corep_text(re.sub(r"^(?:ra|rs|di|rts|asq|swt|we|ro|sst|smw|hiw|wfd|celpip_[a-z]\d)\s*[—–\-:]+\s*", "", str(title or ""), flags=re.IGNORECASE))
    if not norm or len(norm) < 3:
        return True
    if norm in GENERIC_TASK_TITLES:
        return True
    for pref in GENERIC_TITLE_PREFIXES:
        if norm.startswith(pref):
            return True
    return False

def _derive_topic_title(data: dict, task_code: str, stem: str) -> str:
    raw = str(data.get("title") or "").strip()
    if raw and not _is_generic_title(raw):
        return (raw.title() if raw == raw.lower() else raw)[:140]
    body_src = _extract_dedup_body(task_code, data)
    if not body_src:
        body_src = _strip_static_instructions(str(data.get("prompt_text") or ""))
    if body_src:
        first_clause = re.split(r"[.;:\n?!]", body_src)[0].strip()
        words = first_clause.split()[:7]
        candidate = " ".join(words).strip(" ,.-:;")
        if candidate and not _is_generic_title(candidate):
            return (candidate[0].upper() + candidate[1:])[:140]
    return f"{task_code.upper()} ({stem})"[:140]

def _extract_dedup_body(task_code: str, c: dict) -> str:
    if not isinstance(c, dict):
        return ""
    tc = str(task_code or "").strip().lower()
    if tc in PASSAGE_BASED_TASKS:
        parts: list[str] = []
        for k in ("passage_text", "passage_with_blanks", "audio_script", "transcript"):
            v = str(c.get(k) or "").strip()
            if v:
                parts.append(v)
        if isinstance(c.get("paragraphs"), list) and c["paragraphs"]:
            para_txt = " ".join(
                str(p.get("text") if isinstance(p, dict) else p or "").strip()
                for p in c["paragraphs"]
            ).strip()
            if para_txt:
                parts.append(para_txt)
        if not parts:
            # Fallback for legacy rows that stored the unique reading text inside prompt_text
            stripped = _strip_static_instructions(str(c.get("prompt_text") or ""))
            if len(stripped) >= 25:
                parts.append(stripped)
        return " ".join(parts).strip()

    if tc == "di":
        parts = []
        for k in ("visual_description", "subtitle"):
            v = str(c.get(k) or "").strip()
            if v:
                parts.append(v)
        if isinstance(c.get("labels"), list) and c["labels"]:
            parts.append(" ".join(str(x) for x in c["labels"]))
        return " ".join(parts).strip()

    parts = [
        _strip_static_instructions(str(c.get("prompt_text") or "")),
        str(c.get("passage_text") or "").strip(),
        str(c.get("passage_with_blanks") or "").strip(),
        str(c.get("audio_script") or "").strip(),
        str(c.get("transcript") or "").strip(),
        str(c.get("visual_description") or "").strip(),
    ]
    return " ".join(p for p in parts if p).strip()

def _extract_corep_body(c: dict) -> str:
    return _extract_dedup_body("", c)

def _find_matching_existing_row(
    task_code: str,
    title: str,
    content: dict,
    img_sha256: str,
    existing_rows: list[dict],
) -> tuple[dict | None, str]:
    tc = str(task_code or "").strip().lower()
    cand_title_generic = _is_generic_title(title)
    cand_title_norm = "" if cand_title_generic else _norm_corep_text(title)
    cand_title_toks = set() if cand_title_generic else _corep_tokens(title)
    cand_body = _extract_dedup_body(tc, content)
    cand_body_norm = _norm_corep_text(cand_body)
    cand_body_toks = _corep_tokens(cand_body)

    for ex in existing_rows:
        ex_c = ex.get("content") if isinstance(ex.get("content"), dict) else {}
        if img_sha256 and ex_c.get("image_sha256") == img_sha256:
            return ex, "exact image_sha256"

        ex_body = _extract_dedup_body(tc, ex_c)
        ex_b_norm = _norm_corep_text(ex_body)
        ex_b_toks = _corep_tokens(ex_body)
        b_sim = _corep_jaccard(cand_body_toks, ex_b_toks) if (len(cand_body_toks) >= 4 and len(ex_b_toks) >= 4) else 0.0

        # 1. Strong body match (primary signal for passage-based & text tasks)
        if len(cand_body_norm) >= 35 and len(ex_b_norm) >= 35:
            if cand_body_norm == ex_b_norm:
                return ex, "exact body"
            if len(cand_body_toks) >= 6 and b_sim >= 0.70:
                return ex, f"body Jaccard {int(b_sim * 100)}%"

        # 2. Non-generic title match (NEVER match on generic titles like "Read Aloud";
        #    and if both rows have substantial bodies, ensure bodies don't contradict)
        ex_title = str(ex.get("title") or "").strip()
        if not cand_title_generic and not _is_generic_title(ex_title):
            bodies_both_present = len(cand_body_norm) >= 40 and len(ex_b_norm) >= 40
            if bodies_both_present and b_sim < 0.35:
                continue
            ex_t_norm = _norm_corep_text(ex_title)
            if cand_title_norm and ex_t_norm and cand_title_norm == ex_t_norm:
                return ex, "exact title"
            t_sim = _corep_jaccard(cand_title_toks, _corep_tokens(ex_title))
            if len(cand_title_toks) >= 2 and t_sim >= 0.75:
                return ex, f"title Jaccard {int(t_sim * 100)}%"

    return None, ""

def _score_pte_completeness(title: str, c: dict) -> int:
    if not isinstance(c, dict):
        c = {}
    score = 0
    if len(str(title or "").strip()) >= 5:
        score += 10
    for k in ("prompt_text", "passage_text", "passage_with_blanks", "audio_script", "transcript", "sample_answer", "visual_description"):
        val = str(c.get(k) or "").strip()
        if val:
            score += min(len(val), 800) // 12
    if str(c.get("image_url") or "").strip():
        score += 25
    if str(c.get("audio_url") or "").strip():
        score += 25
    if c.get("correct_answer") not in (None, "", []):
        score += 20
    if isinstance(c.get("correct_answers"), list) and c["correct_answers"]:
        score += 20
    for ak in ("mcq_items", "blanks", "word_bank", "options", "paragraphs", "correct_order", "key_points", "image_key_elements"):
        if isinstance(c.get(ak), list) and len(c[ak]) > 0:
            score += 15
    return score

CELPIP_TASK_SPECS = {
    "celpip_w1": ("celpip_w1", "writing", "CELPIP Writing Task 1 — Email", 0, 1620),
    "celpip_w2": ("celpip_w2", "writing", "CELPIP Writing Task 2 — Survey", 0, 1560),
    "celpip_s1": ("celpip_s1", "speaking", "CELPIP Speaking Task 1 — Giving Advice", 30, 90),
    "celpip_s2": ("celpip_s2", "speaking", "CELPIP Speaking Task 2 — Personal Experience", 30, 60),
    "celpip_s3": ("celpip_s3", "speaking", "CELPIP Speaking Task 3 — Describing a Scene", 30, 60),
    "celpip_s4": ("celpip_s4", "speaking", "CELPIP Speaking Task 4 — Making Predictions", 30, 60),
    "celpip_s5": ("celpip_s5", "speaking", "CELPIP Speaking Task 5 — Comparing & Persuading", 60, 60),
    "celpip_s6": ("celpip_s6", "speaking", "CELPIP Speaking Task 6 — Difficult Situation", 60, 60),
    "celpip_s7": ("celpip_s7", "speaking", "CELPIP Speaking Task 7 — Expressing Opinions", 30, 90),
    "celpip_s8": ("celpip_s8", "speaking", "CELPIP Speaking Task 8 — Unusual Situation", 30, 60),
    "celpip_r1": ("celpip_r1", "reading", "CELPIP Reading Part 1 — Correspondence", 0, 660),
    "celpip_r2": ("celpip_r2", "reading", "CELPIP Reading Part 2 — Apply a Diagram", 0, 540),
    "celpip_r3": ("celpip_r3", "reading", "CELPIP Reading Part 3 — Information", 0, 600),
    "celpip_r4": ("celpip_r4", "reading", "CELPIP Reading Part 4 — Viewpoints", 0, 780),
    "celpip_l1": ("celpip_l1", "listening", "CELPIP Listening Part 1 — Problem Solving", 0, 480),
    "celpip_l2": ("celpip_l2", "listening", "CELPIP Listening Part 2 — Daily Life Conversation", 0, 300),
    "celpip_l3": ("celpip_l3", "listening", "CELPIP Listening Part 3 — Information", 0, 360),
    "celpip_l4": ("celpip_l4", "listening", "CELPIP Listening Part 4 — News Item", 0, 300),
    "celpip_l5": ("celpip_l5", "listening", "CELPIP Listening Part 5 — Discussion", 0, 480),
    "celpip_l6": ("celpip_l6", "listening", "CELPIP Listening Part 6 — Viewpoints", 0, 480),
}

def _send_job_to_quarantine(job_id: str) -> dict:
    with CHART_LOCK:
        job = _find_chart_job(job_id)
        if not job:
            return {"ok": False, "error": "Job not found"}
        job_copy = dict(job)

    json_path_str = str(job_copy.get("json_path") or "").strip()
    if not json_path_str or not Path(json_path_str).exists():
        return {"ok": False, "error": "Extracted JSON file not found for this card"}

    data = json.loads(Path(json_path_str).read_text(encoding="utf-8"))
    raw_tt = str(job_copy.get("task_type") or "describe_image").strip().lower()
    exam_type = str(job_copy.get("exam_type") or ("celpip" if raw_tt.startswith("celpip_") else "pte")).strip().lower()
    if exam_type == "celpip" or raw_tt.startswith("celpip_"):
        exam_type = "celpip"
        task_code, skill, task_title, prep_s, dur_s = CELPIP_TASK_SPECS.get(
            raw_tt, (raw_tt or "celpip_w1", "writing", f"CELPIP {raw_tt.upper()}", 0, 600)
        )
    else:
        exam_type = "pte"
        task_code, skill, task_title, prep_s, dur_s = PTE_CORE_TASK_SPECS.get(
            raw_tt, ("di", "speaking", "DI — Describe Image", 25, 40)
        )

    stem = str(job_copy.get("stem") or job_id)
    title = _derive_topic_title(data, task_code, stem)

    content: dict = dict(data) if isinstance(data, dict) else {}
    content["source_type"] = "recall"
    if exam_type == "pte" and task_code in ("fib_rw", "fib_r", "fib_l"):
        content = _normalize_pte_fib_data(task_code, content)

    # Upload clean/generated image if present (DI or CELPIP S3/S4/S8)
    img_sha256 = ""
    clean_png = CHART_OUT_DIR / f"{stem}_clean.png"
    in_path_str = str(job_copy.get("_in_path") or "")
    upload_candidate = clean_png if clean_png.exists() else (Path(in_path_str) if (exam_type == "pte" and task_code == "di" and in_path_str and Path(in_path_str).exists()) else None)
    if upload_candidate and upload_candidate.is_file():
        img_bytes = upload_candidate.read_bytes()
        img_sha256 = hashlib.sha256(img_bytes).hexdigest()
        ext = upload_candidate.suffix.lower() or ".png"
        ct = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/webp" if ext == ".webp" else "image/png"
        if exam_type == "celpip":
            sp = f"images/studio_{task_code}_{img_sha256[:12]}{ext}"
        else:
            sp = f"pte-core/core-p-di/corep_di_{img_sha256[:12]}{ext}"
        SB.storage.from_(BUCKET).upload(sp, img_bytes, {"content-type": ct, "upsert": "true"})
        raw_url = SB.storage.from_(BUCKET).get_public_url(sp)
        content["image_url"] = f"{raw_url}{'&' if '?' in raw_url else '?'}v={int(time.time())}"
        content["image_sha256"] = img_sha256

    if exam_type == "pte" and task_code == "di" and not content.get("prompt_text"):
        content["prompt_text"] = (
            f"Look at the image below ({title}). In 25 seconds, please speak into the microphone "
            "and describe in detail what the image is showing. You will have 40 seconds to give your response."
        )

    # Duplicate check against existing rows for this exam_type + task_code
    existing_rows = (
        SB.table("exam_questions")
        .select("id, title, is_prediction, status, content")
        .eq("exam_type", exam_type)
        .eq("task_code", task_code)
        .limit(1000)
        .execute()
        .data
        or []
    )

    cand_body = _extract_dedup_body(task_code, content)
    matched, match_reason = _find_matching_existing_row(
        task_code, title, content, img_sha256, existing_rows
    )

    if matched:
        if exam_type == "celpip":
            is_pub = str(matched.get("status") or "").lower() == "published"
            dup_label = "تکراری (منتشر شده در سایت)" if is_pub else "تکراری در قرنطینه"
            with CHART_LOCK:
                j = _find_chart_job(job_id)
                if j:
                    j["quarantine_status"] = "duplicate"
                    j["quarantine_id"] = matched["id"]
                    j["quarantine_label"] = dup_label
                if is_pub:
                    # Already published on site -> mark duplicate, exclude from send, and remove from queue
                    CHART_JOBS[:] = [x for x in CHART_JOBS if x["id"] != job_id]
            return {
                "ok": True,
                "action": "duplicate",
                "removed": is_pub,
                "id": matched["id"],
                "title": matched.get("title") or title,
                "message": (
                    f"تکراری (منتشر شده در سایت — از لیست ارسال خارج و پاک شد): {matched.get('title') or title}"
                    if is_pub
                    else f"تکراری در قرنطینه ({match_reason}): {matched.get('title') or title}"
                ),
            }

        # PTE Core duplicate comparison: compare completeness of existing vs new capture
        ex_c = dict(matched.get("content") or {}) if isinstance(matched.get("content"), dict) else {}
        old_title = str(matched.get("title") or "").strip()
        old_score = _score_pte_completeness(old_title, ex_c)
        new_score = _score_pte_completeness(title, content)

        if new_score > old_score + 15:
            # New capture is more complete -> replace existing row and publish as Core P
            replaced = dict(ex_c)
            for k, v in content.items():
                if v not in (None, "", []):
                    replaced[k] = v
            if not replaced.get("audio_url") and ex_c.get("audio_url"):
                replaced["audio_url"] = ex_c["audio_url"]
            if not replaced.get("image_url") and ex_c.get("image_url"):
                replaced["image_url"] = ex_c["image_url"]
            chosen_title = title if len(title) >= len(old_title) else old_title
            SB.table("exam_questions").update({
                "is_prediction": True,
                "status": "published",
                "title": chosen_title,
                "content": replaced,
                "audit_notes": f"Replaced with more complete capture & published as Core P via Media Studio ({match_reason}, score {new_score}>{old_score}).",
            }).eq("id", matched["id"]).execute()
            lbl = "جایگزین و منتشر شد (Core P)"
            msg = f"سوال جدید کامل‌تر بود — جایگزین و با تگ Core P منتشر شد: {chosen_title} ({matched['id']})"
        else:
            # Existing/published question is equal or better -> keep it and publish/tag as Core P
            kept = dict(ex_c)
            if not kept.get("image_url") and content.get("image_url"):
                kept["image_url"] = content["image_url"]
                if content.get("image_sha256"):
                    kept["image_sha256"] = content["image_sha256"]
            chosen_title = old_title or title
            SB.table("exam_questions").update({
                "is_prediction": True,
                "status": "published",
                "title": chosen_title,
                "content": kept,
                "audit_notes": f"Existing question kept & published with Core P tag via Media Studio ({match_reason}, score {old_score}>={new_score}).",
            }).eq("id", matched["id"]).execute()
            lbl = "منتشر با تگ Core P (نسخه موجود)"
            msg = f"نسخه موجود کامل‌تر/مشابه بود — با تگ Core P در سایت قرار گرفت: {chosen_title} ({matched['id']})"

        with CHART_LOCK:
            CHART_JOBS[:] = [x for x in CHART_JOBS if x["id"] != job_id]
        return {
            "ok": True,
            "action": "promoted",
            "removed": True,
            "id": matched["id"],
            "title": chosen_title,
            "message": msg,
        }

    # Insert new quarantined row
    seed_hash = img_sha256[:12] if img_sha256 else hashlib.sha256(f"{exam_type}|{task_code}|{title}|{cand_body[:200]}".encode("utf-8")).hexdigest()[:12]
    rows_to_insert = []
    if exam_type == "celpip" and task_code == "celpip_s3":
        pair_id = seed_hash
        content["shared_pair_id"] = pair_id
        new_id = f"pair_s3_{pair_id}"
        rows_to_insert.append({
            "id": new_id,
            "exam_type": "celpip",
            "skill": "speaking",
            "task_code": "celpip_s3",
            "task_title": task_title,
            "title": title,
            "difficulty": "Medium",
            "is_prediction": True,
            "status": "quarantined",
            "prep_seconds": 30,
            "duration_seconds": 60,
            "audit_notes": "Sent from Media Studio watcher to CELPIP quarantine (paired S3+S4).",
            "content": content,
        })
        s4_content = dict(content)
        s4_content["prompt_text"] = "In this picture, what do you think will most probably happen next?"
        rows_to_insert.append({
            "id": f"pair_s4_{pair_id}",
            "exam_type": "celpip",
            "skill": "speaking",
            "task_code": "celpip_s4",
            "task_title": "CELPIP Speaking Task 4 — Making Predictions",
            "title": title,
            "difficulty": "Medium",
            "is_prediction": True,
            "status": "quarantined",
            "prep_seconds": 30,
            "duration_seconds": 60,
            "audit_notes": "Auto-paired S4 from Media Studio watcher.",
            "content": s4_content,
        })
    else:
        prefix = "celpip_cap" if exam_type == "celpip" else "pte_cap"
        new_id = f"{prefix}_{task_code}_{seed_hash}"
        rows_to_insert.append({
            "id": new_id,
            "exam_type": exam_type,
            "skill": skill,
            "task_code": task_code,
            "task_title": task_title,
            "title": title,
            "difficulty": "Medium",
            "is_prediction": False if exam_type == "pte" else True,
            "status": "quarantined",
            "prep_seconds": prep_s,
            "duration_seconds": dur_s,
            "audit_notes": f"Sent from Media Studio watcher to {exam_type.upper()} quarantine.",
            "content": content,
        })

    SB.table("exam_questions").upsert(rows_to_insert, on_conflict="id").execute()
    sent_label = "ارسال شد به قرنطینه CELPIP" if exam_type == "celpip" else "ارسال شد به قرنطینه Core P"
    with CHART_LOCK:
        CHART_JOBS[:] = [x for x in CHART_JOBS if x["id"] != job_id]
    return {
        "ok": True,
        "action": "inserted",
        "removed": True,
        "id": new_id,
        "title": title,
        "message": f"{sent_label}: {title} ({new_id})",
    }

PTE_AUDIO_TASKS = {"rs", "wfd", "asq", "rts", "sst", "fib_l", "mcm_l", "mcs_l", "smw", "hiw"}

PTE_ACCENT_VOICES = [
    ("en-CA-LiamNeural", "en-CA"),
    ("en-GB-SoniaNeural", "en-GB"),
    ("en-AU-WilliamNeural", "en-AU"),
    ("en-US-AriaNeural", "en-US"),
    ("en-CA-ClaraNeural", "en-CA"),
    ("en-GB-RyanNeural", "en-GB"),
    ("en-AU-NatashaNeural", "en-AU"),
    ("en-US-GuyNeural", "en-US"),
]

def _clean_pte_audio_script(raw_text: str, task_code: str) -> str:
    s = str(raw_text or "").strip()
    s = re.sub(r"\s*(?:\[BEEP\]|###|- - -|___+)\s*$", "", s, flags=re.I)
    s = re.sub(r"\[[^\]]{1,40}\]", " ", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    if task_code in ("rs", "wfd", "asq", "rts"):
        s = _strip_static_instructions(s)
    return s

def generate_pte_audio(row: dict) -> dict:
    """Synthesize clean edge-tts MP3 for PTE Core audio tasks with en-CA/en-GB/en-AU/en-US rotation
    and 1kHz end-beep for smw, uploading under pte-core/audio/<task_code>/<id>.mp3."""
    import asyncio, tempfile
    try:
        import edge_tts
    except ImportError as exc:
        raise RuntimeError("edge-tts is not installed (pip install edge-tts)") from exc

    qid = str(row.get("id") or "").strip()
    tc = str(row.get("task_code") or "").strip().lower()
    if tc not in PTE_AUDIO_TASKS:
        raise RuntimeError(f"Unsupported PTE audio task_code: {tc}")

    c = dict(row.get("content") or {})
    spoken = ""
    for cand in (
        c.get("audio_script"),
        c.get("transcript"),
        c.get("passage_text"),
        c.get("prompt_text"),
    ):
        cleaned = _clean_pte_audio_script(str(cand or ""), tc)
        if len(cleaned) >= 3:
            spoken = cleaned
            break
    if len(spoken) < 3:
        raise RuntimeError(f"No clean audio_script/transcript/passage_text found on {qid}")

    digest = hashlib.sha256(f"pte-audio:{qid}".encode("utf-8")).digest()
    h0 = int.from_bytes(digest[:8], "big")
    h1 = int.from_bytes(digest[8:16], "big")
    voice, accent = PTE_ACCENT_VOICES[h0 % len(PTE_ACCENT_VOICES)]
    rate_val = -3 + (h1 % 7)  # -3% .. +3%
    rate_str = f"{rate_val:+d}%"

    with tempfile.TemporaryDirectory() as td:
        td_p = Path(td)
        speech_mp3 = td_p / "speech.mp3"
        final_mp3 = td_p / "final.mp3"

        async def _synth():
            comm = edge_tts.Communicate(spoken, voice=voice, rate=rate_str)
            await comm.save(str(speech_mp3))

        asyncio.run(_synth())

        if tc == "smw":
            # Append a clean 0.35s 1kHz end-beep using ffmpeg
            beep_mp3 = td_p / "beep.mp3"
            concat_txt = td_p / "concat.txt"
            p_beep = subprocess.run(
                [
                    "ffmpeg", "-y", "-f", "lavfi",
                    "-i", "sine=frequency=1000:duration=0.35",
                    "-c:a", "libmp3lame", "-b:a", "128k",
                    str(beep_mp3),
                ],
                capture_output=True, text=True, timeout=20,
            )
            if p_beep.returncode == 0 and beep_mp3.exists():
                concat_txt.write_text(
                    f"file '{speech_mp3.as_posix()}'\nfile '{beep_mp3.as_posix()}'\n",
                    encoding="utf-8",
                )
                p_cat = subprocess.run(
                    [
                        "ffmpeg", "-y", "-f", "concat", "-safe", "0",
                        "-i", str(concat_txt),
                        "-c:a", "libmp3lame", "-b:a", "128k",
                        str(final_mp3),
                    ],
                    capture_output=True, text=True, timeout=25,
                )
                mp3_bytes = final_mp3.read_bytes() if (p_cat.returncode == 0 and final_mp3.exists()) else speech_mp3.read_bytes()
            else:
                mp3_bytes = speech_mp3.read_bytes()
        else:
            mp3_bytes = speech_mp3.read_bytes()

    storage_path = f"pte-core/audio/{tc}/{qid}.mp3"
    SB.storage.from_(BUCKET).upload(storage_path, mp3_bytes, {"content-type": "audio/mpeg", "upsert": "true"})
    raw_url = SB.storage.from_(BUCKET).get_public_url(storage_path)
    public_url = f"{raw_url}{'&' if '?' in raw_url else '?'}v={int(time.time())}"

    # Update ONLY content.audio_url (+ voice metadata) without overwriting any other fields
    c["audio_url"] = public_url
    c["audio_voice"] = voice
    c["audio_accent"] = accent
    SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
    return {
        "ok": True,
        "url": public_url,
        "voice": voice,
        "accent": accent,
        "output": f"Generated PTE Core ({tc}) audio [{accent} / {voice}]: {public_url}",
    }

def _call_repair_llm(prompt: str):
    gkey = ENV.get("GEMINI_API_KEY")
    if gkey:
        for model in ("gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"):
            try:
                u = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={urllib.parse.quote(gkey)}"
                payload = json.dumps({
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.25, "maxOutputTokens": 4096},
                }).encode("utf-8")
                req = urllib.request.Request(u, data=payload, headers={"Content-Type": "application/json"})
                resp = json.loads(urllib.request.urlopen(req, timeout=45).read().decode("utf-8"))
                txt = (((resp.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [{}])[0].get("text") or ""
                txt = re.sub(r"^```json\s*|\s*```$", "", txt.strip(), flags=re.I)
                obj = json.loads(txt)
                if isinstance(obj, dict):
                    return obj
            except Exception:
                continue
    orkey = ENV.get("OPENROUTER_API_KEY")
    if orkey:
        try:
            payload = json.dumps({
                "model": "google/gemini-2.5-flash",
                "response_format": {"type": "json_object"},
                "temperature": 0.25,
                "messages": [
                    {"role": "system", "content": "You are a strict CELPIP exam QA repair assistant. Return ONLY valid JSON."},
                    {"role": "user", "content": prompt},
                ],
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://openrouter.ai/api/v1/chat/completions",
                data=payload,
                headers={"Authorization": f"Bearer {orkey}", "Content-Type": "application/json"},
            )
            resp = json.loads(urllib.request.urlopen(req, timeout=45).read().decode("utf-8"))
            txt = (((resp.get("choices") or [{}])[0].get("message") or {}).get("content")) or ""
            txt = re.sub(r"^```json\s*|\s*```$", "", txt.strip(), flags=re.I)
            obj = json.loads(txt)
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
    return None

def _gen_l1_segment_mcqs(seg_idx: int, seg_script: str, q_start: int, q_count: int):
    prompt = (
        f"You are writing CELPIP Listening Part 1 Section {seg_idx + 1} questions.\n"
        f"Generate EXACTLY {q_count} multiple-choice questions (Q{q_start}-Q{q_start + q_count - 1}) grounded STRICTLY and EXCLUSIVELY in the Section {seg_idx + 1} script below.\n"
        f"Do NOT reference anything outside this excerpt.\n\n"
        f"SECTION {seg_idx + 1} SCRIPT ONLY:\n{seg_script}\n\n"
        f'Return ONLY valid JSON: {{"mcq_items":[{{"prompt":"Full question stem","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}}]}} (correct_answer MUST be 1-based "1"|"2"|"3"|"4", NEVER "0").'
    )
    out = _call_repair_llm(prompt)
    if not isinstance(out, dict) or not isinstance(out.get("mcq_items"), list) or len(out["mcq_items"]) != q_count:
        return None
    lmap = {"A": "1", "B": "2", "C": "3", "D": "4", "0": "1"}
    res = []
    for i, it in enumerate(out["mcq_items"]):
        qnum = q_start + i
        opts = [str(x).strip() for x in (it.get("options") or []) if str(x).strip()]
        ans = str(it.get("correct_answer") or "1").strip()
        ans = lmap.get(ans.upper(), ans)
        if ans not in ("1", "2", "3", "4"):
            ans = "1"
        pr = str(it.get("prompt") or "").strip()
        res.append({
            "id": f"l1-q{qnum}",
            "prompt": pr,
            "question_transcript": pr,
            "options": opts,
            "segment_index": seg_idx,
            "correct_answer": ans,
            "explanation_fa": str(it.get("explanation_fa") or "").strip(),
        })
    return res

def auto_repair_row(qid: str, force_mcq: bool = False):
    row = get_row(qid)
    tc = str(row.get("task_code") or "").lower().strip()
    title = str(row.get("title") or "").strip()
    c = json.loads(json.dumps(row.get("content") or {}))
    repaired = []

    expected_mcq = {
        "celpip_l1": 8, "celpip_l2": 5, "celpip_l3": 6, "celpip_l4": 5, "celpip_l5": 8, "celpip_l6": 6,
        "celpip_r1": 11, "celpip_r2": 8, "celpip_r3": 9, "celpip_r4": 10,
    }.get(tc, 0)
    cloze_range = {"celpip_r1": (7, 11), "celpip_r2": (1, 5), "celpip_r4": (6, 10)}.get(tc)

    # Deterministic cloze intro strip
    if cloze_range and isinstance(c.get("inline_cloze_text"), str) and c["inline_cloze_text"].strip():
        orig_cl = c["inline_cloze_text"]
        cl = re.sub(r"^\s*(?:Here is a response to the message\.?|Complete the response by filling in the blanks\.?|Here is a comment from a visitor to the website\.?|Complete the comment by choosing the best option for each blank\.?|Read the following email message about the diagram on the left\.?|Complete the email by filling in the blanks\.?|Select the best choice for each blank[^.\n]*\.?)\s*", "", orig_cl, flags=re.I).lstrip()
        if cl != orig_cl:
            c["inline_cloze_text"] = cl
            repaired.append("inline_cloze_text (stripped intro)")

    needs_title = (not title) or len(title) < 6 or bool(re.search(r"\(Section\)|:\s*\(|crawler_|TBD|TODO|placeholder|:\s*$", title, re.I))
    items = c.get("mcq_items") if isinstance(c.get("mcq_items"), list) else []
    needs_mcq = expected_mcq > 0 and (
        force_mcq
        or len(items) != expected_mcq
        or any(
            (not isinstance(it, dict))
            or len(it.get("options") or []) < (5 if tc == "celpip_r3" else 4)
            or (it.get("correct_answer") is None and it.get("correct_index") is None)
            for it in items
        )
    )
    needs_cloze = bool(cloze_range) and any(f"[[BLANK:{n}]]" not in str(c.get("inline_cloze_text") or "") for n in range(cloze_range[0], cloze_range[1] + 1))
    needs_w1 = tc == "celpip_w1" and (not str(c.get("email_recipient") or "").strip() or str(c.get("email_tone") or "").lower() not in ("formal", "semi-formal", "informal") or not (3 <= len(c.get("email_bullets") or []) <= 4))
    needs_w2 = tc == "celpip_w2" and len(c.get("survey_options") or []) != 2
    needs_s6 = tc == "celpip_s6" and not (re.search(r"choose\s+one", str(c.get("prompt_text") or ""), re.I) and re.search(r"\beither\b", str(c.get("prompt_text") or ""), re.I) and re.search(r"\bor\b", str(c.get("prompt_text") or ""), re.I))
    needs_s5 = tc == "celpip_s5" and (len(c.get("compare_options") or []) != 2 or not isinstance(c.get("compare_counter_option"), dict))

    instructions, schema_hints = [], []
    if needs_title:
        instructions.append("Generate a clean concise 3-6 word CELPIP title grounded in the source text.")
        schema_hints.append('"title": "Clean concise title"')
    handled_l1_seg = False
    if tc == "celpip_l1" and needs_mcq:
        segs = c.get("audio_segments") if isinstance(c.get("audio_segments"), list) else []
        seg_scripts = [str(s.get("script") or s.get("transcript") or "").strip() for s in segs if isinstance(s, dict)]
        if len(seg_scripts) == 3 and all(len(x) >= 40 for x in seg_scripts):
            g0 = _gen_l1_segment_mcqs(0, seg_scripts[0], 1, 2)
            g1 = _gen_l1_segment_mcqs(1, seg_scripts[1], 3, 3)
            g2 = _gen_l1_segment_mcqs(2, seg_scripts[2], 6, 3)
            if g0 and g1 and g2:
                c["mcq_items"] = g0 + g1 + g2
                repaired.append("mcq_items (8, segment-isolated 2+3+3)")
                handled_l1_seg = True

    if needs_mcq and not handled_l1_seg:
        opt_rule = 'options=["A","B","C","D","E"], correct_answer="1".."5"' if tc == "celpip_r3" else 'options=[4 distinct strings], correct_answer="1"|"2"|"3"|"4"'
        instructions.append(f"Generate EXACTLY {expected_mcq} mcq_items strictly grounded in the transcript/passage ({opt_rule}, plus concise Persian explanation_fa, zero placeholders).")
        schema_hints.append(f'"mcq_items": [{{"id":"{tc.replace("celpip_", "")}-q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"..."}}]')
    if needs_cloze and cloze_range:
        toks = ", ".join(f"[[BLANK:{n}]]" for n in range(cloze_range[0], cloze_range[1] + 1))
        instructions.append(f"Repair inline_cloze_text containing all 5 exact tokens {toks} with zero leading instruction lines.")
        schema_hints.append(f'"inline_cloze_text": "... {toks} ..."')
    if needs_w1:
        instructions.append("Extract email_recipient, email_tone (formal|semi-formal|informal), and 3-4 email_bullets strictly from the prompt.")
        schema_hints.append('"email_recipient":"...","email_tone":"formal","email_bullets":["...","...","..."]')
    if needs_w2:
        instructions.append("Extract exactly 2 distinct survey_options strings strictly from the prompt.")
        schema_hints.append('"survey_options":["Option A: ...","Option B: ..."]')
    if needs_s6:
        instructions.append("Reformat prompt_text into official CELPIP S6 structure ending with Choose ONE:\\nEITHER\\n...\\nOR\\n...")
        schema_hints.append('"prompt_text":"...\\n\\nChoose ONE:\\nEITHER\\n...\\nOR\\n..."')
    if needs_s5:
        instructions.append("Repair compare_options (2 items) and compare_counter_option (1 item) with clean names (<=50 chars, no price/leaks) and 3 distinct specs each, price=\"\".")
        schema_hints.append('"compare_options":[{"name":"...","price":"","specs":["...","...","..."]},{"name":"...","price":"","specs":["...","...","..."]}],"compare_counter_option":{"name":"...","price":"","specs":["...","...","..."]}')

    if instructions:
        src = "\n\n".join(x for x in [
            f"PROMPT:\n{c.get('prompt_text')}" if c.get("prompt_text") else "",
            f"PASSAGE:\n{c.get('passage_text')}" if c.get("passage_text") else "",
            f"INLINE_CLOZE:\n{c.get('inline_cloze_text')}" if c.get("inline_cloze_text") else "",
            f"TRANSCRIPT:\n{c.get('audio_script') or c.get('transcript')}" if (c.get("audio_script") or c.get("transcript")) else "",
        ] if x)[:6000]
        llm_prompt = (
            f"Repair quarantined CELPIP {tc.upper()} item. Current title: {json.dumps(title)}\n\n"
            f"SOURCE CONTENT:\n{src}\n\n"
            f"REQUIRED REPAIRS:\n" + "\n".join(f"{i+1}. {x}" for i, x in enumerate(instructions)) +
            f"\n\nReturn ONLY valid JSON: {{ {', '.join(schema_hints)} }}"
        )
        out = _call_repair_llm(llm_prompt)
        if isinstance(out, dict):
            if needs_title and isinstance(out.get("title"), str) and len(out["title"].strip()) >= 4:
                title = out["title"].strip()[:120]
                repaired.append("title")
            if needs_mcq and isinstance(out.get("mcq_items"), list) and len(out["mcq_items"]) == expected_mcq:
                old_items = items
                new_items = []
                for idx, it in enumerate(out["mcq_items"]):
                    prev = old_items[idx] if idx < len(old_items) and isinstance(old_items[idx], dict) else {}
                    opts = ["A", "B", "C", "D", "E"] if tc == "celpip_r3" else [str(x).strip() for x in (it.get("options") or []) if str(x).strip()]
                    new_items.append({
                        **prev,
                        "id": f"{tc.replace('celpip_', '')}-q{idx+1}",
                        "prompt": str(it.get("prompt") or prev.get("prompt") or "").strip(),
                        "options": opts,
                        "correct_answer": str(it.get("correct_answer") or "1").strip(),
                        "explanation_fa": str(it.get("explanation_fa") or prev.get("explanation_fa") or "").strip(),
                    })
                c["mcq_items"] = new_items
                repaired.append(f"mcq_items ({expected_mcq})")
            if needs_cloze and isinstance(out.get("inline_cloze_text"), str) and out["inline_cloze_text"].strip():
                c["inline_cloze_text"] = out["inline_cloze_text"].strip()
                repaired.append("inline_cloze_text")
            if needs_w1:
                if out.get("email_recipient"):
                    c["email_recipient"] = str(out["email_recipient"]).strip(); repaired.append("email_recipient")
                if str(out.get("email_tone") or "").lower() in ("formal", "semi-formal", "informal"):
                    c["email_tone"] = str(out["email_tone"]).lower(); repaired.append("email_tone")
                if isinstance(out.get("email_bullets"), list) and 3 <= len(out["email_bullets"]) <= 4:
                    c["email_bullets"] = [str(b).strip() for b in out["email_bullets"] if str(b).strip()]; repaired.append("email_bullets")
            if needs_w2 and isinstance(out.get("survey_options"), list) and len(out["survey_options"]) == 2:
                c["survey_options"] = [str(o).strip() for o in out["survey_options"]]; repaired.append("survey_options")
            if needs_s6 and isinstance(out.get("prompt_text"), str) and len(out["prompt_text"].strip()) >= 45:
                c["prompt_text"] = out["prompt_text"].strip(); repaired.append("prompt_text (S6)")
            if needs_s5:
                if isinstance(out.get("compare_options"), list) and len(out["compare_options"]) == 2:
                    old_o = c.get("compare_options") or []
                    c["compare_options"] = [{**(old_o[i] if i < len(old_o) and isinstance(old_o[i], dict) else {}), "name": o.get("name"), "price": "", "specs": o.get("specs") or [], "image_url": (old_o[i].get("image_url") if i < len(old_o) and isinstance(old_o[i], dict) else "")} for i, o in enumerate(out["compare_options"])]
                    repaired.append("compare_options")
                if isinstance(out.get("compare_counter_option"), dict):
                    old_c = c.get("compare_counter_option") if isinstance(c.get("compare_counter_option"), dict) else {}
                    co = out["compare_counter_option"]
                    c["compare_counter_option"] = {**old_c, "name": co.get("name"), "price": "", "specs": co.get("specs") or [], "image_url": old_c.get("image_url") or ""}
                    repaired.append("compare_counter_option")

    remaining = []
    if tc in ("celpip_r2", "celpip_s3", "celpip_s4", "celpip_s8") and not c.get("image_url"):
        remaining.append("missing image_url")
    if tc in ("celpip_l1", "celpip_l2", "celpip_l3", "celpip_l4", "celpip_l6") and not c.get("audio_url"):
        remaining.append("missing audio_url")
    if tc == "celpip_l5" and not c.get("video_url"):
        remaining.append("missing video_url")
    audit_note = "" if not remaining else f"Auto-repaired ({', '.join(repaired) or 'checked'}); remaining: {', '.join(remaining)}"
    SB.table("exam_questions").update({"title": title, "content": c, "audit_notes": audit_note, "status": "quarantined"}).eq("id", qid).execute()
    return {"ok": True, "repaired": repaired, "remaining": remaining}

class Handler(http.server.BaseHTTPRequestHandler):
    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/":
            b = HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if u.path == "/api/chart-jobs":
            with CHART_LOCK:
                public_jobs = [
                    {k: v for k, v in j.items() if not k.startswith("_")}
                    for j in CHART_JOBS
                ]
                return self._json({"watcher_enabled": WATCHER_ENABLED, "brand": WATCHER_BRAND, "jobs": public_jobs})
        if u.path.startswith("/chart-files/input/") or u.path.startswith("/chart-files/output/") or u.path.startswith("/chart-files/core_p/"):
            if u.path.startswith("/chart-files/input/"):
                base_dir = CHART_IN_DIR
            elif u.path.startswith("/chart-files/core_p/"):
                base_dir = CORE_P_OUT_DIR
            else:
                base_dir = CHART_OUT_DIR
            raw_name = urllib.parse.unquote(u.path.split("/", 3)[3])
            safe_name = Path(raw_name).name
            fp = (base_dir / safe_name).resolve()
            if not str(fp).startswith(str(base_dir.resolve())) or not fp.exists() or not fp.is_file():
                self.send_response(404); self.end_headers(); return
            ct = mimetypes.guess_type(str(fp))[0] or "application/octet-stream"
            data = fp.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ct)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if u.path == "/api/rows":
            qs = urllib.parse.parse_qs(u.query)
            exam_param = (qs.get("exam", [""])[0] or "").strip().lower()
            task = qs.get("task", ["celpip_s3"])[0]
            limit = int(qs.get("limit", ["50"])[0])
            q = (
                SB.table("exam_questions")
                .select("id, exam_type, task_code, title, status, audit_notes, content")
                .eq("status", "quarantined")
            )
            if task in ("di", "describe_image"):
                q = q.eq("exam_type", "pte").in_("task_code", ["di", "describe_image"])
            elif task in PTE_AUDIO_TASKS or exam_param == "pte":
                q = q.eq("exam_type", "pte").eq("task_code", task)
            elif exam_param == "tcf" or task.startswith("tcf_"):
                q = q.eq("exam_type", "tcf").eq("task_code", task)
            else:
                q = q.eq("task_code", task)
            data = q.limit(limit).execute().data or []
            return self._json(data)
        self.send_response(404); self.end_headers()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        ln = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(ln)
        qs = urllib.parse.parse_qs(u.query)
        try:
            if u.path == "/api/chart-watcher":
                d = json.loads(body.decode("utf-8"))
                return self._json(_set_chart_watcher(bool(d.get("enabled")), d.get("brand"), d.get("task_type"), d.get("exam_type")))
            if u.path == "/api/chart-rebuild":
                d = json.loads(body.decode("utf-8"))
                def _decode_b64_img(raw_val: str) -> tuple[bytes, str]:
                    s = str(raw_val or "").strip()
                    ex = ".png"
                    if s.startswith("data:"):
                        hdr, s = s.split(",", 1)
                        if "jpeg" in hdr or "jpg" in hdr:
                            ex = ".jpg"
                        elif "webp" in hdr:
                            ex = ".webp"
                    return base64.b64decode(s), ex

                raw_list = d.get("images_base64")
                extra_imgs: list[tuple[bytes, str]] = []
                if isinstance(raw_list, list) and len(raw_list) > 0:
                    img_bytes, ext = _decode_b64_img(raw_list[0])
                    for extra_raw in raw_list[1:]:
                        if str(extra_raw or "").strip():
                            extra_imgs.append(_decode_b64_img(extra_raw))
                else:
                    raw_b64 = str(d.get("image_base64") or "").strip()
                    if not raw_b64:
                        return self._json({"ok": False, "error": "Missing image_base64"}, code=400)
                    img_bytes, ext = _decode_b64_img(raw_b64)
                brand = str(d.get("brand") or WATCHER_BRAND or "CLBTrack").strip()
                task_type = str(d.get("task_type") or WATCHER_TASK_TYPE or "describe_image").strip()
                exam_type = str(d.get("exam_type") or WATCHER_EXAM or ("celpip" if task_type.startswith("celpip_") else "pte")).strip()
                fname = str(d.get("filename") or "paste.png")
                res = _enqueue_chart_bytes(img_bytes, fname, brand, ext=ext, sync=True, task_type=task_type, exam_type=exam_type, extra_images=extra_imgs)
                return self._json(res)
            if u.path == "/api/chart-gen-other":
                d = json.loads(body.decode("utf-8"))
                jp_str = str(d.get("json_path") or "").strip()
                brand = str(d.get("brand") or "CLBTrack").strip()
                jp = Path(jp_str).resolve()
                allowed_dir = str(jp).startswith(str(CHART_OUT_DIR.resolve())) or str(jp).startswith(str(CORE_P_OUT_DIR.resolve()))
                if not allowed_dir or not jp.exists():
                    return self._json({"ok": False, "error": "Invalid json_path"}, code=400)
                data = json.loads(jp.read_text(encoding="utf-8"))
                title = str(data.get("title") or "").strip()
                tt = str(data.get("task_type") or "").strip().lower()
                vis_desc = str(data.get("image_prompt") or data.get("visual_description") or data.get("subtitle") or title or "educational diagram").strip()
                if tt in ("celpip_s3", "celpip_s4", "celpip_s8"):
                    img_prompt = apply_celpip_2d_style(vis_desc, tt)
                else:
                    img_prompt = (
                        "Clean modern high-resolution educational illustration/diagram on a crisp white background, "
                        "clear well-spaced visual elements, zero watermarks, zero stock logos, zero garbled text: "
                        f"{(title + ' — ') if title else ''}{vis_desc}"
                    )
                img_bytes, _ct, _ext = generate_free_image_bytes(img_prompt)
                CHART_OUT_DIR.mkdir(parents=True, exist_ok=True)
                out_png = CHART_OUT_DIR / f"{jp.stem}_clean.png"
                try:
                    from PIL import Image
                    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
                    im.save(out_png, format="PNG")
                except Exception:
                    out_png.write_bytes(img_bytes)
                clean_url = f"/chart-files/output/{urllib.parse.quote(out_png.name)}?v={int(time.time())}"
                jid = str(d.get("id") or "").strip()
                if jid:
                    with CHART_LOCK:
                        j = _find_chart_job(jid)
                        if j:
                            j["clean_url"] = clean_url
                            j["brand"] = brand
                            j["status"] = "ready"
                            j["error"] = ""
                return self._json({"ok": True, "clean_url": clean_url, "error": ""})
            if u.path == "/api/chart-rerender":
                d = json.loads(body.decode("utf-8"))
                jp_str = str(d.get("json_path") or "").strip()
                brand = str(d.get("brand") or "CLBTrack").strip()
                jp = Path(jp_str).resolve()
                if not str(jp).startswith(str(CHART_OUT_DIR.resolve())) or not jp.exists():
                    return self._json({"ok": False, "error": "Invalid json_path"}, code=400)
                data = json.loads(jp.read_text(encoding="utf-8"))
                out_png = CHART_OUT_DIR / f"{jp.stem}_clean.png"
                rebuild_chart.render_clean_chart(data, out_png, brand_name=brand)
                clean_url = f"/chart-files/output/{urllib.parse.quote(out_png.name)}?v={int(time.time())}"
                jid = str(d.get("id") or "").strip()
                if jid:
                    with CHART_LOCK:
                        j = _find_chart_job(jid)
                        if j:
                            j["clean_url"] = clean_url
                            j["brand"] = brand
                            j["status"] = "ready"
                return self._json({"ok": True, "clean_url": clean_url, "error": ""})
            if u.path == "/api/chart-delete":
                d = json.loads(body.decode("utf-8"))
                jid = str(d.get("id") or "").strip()
                with CHART_LOCK:
                    CHART_JOBS[:] = [j for j in CHART_JOBS if j["id"] != jid]
                return self._json({"ok": True})
            if u.path == "/api/send-to-quarantine":
                d = json.loads(body.decode("utf-8")) if body else {}
                if d.get("all"):
                    filter_exam = str(d.get("exam_type") or "").strip().lower()
                    filter_task = str(d.get("task_type") or "").strip().lower()
                    with CHART_LOCK:
                        ready_ids = [
                            j["id"]
                            for j in CHART_JOBS
                            if j.get("status") in ("ready", "other")
                            and j.get("json_path")
                            and not j.get("quarantine_status")
                            and (not filter_exam or str(j.get("exam_type") or "pte").lower() == filter_exam)
                            and (not filter_task or str(j.get("task_type") or "").lower() == filter_task)
                        ]
                    inserted = promoted = duplicates = errors = 0
                    results = []
                    for rid in ready_ids:
                        try:
                            res = _send_job_to_quarantine(rid)
                            results.append(res)
                            if not res.get("ok"):
                                errors += 1
                            elif res.get("action") == "inserted":
                                inserted += 1
                            elif res.get("action") == "promoted":
                                promoted += 1
                            elif res.get("action") == "duplicate":
                                duplicates += 1
                        except Exception as ex:
                            errors += 1
                            results.append({"ok": False, "id": rid, "error": str(ex)})
                    return self._json({
                        "ok": True,
                        "total": len(ready_ids),
                        "inserted": inserted,
                        "promoted": promoted,
                        "duplicates": duplicates,
                        "errors": errors,
                        "results": results,
                    })
                jid = str(d.get("id") or "").strip()
                if not jid:
                    return self._json({"ok": False, "error": "Missing id"}, code=400)
                return self._json(_send_job_to_quarantine(jid))
            if u.path == "/api/auto-repair":
                d = json.loads(body.decode("utf-8"))
                return self._json(auto_repair_row(d["id"], force_mcq=bool(d.get("forceMcq"))))
            if u.path == "/api/build-l5-video":
                qid = json.loads(body.decode("utf-8"))["id"]
                proc = subprocess.run([sys.executable, "scripts/build_l5_video.py", qid, "--new-bg"], capture_output=True, text=True, timeout=300)
                if proc.returncode != 0:
                    return self._json({"ok": False, "error": (proc.stderr or proc.stdout or "Failed")[-300:]})
                row2 = get_row(qid)
                return self._json({"ok": True, "url": (row2.get("content") or {}).get("video_url", "")})
            if u.path == "/api/generate-image":
                qid = json.loads(body.decode("utf-8"))["id"]
                row = get_row(qid)
                if (row.get("task_code") or row.get("task_type") or "") == "celpip_r2":
                    svg_bytes = generate_r2_svg(row)
                    import time as _t
                    sp = f"images/{qid}_r2_{int(_t.time())}.svg"
                    SB.storage.from_("exam-media").upload(sp, svg_bytes, {"content-type": "image/svg+xml", "upsert": "true"})
                    url = SB.storage.from_("exam-media").get_public_url(sp) + f"?v={int(_t.time())}"
                    c = dict(row.get("content") or {})
                    c["image_url"] = url
                    SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                    return self._json({"ok": True, "url": url, "synced": 0})
                if (row.get("task_code") or row.get("task_type") or "") == "celpip_s5":
                    c = dict(row.get("content") or {})
                    opts = list(c.get("compare_options") or [])
                    generated = 0
                    errs = []
                    for idx, opt in enumerate(opts):
                        if isinstance(opt, dict) and (opt.get("name") or opt.get("title")):
                            label = opt.get("name") or opt.get("title") or ""; raw_ip = str(opt.get("image_prompt") or ""); pr = f"{label}, {', '.join((opt.get('specs') or opt.get('bullets') or [])[:3])}" if (not raw_ip or re.search(r"cartoon|illustrat|watercolor|hand-drawn|ink line|sketch|drawing", raw_ip, re.I)) else raw_ip
                            photo_pr = f"Clean realistic daylight product photo, natural lighting, no text overlays: {pr}"
                            print(f"S5 OPT {idx+1} PROMPT:", photo_pr, flush=True)
                            b, ct, ext = generate_free_image_bytes(photo_pr)
                            url = upload_to_storage(f"images/{qid}_opt{idx+1}.{ext.lstrip('.')}", b, ct)
                            opts[idx] = {**opt, "image_prompt": pr, "image_url": url}
                            time.sleep(2.5)
                            generated += 1
                    c["compare_options"] = opts
                    co = c.get("compare_counter_option")
                    if isinstance(co, dict) and (co.get("name") or co.get("title")):
                        clabel = co.get("name") or co.get("title") or ""; raw_cp = str(co.get("image_prompt") or ""); pr = f"{clabel}, {', '.join((co.get('specs') or co.get('bullets') or [])[:3])}" if (not raw_cp or re.search(r"cartoon|illustrat|watercolor|hand-drawn|ink line|sketch|drawing", raw_cp, re.I)) else raw_cp
                        photo_pr = f"Clean realistic daylight product photo, natural lighting, no text overlays: {pr}"
                        print("S5 OPT C PROMPT:", photo_pr, flush=True)
                        b, ct, ext = generate_free_image_bytes(photo_pr)
                        url = upload_to_storage(f"images/{qid}_optC.{ext.lstrip('.')}", b, ct)
                        c["compare_counter_option"] = {**co, "image_prompt": pr, "image_url": url}
                        generated += 1
                    update_row_content(qid, c)
                    return self._json({"ok": generated > 0, "generated": generated, "errors": errs, "s5": True, "error": "; ".join(errs)})
                qid = json.loads(body.decode("utf-8"))["id"]
                row = SB.table("exam_questions").select("id, task_code, title, content").eq("id", qid).single().execute().data
                c = dict(row.get("content") or {})
                prompt = apply_celpip_2d_style(c.get("image_prompt") or make_free_image_prompt(row), str(row.get("task_type") or row.get("task") or row.get("question_type") or row.get("part") or row.get("section") or row.get("id") or ""))
                tc_low = str(row.get("task_code") or "").lower()
                if tc_low in ("celpip_l1", "celpip_l2", "celpip_l3"):
                    prompt = f"Realistic everyday Canadian daylight photo showing exactly one man and one woman having a natural conversation (strictly one man and one woman, never two men or two women), no text overlays: {prompt}"
                print("FINAL IMG PROMPT:", prompt, flush=True)
                if any(k in str(row.get("task_code") or row.get("task_type") or row.get("id") or "").lower() for k in ("celpip_s3", "celpip_s4", "celpip_s8", "pair_s3", "pair_s4")) and "simple naive hand-drawn 2d colored cartoon" not in prompt.lower():
                    for _pat in (
                        r",?\s*with a\s+blurred\s+background[^,.]*",
                        r",?\s*blurred\s+background[^,.]*",
                        r"\b(?:a\s+)?close-?up,?\s*",
                        r"\b(?:hyper[- ]?)?realistic\s+eye-?level\s+photo(?:graph)?\s+(?:of\s+)?",
                        r"\b(?:hyper[- ]?)?realistic\s+photo(?:graph)?\s+(?:of\s+|captures\s+)?",
                        r"\b(?:hyper[- ]?)?realistic\b",
                        r"\beye-?level\s+photo(?:graph)?\b",
                        r"\bphoto(?:graph)?\s+of\b",
                        r"\bbokeh\b",
                        r"\bshallow\s+depth\s+of\s+field\b",
                    ):
                        prompt = re.sub(_pat, " ", prompt, flags=re.IGNORECASE)
                    prompt = re.sub(r"\s{2,}", " ", prompt).strip(" ,.")
                    prompt = f"{CELPIP_2D_SUFFIX} {prompt}"
                print("FORCED 2D PROMPT:", prompt, flush=True)
                img_bytes, ct, ext = generate_free_image_bytes(prompt)
                path = f"images/{qid}.{ext}"
                SB.storage.from_(BUCKET).upload(path, img_bytes, {"content-type": ct, "upsert": "true"})
                raw_url = SB.storage.from_(BUCKET).get_public_url(path)
                url = f"{raw_url}{'&' if '?' in raw_url else '?'}v={int(time.time())}"
                c["image_prompt"] = prompt; c["image_url"] = url
                SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                synced = sync_pair_image(qid, url, prompt)
                return self._json({"ok": True, "url": url, "synced": synced})
            if u.path == "/api/image-prompt":
                qid = json.loads(body.decode("utf-8"))["id"]
                row = SB.table("exam_questions").select("id, task_code, title, content").eq("id", qid).single().execute().data
                prompt = apply_celpip_2d_style(make_free_image_prompt(row), str(row.get("task_type") or row.get("task") or row.get("question_type") or row.get("part") or row.get("section") or row.get("id") or ""))
                c = dict(row.get("content") or {}); c["image_prompt"] = prompt
                SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                return self._json({"ok": True, "prompt": prompt})
            if u.path == "/api/save-edit":
                d = json.loads(body.decode("utf-8"))
                qid = d["id"]
                row = SB.table("exam_questions").select("content").eq("id", qid).single().execute().data
                c = dict(row.get("content") or {})
                if "prompt_text" in d:
                    c["prompt_text"] = d["prompt_text"]; c["prompt"] = d["prompt_text"]
                if "image_prompt" in d:
                    c["image_prompt"] = d["image_prompt"]
                upd = {"content": c}
                if d.get("title"):
                    upd["title"] = d["title"]
                SB.table("exam_questions").update(upd).eq("id", qid).execute()
                return self._json({"ok": True})
            if u.path == "/api/stamp-brand":
                qid = json.loads(body.decode("utf-8"))["id"]
                row = SB.table("exam_questions").select("content").eq("id", qid).single().execute().data
                c = dict(row.get("content") or {})
                img_url = str(c.get("image_url") or "").strip()
                if not img_url:
                    return self._json({"ok": False, "error": "No image_url found on this row"}, code=400)
                req = urllib.request.Request(img_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=25) as resp:
                    raw_img = resp.read()
                stamped_png, mode = stamp_clbtrack_brand(raw_img)
                path = f"images/{qid}.png"
                SB.storage.from_(BUCKET).upload(path, stamped_png, {"content-type": "image/png", "upsert": "true"})
                raw_url = SB.storage.from_(BUCKET).get_public_url(path)
                url = f"{raw_url}{'&' if '?' in raw_url else '?'}v={int(time.time())}"
                c["image_url"] = url
                SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                synced = sync_pair_image(qid, url, c.get("image_prompt"))
                return self._json({"ok": True, "url": url, "mode": mode, "synced": synced})
            if u.path == "/api/upload-image":
                qid = qs["id"][0]
                ct = qs.get("ct", ["image/png"])[0]
                ext = "jpg" if "jpeg" in ct or "jpg" in ct else "webp" if "webp" in ct else "png"
                path = f"images/{qid}.{ext}"
                SB.storage.from_(BUCKET).upload(path, body, {"content-type": ct, "upsert": "true"})
                raw_url = SB.storage.from_(BUCKET).get_public_url(path)
                url = f"{raw_url}{'&' if '?' in raw_url else '?'}v={int(time.time())}"
                row = SB.table("exam_questions").select("content").eq("id", qid).single().execute().data
                c = dict(row.get("content") or {}); c["image_url"] = url
                SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                synced = sync_pair_image(qid, url, c.get("image_prompt"))
                return self._json({"ok": True, "url": url, "synced": synced})
            if u.path == "/api/generate":
                qid = json.loads(body.decode("utf-8"))["id"]
                row = get_row(qid)
                if (
                    row
                    and str(row.get("exam_type") or "").lower() == "pte"
                    and str(row.get("task_code") or "").lower() in PTE_AUDIO_TASKS
                ):
                    return self._json(generate_pte_audio(row))
                p = subprocess.run([sys.executable, str(GEN_SCRIPT), "--id", qid, "--apply"], cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace")
                return self._json({"ok": p.returncode == 0, "output": (p.stdout + "\n" + p.stderr).strip()})
            if u.path == "/api/upload-video":
                qid = qs["id"][0]
                path = f"video/{qid}.mp4"
                SB.storage.from_(BUCKET).upload(path, body, {"content-type": "video/mp4", "upsert": "true"})
                url = SB.storage.from_(BUCKET).get_public_url(path)
                row = SB.table("exam_questions").select("content").eq("id", qid).single().execute().data
                c = dict(row.get("content") or {}); c["video_url"] = url
                SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
                return self._json({"ok": True, "url": url})
            if u.path == "/api/publish":
                qid = json.loads(body.decode("utf-8"))["id"]
                SB.table("exam_questions").update({"status": "published", "curation_tier": "Standard", "audit_notes": "Published via Media Studio"}).eq("id", qid).execute()
                return self._json({"ok": True})
            if u.path == "/api/delete":
                qid = json.loads(body.decode("utf-8"))["id"]
                SB.table("exam_questions").delete().eq("id", qid).execute()
                return self._json({"ok": True})
        except Exception as e:
            return self._json({"ok": False, "error": str(e)}, code=500)
        self.send_response(404); self.end_headers()

class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = False

if __name__ == "__main__":
    with ReusableThreadingTCPServer(("127.0.0.1", PORT), Handler) as httpd:
        print(f"Media Studio running at http://localhost:{PORT}", flush=True)
        httpd.serve_forever()
