import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, question_number, title, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

// 1) Fix S5 #9 (#CR-3664) verbatim matching official image_fb54a5.jpg
const q9 = rows.find((r) => r.id === "crawler_3dfbccfceac11881" || r.question_number === "#CR-3664");
if (q9) {
  const c = { ...(q9.content || {}) };
  const opts = [...(c.compare_options || [])];
  if (opts[1]) {
    opts[1] = {
      ...opts[1],
      price: "",
      specs: [
        "teaches children basic music symbols and rhythm",
        "offers basic lessons for guitar, flute, and piano based on their preferences",
        "practice simple songs together",
        "$150 for 10 days",
      ],
    };
  }
  c.compare_options = opts;
  if (c.compare_counter_option) {
    c.compare_counter_option = {
      ...c.compare_counter_option,
      name: "Track and Field Camp",
      title: "Track and Field Camp",
      badge: "Your Niece's Choice",
      price: "",
      specs: [
        "learn about healthy living and safe exercise techniques",
        "helps children stay in shape during the holiday",
        "$20 per three-hour day, for a maximum of 8 days",
        "choose which days you want to attend",
      ],
    };
    c.compare_counter_option.bullets = c.compare_counter_option.specs;
  }
  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", q9.id);
  if (uErr) console.error("FIX #9 ERR:", uErr.message);
  else console.log("FIXED S5 #9 (#CR-3664) Music Camp & Track and Field Camp verbatim!");
}

// 2) Scan ALL other S5 rows for merged/swapped specs
console.log("\n=== Scanning ALL S5 rows for merged/swapped bullets ===");
const suspects = [];
for (const r of rows) {
  if (r.id === "crawler_3dfbccfceac11881") continue;
  const a = r.content?.compare_options?.[0];
  const b = r.content?.compare_options?.[1];
  const c = r.content?.compare_counter_option;
  const cards = [
    ["A", a, b?.name || b?.title],
    ["B", b, c?.name || c?.title],
    ["C", c, ""],
  ];
  for (const [slot, card, nextName] of cards) {
    if (!card) continue;
    const specs = Array.isArray(card.specs) ? card.specs.map(String) : [];
    const blob = specs.join(" ").toLowerCase();
    const nn = String(nextName || "").toLowerCase().trim();
    const hasNextName = nn.length >= 6 && blob.includes(nn);
    if (specs.length >= 6 || hasNextName) {
      suspects.push({
        num: r.question_number || r.id,
        slot,
        specsCount: specs.length,
        hasNextName,
        name: String(card.name || "").slice(0, 30),
        reason: hasNextName ? `contains "${nextName}"` : `${specs.length} bullets`,
      });
    }
  }
}
console.log(`Found ${suspects.length} suspect card(s):`);
if (suspects.length) console.table(suspects);
