import hashlib, os, re
from pathlib import Path
from supabase import create_client

def load_env():
    env = dict(os.environ)
    p = Path(".env.local")
    if p.exists():
        for line in p.read_text(encoding="utf-8-sig", errors="ignore").splitlines():
            m = re.match(r"^([^#=]+)=(.*)$", line.strip())
            if m and m.group(1).strip() not in env:
                env[m.group(1).strip()] = m.group(2).strip().strip("\"'")
    return env

env = load_env()
sb = create_client(env["NEXT_PUBLIC_SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])

s3s = sb.table("exam_questions").select("*").eq("exam_type", "celpip").eq("task_code", "celpip_s3").execute().data or []
s4s = sb.table("exam_questions").select("*").eq("exam_type", "celpip").eq("task_code", "celpip_s4").execute().data or []

def norm_title(t):
    return re.sub(r"^(prediction:|describe:|scene:)\s*", "", str(t or "").strip(), flags=re.I).strip().lower()

s3_by_title = {norm_title(r["title"]): r for r in s3s}
s4_by_title = {norm_title(r["title"]): r for r in s4s}

created_s3 = 0
created_s4 = 0
linked = 0

# Ensure every S4 has a paired S3
for r in s4s:
    nt = norm_title(r["title"])
    pair = s3_by_title.get(nt)
    c4 = dict(r.get("content") or {})
    if pair:
        pair_id = c4.get("shared_pair_id") or (pair.get("content") or {}).get("shared_pair_id") or hashlib.sha256(nt.encode()).hexdigest()[:10]
        c3 = dict(pair.get("content") or {})
        changed = False
        if c4.get("shared_pair_id") != pair_id:
            c4["shared_pair_id"] = pair_id; changed = True
        if c3.get("shared_pair_id") != pair_id:
            c3["shared_pair_id"] = pair_id
            sb.table("exam_questions").update({"content": c3}).eq("id", pair["id"]).execute()
            linked += 1
        if changed:
            sb.table("exam_questions").update({"content": c4}).eq("id", r["id"]).execute()
    else:
        pair_id = c4.get("shared_pair_id") or hashlib.sha256(nt.encode()).hexdigest()[:10]
        new_id = f"pair_s3_{pair_id}"
        c4["shared_pair_id"] = pair_id
        sb.table("exam_questions").update({"content": c4}).eq("id", r["id"]).execute()
        new_row = {
            "id": new_id,
            "exam_type": "celpip",
            "skill": "speaking",
            "task_code": "celpip_s3",
            "task_title": "Task 3: Describing a Scene",
            "title": re.sub(r"^Prediction:\s*", "", str(r.get("title") or "Shared Scene"), flags=re.I).strip(),
            "difficulty": r.get("difficulty") or "Medium",
            "is_prediction": bool(r.get("is_prediction")),
            "status": r.get("status") or "quarantined",
            "curation_tier": r.get("curation_tier") or "Needs Review",
            "quality_score": r.get("quality_score") or 0,
            "audit_notes": f"Auto-paired with {r['id']} (official CELPIP S3+S4 shared scene)",
            "prep_seconds": 30,
            "duration_seconds": 60,
            "content": {
                "prompt_text": "Describe some things you see in the picture below.",
                "prompt": "Describe some things you see in the picture below.",
                "image_url": c4.get("image_url"),
                "image_prompt": c4.get("image_prompt"),
                "shared_pair_id": pair_id,
            },
        }
        sb.table("exam_questions").upsert(new_row, on_conflict="id").execute()
        created_s3 += 1

# Ensure every S3 has a paired S4
for r in s3s:
    nt = norm_title(r["title"])
    if nt in s4_by_title:
        continue
    c3 = dict(r.get("content") or {})
    pair_id = c3.get("shared_pair_id") or hashlib.sha256(nt.encode()).hexdigest()[:10]
    new_id = f"pair_s4_{pair_id}"
    c3["shared_pair_id"] = pair_id
    sb.table("exam_questions").update({"content": c3}).eq("id", r["id"]).execute()
    new_row = {
        "id": new_id,
        "exam_type": "celpip",
        "skill": "speaking",
        "task_code": "celpip_s4",
        "task_title": "Task 4: Making Predictions",
        "title": str(r.get("title") or "Shared Scene").strip(),
        "difficulty": r.get("difficulty") or "Medium",
        "is_prediction": bool(r.get("is_prediction")),
        "status": r.get("status") or "quarantined",
        "curation_tier": r.get("curation_tier") or "Needs Review",
        "quality_score": r.get("quality_score") or 0,
        "audit_notes": f"Auto-paired with {r['id']} (official CELPIP S3+S4 shared scene)",
        "prep_seconds": 30,
        "duration_seconds": 60,
        "content": {
            "prompt_text": "In this picture, what do you think will most probably happen next?",
            "prompt": "In this picture, what do you think will most probably happen next?",
            "image_url": c3.get("image_url"),
            "image_prompt": c3.get("image_prompt"),
            "shared_pair_id": pair_id,
        },
    }
    sb.table("exam_questions").upsert(new_row, on_conflict="id").execute()
    created_s4 += 1

print(f"Done! linked={linked}, created_s3={created_s3}, created_s4={created_s4}")

# Patch media_studio.py so ANY image upload/gen auto-syncs to its shared_pair_id partner
mp = Path("scripts/media_studio.py")
ms = mp.read_text(encoding="utf-8-sig")
if "def sync_pair_image(" not in ms:
    helper = '''
def sync_pair_image(qid, new_url, new_prompt=None):
    row = SB.table("exam_questions").select("id, task_code, content").eq("id", qid).single().execute().data
    c = dict(row.get("content") or {})
    pid = c.get("shared_pair_id")
    if not pid or row.get("task_code") not in ("celpip_s3", "celpip_s4"):
        return
    other_tc = "celpip_s4" if row.get("task_code") == "celpip_s3" else "celpip_s3"
    others = SB.table("exam_questions").select("id, content").eq("task_code", other_tc).execute().data or []
    for o in others:
        oc = dict(o.get("content") or {})
        if oc.get("shared_pair_id") == pid:
            oc["image_url"] = new_url
            if new_prompt:
                oc["image_prompt"] = new_prompt
            SB.table("exam_questions").update({"content": oc}).eq("id", o["id"]).execute()
'''
    ms = ms.replace("def make_free_image_prompt(", helper + "\ndef make_free_image_prompt(", 1)
    ms = ms.replace(
        'SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()\n                return self._json({"ok": True, "url": url})',
        'SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()\n                sync_pair_image(qid, url, c.get("image_prompt"))\n                return self._json({"ok": True, "url": url})',
    )
    mp.write_text(ms, encoding="utf-8")
    print("Patched media_studio.py: auto-sync S3 <-> S4 image on every generate/upload")
