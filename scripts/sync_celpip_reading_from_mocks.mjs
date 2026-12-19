
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const MOCKS_DIR = path.join(ROOT, "data", "celpip-mocks");
const APPLY = process.argv.includes("--apply");

const EXPECTED = { 1: 11, 2: 8, 3: 9, 4: 10 };
const BLANKS = { 1: [7, 8, 9, 10, 11], 2: [1, 2, 3, 4, 5], 3: [], 4: [6, 7, 8, 9, 10] };
const META = {
  1: { code: "celpip_r1", title: "Part 1: Reading Correspondence", dur: 660 },
  2: { code: "celpip_r2", title: "Part 2: Reading to Apply a Diagram", dur: 540 },
  3: { code: "celpip_r3", title: "Part 3: Reading for Information", dur: 600 },
  4: { code: "celpip_r4", title: "Part 4: Reading for Viewpoints", dur: 780 },
};

function loadEnv() {
  const env = { ...process.env };
  const p = path.join(ROOT, ".env.local");
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m && !env[m[1].trim()]) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return env;
}

const norm = (s) =>
  String(s || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const findBlanks = (t) => {
  const s = new Set();
  for (const m of String(t || "").matchAll(/\[\[BLANK:(\d+)\]\]|\[\s*(\d+)\s*_{2,}\s*\]/g)) {
    s.add(Number(m[1] || m[2]));
  }
  return s;
};

const topicFromText = (t = "") =>
  (
    String(t || "").match(/(?:^|\n)\s*Subject:\s*(.+)/i)?.[1] ||
    String(t || "")
      .replace(/^(?:Read the following[\s\S]*?\.\s*|Dear\s+[^,\n]+[,\n]|Hi\s+[^,\n]+[,\n]|Hello\s+[^,\n]+[,\n]|[A-E]\.\s+)/gi, "")
      .split(/(?<=[.!?])\s+/)[0] ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 65);

async function main() {
  const files = fs.readdirSync(MOCKS_DIR).filter((f) => /^set-\d{2}-[ab]\.json$/i.test(f)).sort();
  const records = [];
  const stats = {};

  for (const file of files) {
    const mock = JSON.parse(fs.readFileSync(path.join(MOCKS_DIR, file), "utf-8"));
    const setNum = String(mock.set_number ?? "").padStart(2, "0");
    const variant = String(mock.variant ?? "").toLowerCase();

    for (const part of mock.reading || []) {
      const pNum = Number(part.part_number);
      const meta = META[pNum];
      if (!meta) continue;

      const passage = norm(part.passage_text);
      const doc2 = norm(part.secondary_passage);
      const cloze = norm(part.inline_cloze_text);
      const img = part.image_url?.trim() || null;
      const items = Array.isArray(part.items) ? part.items : [];
      const found = findBlanks(cloze);

      const issues = [];
      if (items.length !== EXPECTED[pNum]) issues.push(`items=${items.length}/${EXPECTED[pNum]}`);
      const badKeys = items.filter((it) => !Array.isArray(it.options) || it.options.length < 2 || !Number.isInteger(it.correct_index) || it.correct_index < 0 || it.correct_index >= it.options.length);
      if (badKeys.length) issues.push(`invalid_keys=${badKeys.length}`);
      const missBlanks = BLANKS[pNum].filter((n) => !found.has(n));
      if (missBlanks.length) issues.push(`missing_blanks=${missBlanks.join(",")}`);
      if (pNum === 2 && !img) issues.push("missing_image_url");
      if (!passage && !cloze) issues.push("empty_text");

      const ok = issues.length === 0;
      const status = ok ? "published" : "quarantined";
      const mcq_items = items.map((it, i) => {
        const opts = (it.options || []).map((o) => String(o ?? "").trim());
        const valid = Number.isInteger(it.correct_index) && it.correct_index >= 0 && it.correct_index < opts.length;
        return {
          id: String(it.id || `r${pNum}-q${i + 1}`),
          prompt: String(it.prompt || `Question ${i + 1}`).trim(),
          options: opts,
          correct_answer: valid ? String(it.correct_index + 1) : "",
          explanation_fa: valid ? `پاسخ صحیح گزینه ${String.fromCharCode(65 + it.correct_index)} بر اساس شواهد مستقیم متن است.` : "نیازمند بررسی دستی.",
        };
      });

      records.push({
        id: `mock_celpip_r${pNum}_set_${setNum}_${variant}`,
        exam_type: "celpip",
        skill: "reading",
        task_code: meta.code,
        task_title: meta.title,
        question_number: `#R${pNum}-M${setNum}${variant.toUpperCase()}`,
        title: topicFromText(passage) || topicFromText(cloze) || `${mock.title || `Mock ${setNum}${variant.toUpperCase()}`} — ${part.title || meta.title}`,
        difficulty: "Medium",
        is_prediction: false,
        status,
        curation_tier: ok ? "Standard" : "Needs Review",
        quality_score: ok ? 100 : Math.max(40, 100 - issues.length * 20),
        audit_notes: ok ? `همگام‌سازی کامل از ${file}` : `قرنطینه (${file}): ${issues.join(" | ")}`,
        prep_seconds: null,
        duration_seconds: part.duration_seconds || meta.dur,
        min_words: null,
        max_words: null,
        content: {
          passage_text: passage,
          ...(doc2 ? { document_2: doc2 } : {}),
          ...(cloze ? { inline_cloze_text: cloze } : {}),
          ...(img ? { image_url: img } : {}),
          mcq_items,
        },
      });

      stats[meta.code] ??= { total: 0, published: 0, quarantined: 0 };
      stats[meta.code].total++;
      stats[meta.code][status]++;
    }
  }

  console.table(stats);
  if (!APPLY) return console.log(`DRY-RUN done (${records.length} rows). Run with --apply to upsert.`);

  const env = loadEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (let i = 0; i < records.length; i += 25) {
    const { error } = await supabase.from("exam_questions").upsert(records.slice(i, i + 25), { onConflict: "id" });
    if (error) throw new Error(error.message);
    console.log(`Upserted ${Math.min(i + 25, records.length)}/${records.length}`);
  }
  console.log("Done!");
}

main().catch((e) => { console.error(e); process.exit(1); });