import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const QID = "studio_97d817d661c9";
const { data: row, error } = await sb
  .from("exam_questions")
  .select("id, content")
  .eq("id", QID)
  .single();
if (error || !row) { console.error("Not found:", error?.message); process.exit(1); }

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 680" width="1100" height="680" font-family="Inter, Arial, Helvetica, sans-serif">
  <rect width="1100" height="680" fill="#f8fafc" rx="16"/>
  <rect x="20" y="20" width="1060" height="640" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" rx="12"/>

  <!-- Top Header Banner -->
  <rect x="20" y="20" width="1060" height="86" fill="#0f5132" rx="12"/>
  <rect x="20" y="80" width="1060" height="26" fill="#0f5132"/>
  <text x="550" y="60" fill="#ffffff" font-size="28" font-weight="800" text-anchor="middle" letter-spacing="0.5">
    MONTREAL URBAN AGRICULTURE PROGRAM
  </text>
  <text x="550" y="88" fill="#d1fae5" font-size="16" font-weight="600" text-anchor="middle">
    Official Workshop Schedule &amp; Shuttle Transportation Map
  </text>

  <!-- LEFT COLUMN: WORKSHOP SECTIONS -->
  <text x="55" y="146" fill="#0f5132" font-size="19" font-weight="800">WORKSHOP SECTIONS</text>
  <line x1="55" y1="158" x2="545" y2="158" stroke="#10b981" stroke-width="3"/>

  <!-- Section A -->
  <rect x="55" y="176" width="490" height="92" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="1.5" rx="10"/>
  <rect x="55" y="176" width="10" height="92" fill="#059669" rx="4"/>
  <text x="82" y="204" fill="#065f46" font-size="18" font-weight="800">Section A: Vegetable Growing Basics</text>
  <text x="82" y="230" fill="#1e293b" font-size="14" font-weight="600">Location: Greenhouse 1 (North Wing)</text>
  <text x="82" y="252" fill="#334155" font-size="14">Schedule: Saturday, 9:00 AM – 11:00 AM</text>

  <!-- Section B -->
  <rect x="55" y="284" width="490" height="92" fill="#fefce8" stroke="#fcd34d" stroke-width="1.5" rx="10"/>
  <rect x="55" y="284" width="10" height="92" fill="#d97706" rx="4"/>
  <text x="82" y="312" fill="#92400e" font-size="18" font-weight="800">Section B: Free-Range Chicken Farms</text>
  <text x="82" y="338" fill="#1e293b" font-size="14" font-weight="600">Location: Coop Yard (East Meadow)</text>
  <text x="82" y="360" fill="#334155" font-size="14">Schedule: Saturday, 11:30 AM – 1:30 PM</text>

  <!-- Section C -->
  <rect x="55" y="392" width="490" height="92" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.5" rx="10"/>
  <rect x="55" y="392" width="10" height="92" fill="#2563eb" rx="4"/>
  <text x="82" y="420" fill="#1e40af" font-size="18" font-weight="800">Section C: Beehive Maintenance</text>
  <text x="82" y="446" fill="#1e293b" font-size="14" font-weight="600">Location: Apiary Zone (South Orchard)</text>
  <text x="82" y="468" fill="#334155" font-size="14">Schedule: Saturday, 2:30 PM – 4:30 PM</text>

  <!-- Transportation Info Box -->
  <rect x="55" y="504" width="490" height="128" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.5" rx="10"/>
  <text x="76" y="532" fill="#0f172a" font-size="16" font-weight="800">TRANSPORTATION &amp; PARKING</text>
  <text x="76" y="558" fill="#334155" font-size="13.5">• Arriving by car: park in Main Visitor Lot (Gate 3).</text>
  <text x="76" y="582" fill="#334155" font-size="13.5">• Free shuttle departs every 20 min starting at 8:30 AM.</text>
  <text x="76" y="606" fill="#334155" font-size="13.5">• Return shuttle (Apiary Zone → Lot): 4:30 PM – 5:30 PM.</text>

  <!-- RIGHT COLUMN: CAMPUS & SHUTTLE MAP -->
  <text x="585" y="146" fill="#0f5132" font-size="19" font-weight="800">SITE &amp; SHUTTLE MAP</text>
  <line x1="585" y1="158" x2="1045" y2="158" stroke="#10b981" stroke-width="3"/>

  <rect x="585" y="176" width="460" height="456" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" rx="12"/>

  <!-- North Wing / Greenhouse 1 -->
  <rect x="705" y="210" width="220" height="78" fill="#d1fae5" stroke="#059669" stroke-width="2" rx="10"/>
  <text x="815" y="242" fill="#065f46" font-size="16" font-weight="800" text-anchor="middle">Greenhouse 1</text>
  <text x="815" y="264" fill="#047857" font-size="13" font-weight="600" text-anchor="middle">(North Wing • 9:00–11:00 AM)</text>

  <!-- East Meadow / Coop Yard -->
  <rect x="795" y="346" width="220" height="78" fill="#fef3c7" stroke="#d97706" stroke-width="2" rx="10"/>
  <text x="905" y="378" fill="#92400e" font-size="16" font-weight="800" text-anchor="middle">Coop Yard</text>
  <text x="905" y="400" fill="#b45309" font-size="13" font-weight="600" text-anchor="middle">(East Meadow • 11:30–1:30 PM)</text>

  <!-- South Orchard / Apiary Zone -->
  <rect x="705" y="482" width="220" height="78" fill="#dbeafe" stroke="#2563eb" stroke-width="2" rx="10"/>
  <text x="815" y="514" fill="#1e40af" font-size="16" font-weight="800" text-anchor="middle">Apiary Zone</text>
  <text x="815" y="536" fill="#1d4ed8" font-size="13" font-weight="600" text-anchor="middle">(South Orchard • 2:30–4:30 PM)</text>

  <!-- Main Visitor Lot Gate 3 -->
  <rect x="605" y="346" width="142" height="90" fill="#e2e8f0" stroke="#334155" stroke-width="2" rx="10"/>
  <text x="676" y="376" fill="#0f172a" font-size="14" font-weight="800" text-anchor="middle">Main Visitor</text>
  <text x="676" y="396" fill="#0f172a" font-size="14" font-weight="800" text-anchor="middle">Lot (Gate 3)</text>
  <text x="676" y="420" fill="#475569" font-size="11.5" font-weight="700" text-anchor="middle">Shuttle Stop</text>

  <!-- Shuttle dashed loop routes -->
  <path d="M 676 346 L 676 249 L 705 249" fill="none" stroke="#0f5132" stroke-width="3" stroke-dasharray="7 5"/>
  <path d="M 925 249 L 945 249 L 945 346" fill="none" stroke="#0f5132" stroke-width="3" stroke-dasharray="7 5"/>
  <path d="M 945 424 L 945 521 L 925 521" fill="none" stroke="#0f5132" stroke-width="3" stroke-dasharray="7 5"/>
  <path d="M 705 521 L 676 521 L 676 436" fill="none" stroke="#2563eb" stroke-width="3" stroke-dasharray="7 5"/>

  <!-- Legend -->
  <line x1="615" y1="600" x2="660" y2="600" stroke="#0f5132" stroke-width="3" stroke-dasharray="7 5"/>
  <text x="670" y="604" fill="#1e293b" font-size="12" font-weight="600">Free Shuttle (every 20 min from 8:30 AM)</text>
  <line x1="910" y1="600" x2="940" y2="600" stroke="#2563eb" stroke-width="3" stroke-dasharray="7 5"/>
  <text x="948" y="604" fill="#1e40af" font-size="12" font-weight="600">Return 4:30 PM</text>

  <!-- Compass N -->
  <circle cx="1008" cy="212" r="18" fill="#ffffff" stroke="#64748b" stroke-width="1.5"/>
  <text x="1008" y="217" fill="#0f172a" font-size="13" font-weight="800" text-anchor="middle">N</text>
</svg>`;

const sp = `images/${QID}_clean_diagram_${Date.now()}.svg`;
const { error: upErr } = await sb.storage
  .from("exam-media")
  .upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
if (upErr) { console.error("UPLOAD ERR:", upErr.message); process.exit(1); }

const url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
const newContent = { ...(row.content || {}), image_url: url };
const { error: dbErr } = await sb.from("exam_questions").update({ content: newContent }).eq("id", QID);
if (dbErr) { console.error("DB ERR:", dbErr.message); process.exit(1); }

console.log("UPLOADED crisp vector R2 diagram!\nURL:", url);
