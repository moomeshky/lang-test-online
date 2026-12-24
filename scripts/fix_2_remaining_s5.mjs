import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

{
  const { data: r } = await sb.from("exam_questions").select("id, content").eq("task_code", "celpip_s5").eq("question_number", "#CR-3947").single();
  if (r) {
    const c = JSON.parse(JSON.stringify(r.content));
    c.compare_options[0].specs = (c.compare_options[0].specs || []).map((x) =>
      String(x).replace(/play with a\s*$/i, "play with a band")
    );
    await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
    console.log("FIXED #CR-3947 Saxophone!");
  }
}

{
  const { data: r } = await sb.from("exam_questions").select("id, content").eq("task_code", "celpip_s5").eq("question_number", "#CR-5181").single();
  if (r) {
    const c = JSON.parse(JSON.stringify(r.content));
    c.compare_options[1].specs = (c.compare_options[1].specs || []).flatMap((x) =>
      String(x).includes("Season length:") && String(x).includes("Go every weekend")
        ? ["Go every weekend", "Season length: 6 months"]
        : [x]
    );
    await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
    console.log("FIXED #CR-5181 Weekend Ski Trips!");
  }
}
