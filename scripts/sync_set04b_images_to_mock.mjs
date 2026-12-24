import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const { data: row, error } = await sb
  .from("exam_questions")
  .select("content")
  .eq("id", "celpip_s5_set04b_glasses")
  .single();
if (error || !row) { console.error("Row not found:", error?.message); process.exit(1); }

const imgA = row.content?.compare_options?.[0]?.image_url;
const imgB = row.content?.compare_options?.[1]?.image_url;
const imgC = row.content?.compare_counter_option?.image_url;
if (!imgA || !imgB || !imgC) { console.error("Missing one or more uploaded URLs:", { imgA, imgB, imgC }); process.exit(1); }

const file = path.join(process.cwd(), "data", "celpip-mocks", "set-04-b.json");
const raw = JSON.parse(fs.readFileSync(file, "utf8"));

let updated = false;
const walk = (node) => {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (node.section === "celpip_s_task5" && Array.isArray(node.compare_options)) {
    node.image_url = imgA;
    node.compare_options[0].image_url = imgA;
    if (node.compare_options[1]) node.compare_options[1].image_url = imgB;
    if (node.compare_counter_option) node.compare_counter_option.image_url = imgC;
    updated = true;
    return;
  }
  Object.values(node).forEach(walk);
};
walk(raw);

if (!updated) { console.error("S5 section not found in set-04-b.json"); process.exit(1); }
fs.writeFileSync(file, JSON.stringify(raw, null, 2) + "\n", "utf8");
console.log("SYNCED set-04-b.json with live Supabase URLs:\n", { imgA, imgB, imgC });
