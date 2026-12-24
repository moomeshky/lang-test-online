import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const DELETE_STUBS = process.argv.includes("--delete-stubs");
const PUBLISH_READY_CELPIP = process.argv.includes("--publish-ready-celpip");
const COMPLETE_RL = process.argv.includes("--complete-rl");

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const geminiKey = process.env.GEMINI_API_KEY;
const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

const report = JSON.parse(fs.readFileSync("scripts/quarantine_report.json", "utf8"));

if (!DELETE_STUBS && !PUBLISH_READY_CELPIP && !COMPLETE_RL) {
  console.log("Usage:");
  console.log("  node --env-file=.env.local scripts/auto_complete_quarantine.mjs --delete-stubs [--apply]");
  console.log("  node --env-file=.env.local scripts/auto_complete_quarantine.mjs --publish-ready-celpip [--apply]");
  console.log("  node --env-file=.env.local scripts/auto_complete_quarantine.mjs --complete-rl [--apply]");
  process.exit(0);
}

// 1) Bulk-delete EMPTY_STUB rows
if (DELETE_STUBS) {
  const ids = report.emptyStubIds || [];
  console.log(`EMPTY_STUB count: ${ids.length} (mode=${APPLY ? "APPLY" : "DRY-RUN"})`);
  if (APPLY && ids.length) {
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const { error } = await sb.from("exam_questions").delete().in("id", chunk);
      if (error) console.error("DELETE ERR:", error.message);
      else console.log(`  Deleted batch ${i + 1}-${i + chunk.length}`);
    }
  }
}

// 2) Publish READY CELPIP S/W rows (skips TCF/TEF/PTE & crawler_l_* stubs)
if (PUBLISH_READY_CELPIP) {
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const targets = (report.ready || []).filter(
    (r) => /^celpip_(?:s|w)\d$/.test(r.task) && String(r.id).startsWith("studio_")
  );
  const targetIds = targets.map((t) => t.id);

  const { data: pubRows } = await sb
    .from("exam_questions")
    .select("id, task_code, title, content")
    .eq("status", "published")
    .or("task_code.like.celpip_s%,task_code.like.celpip_w%");

  const { data: candRows } = targetIds.length
    ? await sb.from("exam_questions").select("id, task_code, title, content").in("id", targetIds)
    : { data: [] };

  const seenTitlesByTask = new Map();
  const seenPromptsByTask = new Map();
  const markSeen = (tc, title, prompt) => {
    if (!seenTitlesByTask.has(tc)) seenTitlesByTask.set(tc, new Set());
    if (!seenPromptsByTask.has(tc)) seenPromptsByTask.set(tc, new Set());
    const nt = norm(title);
    const np = norm(prompt).slice(0, 60);
    if (nt.length >= 6) seenTitlesByTask.get(tc).add(nt);
    if (np.length >= 25) seenPromptsByTask.get(tc).add(np);
  };

  for (const r of pubRows || []) {
    markSeen(r.task_code, r.title, r.content?.prompt_text || r.content?.prompt || "");
  }

  const uniqueIds = [];
  const dupes = [];
  for (const r of candRows || []) {
    const tc = r.task_code;
    const nt = norm(r.title);
    const np = norm(r.content?.prompt_text || r.content?.prompt || "").slice(0, 60);
    const tSet = seenTitlesByTask.get(tc) || new Set();
    const pSet = seenPromptsByTask.get(tc) || new Set();
    if ((nt.length >= 6 && tSet.has(nt)) || (np.length >= 25 && pSet.has(np))) {
      dupes.push({ id: r.id, task: tc, title: r.title });
      continue;
    }
    markSeen(tc, r.title, r.content?.prompt_text || r.content?.prompt || "");
    uniqueIds.push(r.id);
  }

  console.log(`READY candidates: ${candRows?.length || 0} | Unique to publish: ${uniqueIds.length} | Skipped duplicates: ${dupes.length} (mode=${APPLY ? "APPLY" : "DRY-RUN"})`);
  if (dupes.length) {
    console.log("Duplicates skipped:");
    dupes.forEach((d) => console.log(`  [${d.task}] ${d.id} — "${d.title}"`));
  }
  if (APPLY && uniqueIds.length) {
    for (let i = 0; i < uniqueIds.length; i += 50) {
      const chunk = uniqueIds.slice(i, i + 50);
      const { error } = await sb
        .from("exam_questions")
        .update({ status: "published", curation_tier: "Standard", audit_notes: "Auto-gated READY (deduped) & published" })
        .in("id", chunk);
      if (error) console.error("PUB ERR:", error.message);
      else console.log(`  Published batch ${i + 1}-${i + chunk.length}`);
    }
  }
}

