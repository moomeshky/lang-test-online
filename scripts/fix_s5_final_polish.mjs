import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

async function patchByNum(qnum, fn, label) {
  const { data: r, error } = await sb.from("exam_questions").select("id, content").eq("task_code", "celpip_s5").eq("question_number", qnum).single();
  if (error || !r) { console.error("MISS", qnum); return; }
  const c = JSON.parse(JSON.stringify(r.content || {}));
  fn(c);
  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
  if (uErr) console.error("ERR", qnum, uErr.message);
  else console.log(`FIXED ${qnum} — ${label}`);
}

await patchByNum("#CR-3876", (c) => {
  const s = ["costs $50", "usable at many popular retail stores", "no expiry date"];
  c.compare_counter_option = { ...c.compare_counter_option, specs: s, bullets: s };
}, "replaced placeholder instruction bullets on C");

await patchByNum("#CR-4906", (c) => {
  if (c.compare_counter_option) {
    c.compare_counter_option.name = "Classic Patio Canopy Swing";
    c.compare_counter_option.title = "Classic Patio Canopy Swing";
  }
}, "fixed RV typo on patio canopy swing card");

await patchByNum("#CR-5200", (c) => {
  if (c.compare_options?.[0]) {
    const s = ["Cost: $120", "Two people", "Duration: 4 hours"];
    c.compare_options[0] = { ...c.compare_options[0], specs: s, bullets: s };
  }
  if (c.compare_options?.[1]) {
    c.compare_options[1].specs = (c.compare_options[1].specs || []).flatMap((x) =>
      /Location:\s*local college\s+Duration/i.test(String(x)) ? ["Location: local college", "Duration: 2 hours"] : [x]
    );
    c.compare_options[1].bullets = c.compare_options[1].specs;
  }
}, "cleaned split Duration bullets");

await patchByNum("#CR-5195", (c) => {
  const clean = (arr) =>
    (arr || []).flatMap((x) => {
      const t = String(x);
      if (/Free hotdog Game takes 2\./i.test(t)) return ["Free hotdog", "Game takes 2.5 hours"];
      if (/5 hours Seats in last row/i.test(t)) return ["Seats in last row"];
      if (/Free beer Match takes/i.test(t)) return ["Free beer", "Match takes 2 hours"];
      if (/Free pizza Game takes 1\./i.test(t)) return ["Free pizza", "Game takes 1.5 hours"];
      if (/5 hours No seats/i.test(t)) return ["No seats (standing room)"];
      return [t];
    });
  if (c.compare_options?.[0]) { c.compare_options[0].specs = clean(c.compare_options[0].specs); c.compare_options[0].bullets = c.compare_options[0].specs; }
  if (c.compare_options?.[1]) { c.compare_options[1].specs = clean(c.compare_options[1].specs); c.compare_options[1].bullets = c.compare_options[1].specs; }
  if (c.compare_counter_option) { c.compare_counter_option.specs = clean(c.compare_counter_option.specs); c.compare_counter_option.bullets = c.compare_counter_option.specs; }
}, "cleaned merged decimal/duration bullets");

await patchByNum("#CR-5168", (c) => {
  if (c.compare_counter_option) {
    const s = (c.compare_counter_option.specs || []).filter((x) => !/^benefits:\s*$/i.test(String(x).trim()));
    c.compare_counter_option.specs = s.map((x) =>
      /free ice cream for family/i.test(String(x)) ? "Benefits: free ice cream for family" : x
    );
    c.compare_counter_option.bullets = c.compare_counter_option.specs;
  }
}, "joined trailing Benefits label");
