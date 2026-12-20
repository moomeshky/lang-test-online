import http.server, json, os, re, socketserver, subprocess, sys, urllib.parse
from pathlib import Path
from supabase import create_client

PORT = 8777
ROOT = Path(__file__).resolve().parent.parent
GEN_SCRIPT = ROOT / "scripts" / "generate_exam_media.py"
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

HTML = r"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<title>Media Studio — LinguaPrep</title>
<style>
  body{font-family:Vazirmatn,Tahoma,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;}
  .wrap{max-width:1050px;margin:auto;}
  h1{font-size:20px;margin:0 0 16px;}
  .bar{display:flex;flex-wrap:wrap;gap:10px;background:#1e293b;padding:14px;border-radius:12px;margin-bottom:16px;align-items:center;}
  select,input,button{font-family:inherit;font-size:13px;padding:8px 12px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f8fafc;}
  button{cursor:pointer;font-weight:700;background:#2563eb;border-color:#2563eb;}
  button.sec{background:#334155;border-color:#475569;}
  button.ok{background:#059669;border-color:#059669;}
  button:disabled{opacity:.5;cursor:not-allowed;}
  .card{background:#1e293b;border:1px solid #334155;border-radius:12px;padding:14px;margin-bottom:12px;}
  .row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;}
  .title{font-weight:700;font-size:14px;}
  .meta{font-size:12px;color:#94a3b8;direction:ltr;text-align:right;}
  .badges{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;}
  .b{font-size:11px;padding:3px 8px;border-radius:99px;background:#334155;}
  .b.y{background:#065f46;color:#6ee7b7;}
  .prompts{background:#0f172a;border:1px solid #334155;border-radius:8px;padding:10px;margin-top:10px;direction:ltr;font-size:12px;white-space:pre-wrap;}
  #log{background:#020617;border:1px solid #334155;border-radius:10px;padding:10px;font-size:12px;color:#94a3b8;direction:ltr;white-space:pre-wrap;margin-bottom:14px;display:none;}
</style>
</head>
<body>
<div class="wrap">
  <h1>استودیوی گرافیکی تولید عکس، صدا و ویدیو</h1>
  <div class="bar">
    <select id="task">
      <option value="celpip_s3">CELPIP S3 (تصویر)</option>
      <option value="celpip_s4">CELPIP S4 (تصویر)</option>
      <option value="celpip_s5">CELPIP S5 (تصویر)</option>
      <option value="celpip_s8">CELPIP S8 (تصویر)</option>
      <option value="celpip_r2">CELPIP R2 (دیاگرام)</option>
      <option value="celpip_l1">CELPIP L1 (صدا)</option>
      <option value="celpip_l2">CELPIP L2 (صدا)</option>
      <option value="celpip_l3">CELPIP L3 (صدا)</option>
      <option value="celpip_l4">CELPIP L4 (صدا)</option>
      <option value="celpip_l5">CELPIP L5 (عکس + صدا + پرامپت Flow)</option>
      <option value="celpip_l6">CELPIP L6 (صدا)</option>
      <option value="describe_image">PTE Describe Image (تصویر)</option>
    </select>
    <input id="limit" type="number" min="1" max="20" value="5" style="width:70px;" />
    <button onclick="loadRows()">نمایش سوالات قرنطینه</button>
  </div>
  <div id="log"></div>
  <div id="list"></div>
</div>
<script>
const logEl = document.getElementById('log');
function showLog(txt){ logEl.style.display='block'; logEl.textContent=txt; }
async function loadRows(){
  const task = document.getElementById('task').value;
  const limit = document.getElementById('limit').value;
  const res = await fetch(`/api/rows?task=${encodeURIComponent(task)}&limit=${limit}`);
  const rows = await res.json();
  const list = document.getElementById('list');
  if(!rows.length){ list.innerHTML='<div class="card">سوال قرنطینه‌ای برای این تسک پیدا نشد.</div>'; return; }
  list.innerHTML = rows.map(r => {
    const c = r.content || {};
    const prompts = Array.isArray(c.video_prompts) ? c.video_prompts : [];
    return `<div class="card">
      <div class="row">
        <div>
          <div class="title">${r.title || r.id}</div>
          <div class="meta">${r.id} | ${r.task_code}</div>
          <div class="badges">
            <span class="b ${c.image_url?'y':''}">${c.image_url?'عکس دارد':'بدون عکس'}</span>
            <span class="b ${c.audio_url?'y':''}">${c.audio_url?'صدا دارد':'بدون صدا'}</span>
            <span class="b ${c.video_url?'y':''}">${c.video_url?'ویدیو دارد':'بدون ویدیو'}</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button onclick="genOne('${r.id}', this)">تولید مدیا</button>
          <label class="sec" style="padding:8px 12px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;background:#059669;color:#fff;">
            آپلود MP4
            <input type="file" accept="video/mp4" style="display:none" onchange="uploadMp4('${r.id}', this)">
          </label>
        </div>
      </div>
      ${prompts.length ? `<div class="prompts">${prompts.map((p,i)=>`[${i+1}] ${p}`).join('\n\n')}</div>
      <div style="margin-top:8px;"><button class="sec" onclick="copyText(${JSON.stringify(prompts.join('\n\n'))})">کپی پرامپت‌های Google Flow</button></div>` : ''}
    </div>`;
  }).join('');
}
function copyText(t){ navigator.clipboard.writeText(t); showLog('پرامپت‌ها کپی شدند.'); }
async function genOne(id, btn){
  btn.disabled = true; btn.textContent = 'در حال تولید...'; showLog(`Generating media for ${id}...`);
  try {
    const res = await fetch('/api/generate', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id}) });
    const d = await res.json();
    showLog(d.output || d.error || 'Done');
    await loadRows();
  } finally { btn.disabled = false; btn.textContent = 'تولید مدیا'; }
}
async function uploadMp4(id, inp){
  const f = inp.files[0]; if(!f) return;
  showLog(`Uploading ${f.name} for ${id}...`);
  const res = await fetch(`/api/upload-video?id=${encodeURIComponent(id)}`, { method:'POST', body: f });
  const d = await res.json();
  showLog(d.ok ? `Replaced video_url:\n${d.url}` : (d.error || 'Upload error'));
  await loadRows();
}
loadRows();
</script>
</body></html>"""

class Handler(http.server.BaseHTTPRequestHandler):
    def _json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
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
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if u.path == "/api/rows":
            qs = urllib.parse.parse_qs(u.query)
            task = qs.get("task", ["celpip_s3"])[0]
            limit = int(qs.get("limit", ["5"])[0])
            data = SB.table("exam_questions").select("id, task_code, title, status, content").eq("status", "quarantined").eq("task_code", task).limit(limit).execute().data or []
            return self._json(data)
        self.send_response(404); self.end_headers()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        ln = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(ln)
        if u.path == "/api/generate":
            qid = json.loads(body.decode("utf-8"))["id"]
            p = subprocess.run([sys.executable, str(GEN_SCRIPT), "--id", qid, "--apply"], cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", errors="replace")
            return self._json({"ok": p.returncode == 0, "output": (p.stdout + "\n" + p.stderr).strip()})
        if u.path == "/api/upload-video":
            qid = urllib.parse.parse_qs(u.query)["id"][0]
            path = f"video/{qid}.mp4"
            SB.storage.from_(BUCKET).upload(path, body, {"content-type": "video/mp4", "upsert": "true"})
            url = SB.storage.from_(BUCKET).get_public_url(path)
            row = SB.table("exam_questions").select("content").eq("id", qid).single().execute().data
            c = dict(row.get("content") or {}); c["video_url"] = url
            SB.table("exam_questions").update({"content": c}).eq("id", qid).execute()
            return self._json({"ok": True, "url": url})
        self.send_response(404); self.end_headers()

with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
    print(f"Media Studio running at http://localhost:{PORT}")
    httpd.serve_forever()
