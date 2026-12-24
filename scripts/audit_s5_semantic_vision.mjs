import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY"); process.exit(1); }

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

const parseOrderNum = (v) => {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : 999999;
};
const srcType = (q) => {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  return q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || "")) ? "recall" : "official";
};

async function fetchImageInline(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
    const buf = Buffer.from(await res.arrayBuffer());
    return { mimeType: ct, data: buf.toString("base64") };
  } catch {
    return null;
  }
}

async function auditCard(rowIdx, row, slot, card, siblings) {
  const name = String(card?.name || card?.title || "").trim();
  const specs = Array.isArray(card?.specs) ? card.specs.map(String) : [];
  const img = await fetchImageInline(card?.image_url);
  if (!img) {
    return { status: "FLAG", reason: "IMAGE_LOAD_FAILED", detail: card?.image_url || "missing URL" };
  }

  const prompt = `Audit this CELPIP Speaking Task 5 card.
Question: ${row.title}
Card Slot: ${slot} | Card Name: "${name}"
Card Bullets (${specs.length}): ${JSON.stringify(specs)}
Other cards in same question: ${JSON.stringify(siblings)}

Check strictly:
1) Are the bullets semantically clean, belong ONLY to this card (not swapped or merged from another card), and free of instructions like "Convince your friend"?
2) Does the attached image reasonably match the Card Name and Bullets?
3) Are there at least 3 useful bullets?

Return ONLY valid JSON:
{"ok":true|false,"bullet_issue":"","image_issue":"","severity":"ok|warn|bad"}`;

  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inlineData: img }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.0, maxOutputTokens: 200 },
        }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const j = JSON.parse(txt.replace(/```json|```/g, "").trim());
      if (typeof j.ok === "boolean") {
        return {
          status: j.ok ? "OK" : "FLAG",
          severity: j.severity || (j.ok ? "ok" : "bad"),
          reason: [j.bullet_issue, j.image_issue].filter(Boolean).join(" | "),
        };
      }
    } catch {}
  }
  return { status: "SKIP", severity: "skip", reason: "Gemini timeout/error" };
}

const { data } = await sb
  .from("exam_questions")
  .select("id, question_number, title, is_prediction, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");

const sorted = (data || []).sort((a, b) => {
  const ae = srcType(a) !== "official" ? 1 : 0;
  const be = srcType(b) !== "official" ? 1 : 0;
  if (ae !== be) return ae - be;
  const an = parseOrderNum(a.question_number), bn = parseOrderNum(b.question_number);
  if (an !== bn) return an - bn;
  return String(a.id || "").localeCompare(String(b.id || ""));
});

const issues = [];
let checked = 0, skipped = 0;

for (let i = 0; i < sorted.length; i++) {
  const row = sorted[i];
  const a = row.content?.compare_options?.[0];
  const b = row.content?.compare_options?.[1];
  const c = row.content?.compare_counter_option;
  const entries = [
    ["A", a, [b?.name, c?.name].filter(Boolean)],
    ["B", b, [a?.name, c?.name].filter(Boolean)],
    ["C", c, [a?.name, b?.name].filter(Boolean)],
  ];
  for (const [slot, card, sibs] of entries) {
    if (!card) continue;
    checked++;
    const r = await auditCard(i + 1, row, slot, card, sibs);
    if (r.status === "SKIP") skipped++;
    if (r.status === "FLAG") {
      const item = {
        idx: i + 1,
        num: row.question_number || row.id,
        id: row.id,
        slot,
        name: String(card.name || card.title || "").slice(0, 35),
        severity: r.severity || "bad",
        issue: r.reason || r.detail,
      };
      issues.push(item);
      console.log(`[#${item.idx} ${item.num} ${item.slot}] (${item.severity}) ${item.name} -> ${item.issue}`);
    }
    await new Promise((res) => setTimeout(res, 250));
  }
}

fs.writeFileSync("scripts/s5_audit_report.json", JSON.stringify({ checked, skipped, issues }, null, 2), "utf8");
console.log(`\nDONE. Checked=${checked} cards, Flagged=${issues.length}, Skipped=${skipped}`);
console.log("Saved full report to scripts/s5_audit_report.json");