// 3) Auto-complete missing mcq_items & inline_cloze_text on NEEDS_FIX Reading/Listening rows
if (COMPLETE_RL) {
  if (!geminiKey) { console.error("Missing GEMINI_API_KEY"); process.exit(1); }
  const rlTargets = (report.needsFix || []).filter((r) => /^celpip_(?:r|l)\d$/.test(r.task));
  console.log(`NEEDS_FIX CELPIP R/L rows to auto-complete: ${rlTargets.length} (mode=${APPLY ? "APPLY" : "DRY-RUN"})`);

  for (const item of rlTargets) {
    const { data: row } = await sb.from("exam_questions").select("id, task_code, title, content").eq("id", item.id).single();
    if (!row) continue;
    const c = { ...(row.content || {}) };
    const needCloze = ["celpip_r1", "celpip_r2"].includes(row.task_code) && !c.inline_cloze_text && !c.document_2;
    const sourceText = c.transcript || c.audio_script || c.passage_text || c.passage || c.prompt_text || "";
    if (sourceText.length < 100) { console.log(`  SKIP (short text): ${row.id}`); continue; }

    const numQ = row.task_code.startsWith("celpip_r") ? 8 : 6;
    const prompt = `Create valid CELPIP ${row.task_code.toUpperCase()} exam questions strictly based on this passage/transcript.
Return ONLY valid JSON:
{
  "mcq_items": [
    {"id":"q1","prompt":"...","options":["...","...","...","..."],"correct_index":0,"explanation_fa":"..."}
  ]${needCloze ? ',\n  "inline_cloze_text": "Subject: ...\\nTo: ...\\nFrom: ...\\nHi ..., [1] ... [2] ... (short reply email with 3 blanks)"' : ""}
}
Rules:
- Generate exactly ${numQ} high-quality MCQ items.
- Every item MUST have exactly 4 plausible English options and correct_index 0..3.
- explanation_fa MUST be 1 concise Persian sentence explaining why the answer is correct.

Title: ${row.title}
Text:
${sourceText.slice(0, 3500)}`;

    let parsed = null;
    for (const model of MODELS) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.25, maxOutputTokens: 2500 },
          }),
        });
        if (!res.ok) continue;
        const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const j = JSON.parse(txt.replace(/```json|```/g, "").trim());
        if (Array.isArray(j?.mcq_items) && j.mcq_items.length >= 4) { parsed = j; break; }
      } catch {}
    }

    if (!parsed) { console.log(`  FAIL Gemini: ${row.id}`); continue; }
    console.log(`  OK [${row.task_code}] ${row.id} -> generated ${parsed.mcq_items.length} MCQs${parsed.inline_cloze_text ? " + inline_cloze_text" : ""}`);

    if (APPLY) {
      c.mcq_items = parsed.mcq_items;
      if (parsed.inline_cloze_text) {
        c.inline_cloze_text = parsed.inline_cloze_text;
        c.document_2 = parsed.inline_cloze_text;
      }
      const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", row.id);
      if (uErr) console.error("  DB ERR", row.id, uErr.message);
      else console.log(`    SAVED ${row.id}`);
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}
