import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const QID = "studio_97281e5e7427";
const { data: row, error } = await sb.from("exam_questions").select("id, content").eq("id", QID).single();
if (error || !row) { console.error("Not found:", error?.message); process.exit(1); }

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 620" width="1100" height="620" font-family="Inter, Arial, Helvetica, sans-serif">
  <rect width="1100" height="620" fill="#f8fafc" rx="16"/>
  <rect x="20" y="20" width="1060" height="580" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" rx="12"/>

  <!-- Header -->
  <rect x="20" y="20" width="1060" height="92" fill="#1e3a8a" rx="12"/>
  <rect x="20" y="84" width="1060" height="28" fill="#1e3a8a"/>
  <text x="550" y="62" fill="#ffffff" font-size="28" font-weight="800" text-anchor="middle">PINE CREST SNOWBOARDING RESORT</text>
  <text x="550" y="92" fill="#bfdbfe" font-size="16" font-weight="600" text-anchor="middle">3-Day Winter Holiday Packages &amp; Booking Schedule</text>

  <!-- Package A -->
  <rect x="55" y="146" width="475" height="285" fill="#f0f9ff" stroke="#7dd3fc" stroke-width="2" rx="12"/>
  <rect x="55" y="146" width="475" height="54" fill="#0284c7" rx="12"/>
  <rect x="55" y="176" width="475" height="24" fill="#0284c7"/>
  <text x="292" y="180" fill="#ffffff" font-size="20" font-weight="800" text-anchor="middle">Package A: Standard Chalet</text>
  <text x="82" y="236" fill="#0f172a" font-size="16" font-weight="700">Included in your 3-day stay:</text>
  <text x="82" y="274" fill="#1e293b" font-size="15">• 3-day all-mountain lift passes</text>
  <text x="82" y="308" fill="#1e293b" font-size="15">• Full snowboarding equipment rental</text>
  <text x="82" y="342" fill="#1e293b" font-size="15">• Daily hot breakfast buffet</text>
  <text x="82" y="376" fill="#1e293b" font-size="15">• Standard shuttle access to main lodge</text>
  <rect x="82" y="395" width="420" height="1" fill="#bae6fd"/>
  <text x="82" y="416" fill="#0369a1" font-size="13.5" font-weight="700">Ideal for casual riders &amp; budget-friendly trips</text>

  <!-- Package B -->
  <rect x="570" y="146" width="475" height="285" fill="#eef2ff" stroke="#a5b4fc" stroke-width="2" rx="12"/>
  <rect x="570" y="146" width="475" height="54" fill="#4338ca" rx="12"/>
  <rect x="570" y="176" width="475" height="24" fill="#4338ca"/>
  <text x="807" y="180" fill="#ffffff" font-size="20" font-weight="800" text-anchor="middle">Package B: Deluxe Mountain Suite</text>
  <text x="597" y="236" fill="#0f172a" font-size="16" font-weight="700">Included in your 3-day stay:</text>
  <text x="597" y="274" fill="#1e293b" font-size="15">• Private ski-in / ski-out trail access</text>
  <text x="597" y="308" fill="#1e293b" font-size="15">• Advanced snowboarding lessons included</text>
  <text x="597" y="342" fill="#1e293b" font-size="15">• All-inclusive dining (breakfast, lunch &amp; dinner)</text>
  <text x="597" y="376" fill="#1e293b" font-size="15">• Priority check-in &amp; heated gear lockers</text>
  <rect x="597" y="395" width="420" height="1" fill="#c7d2fe"/>
  <text x="597" y="416" fill="#3730a3" font-size="13.5" font-weight="700">Ideal for experienced riders seeking full comfort</text>

  <!-- Schedule & Rules Bar -->
  <rect x="55" y="458" width="990" height="112" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.5" rx="10"/>
  <text x="80" y="488" fill="#0f172a" font-size="16" font-weight="800">DAILY LIFT PASS &amp; RESORT SCHEDULE</text>
  <text x="80" y="518" fill="#334155" font-size="14">• Check-in: Day 1 at 3:00 PM   |   Check-out: Day 4 at 11:00 AM   |   Lift Hours: 8:30 AM – 4:30 PM daily</text>
  <text x="80" y="546" fill="#334155" font-size="14">• Please review package inclusions and resort rules carefully before confirming your reservation.</text>
</svg>`;

const sp = `images/${QID}_clean_brochure_${Date.now()}.svg`;
const { error: upErr } = await sb.storage.from("exam-media").upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
if (upErr) { console.error("UPLOAD ERR:", upErr.message); process.exit(1); }

const url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
const { error: dbErr } = await sb.from("exam_questions").update({ content: { ...(row.content || {}), image_url: url } }).eq("id", QID);
if (dbErr) { console.error("DB ERR:", dbErr.message); process.exit(1); }
console.log("UPLOADED crisp SVG brochure for", QID, "\nURL:", url);

// Also guard Media Studio from running flux-1-schnell on celpip_r2
const ms = "scripts/media_studio.py";
let src = fs.readFileSync(ms, "utf8");
if (!src.includes("celpip_r2 does not use AI bitmap")) {
  const anchor = 'if (row.get("task_code") or row.get("task_type") or "") == "celpip_s5":';
  const guard = `if (row.get("task_code") or row.get("task_type") or "") == "celpip_r2":\n                    # celpip_r2 does not use AI bitmap\n                    return self._json({"ok": False, "error": "برای R2 تولید عکس با AI غیرفعال است (متن را خراب می‌کند). از دیاگرام SVG یا آپلود دستی استفاده کنید."})\n                `;
  if (src.includes(anchor)) {
    src = src.replace(anchor, guard + anchor);
    fs.writeFileSync(ms, src, "utf8");
    console.log("ADDED R2 AI-image guard in", ms);
  }
}
