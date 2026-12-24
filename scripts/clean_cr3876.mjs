import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// Check data/celpip-mocks for the exact original #CR-3876 C option
let origC = null;
const mockDir = path.join(process.cwd(), "data", "celpip-mocks");
for (const f of fs.readdirSync(mockDir).filter((x) => /^set-.*\.json$/i.test(x))) {
  const txt = fs.readFileSync(path.join(mockDir, f), "utf8");
  if (!/urban grocery|hair salon/i.test(txt)) continue;
  const raw = JSON.parse(txt);
  const walk = (n) => {
    if (origC || !n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.section === "celpip_s_task5" && n.compare_counter_option) {
      origC = n.compare_counter_option;
      console.log("Found original C in", f, "->", origC);
      return;
    }
    Object.values(n).forEach(walk);
  };
  walk(raw);
}

const { data: row, error } = await sb
  .from("exam_questions")
  .select("id, content")
  .eq("task_code", "celpip_s5")
  .eq("question_number", "#CR-3876")
  .single();
if (error || !row) { console.error("Not found:", error?.message); process.exit(1); }

const c = JSON.parse(JSON.stringify(row.content));

// Clean B: move $45 from title into bullets
if (c.compare_options?.[1]) {
  c.compare_options[1] = {
    ...c.compare_options[1],
    name: "Top Style Hair Salon Gift Card",
    title: "Top Style Hair Salon Gift Card",
    price: "",
    specs: [
      "costs $45",
      "Haircut",
      "can be used at any location in the city",
      "can be used for buying shampoo and conditioner",
    ],
  };
  c.compare_options[1].bullets = c.compare_options[1].specs;
}

// Clean C: use original specs from set-*.json if found
if (c.compare_counter_option && origC) {
  const specs = Array.isArray(origC.specs) && origC.specs.length ? origC.specs : [];
  c.compare_counter_option = {
    ...c.compare_counter_option,
    name: origC.name || origC.title || "Alternative Gift Card",
    title: origC.name || origC.title || "Alternative Gift Card",
    badge: origC.badge || "Your Co-worker's Choice",
    price: "",
    specs: specs.length ? specs : c.compare_counter_option.specs,
  };
  c.compare_counter_option.bullets = c.compare_counter_option.specs;
}

const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", row.id);
if (uErr) console.error("UPDATE ERR:", uErr.message);
else console.log("CLEANED #CR-3876 B & C!", { foundOrigC: Boolean(origC) });
