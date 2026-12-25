import fs from "fs";
import path from "path";

const dir = path.join("data", "celpip-mocks");
const issues = [];
const badTextRe = /The correct option is:|Show Answer|Reset Test|Answer key|Practice Test [AB]\s*-/i;
const rCount = [11, 8, 9, 10];
const lCount = [8, 5, 6, 5, 8, 6];
const clozeRanges = { 0: [7, 11], 1: [1, 5], 3: [6, 10] };

for (let i = 1; i <= 28; i++) {
  const tag = `M${String(i).padStart(2, "0")}`;
  const d = JSON.parse(fs.readFileSync(path.join(dir, `mock-${String(i).padStart(2, "0")}.json`), "utf8"));
  if (JSON.stringify(d).includes("packTcy")) issues.push(`${tag}: contains packTcy`);

  // Reading
  (d.reading || []).forEach((p, idx) => {
    const qs = p.items || p.questions || p.mcq_items || [];
    const exp = rCount[idx];
    if (qs.length !== exp) issues.push(`${tag} R${idx+1}: qs=${qs.length}/${exp}`);
    const optN = idx === 2 ? 5 : 4;
    if (/To:|@/.test(String(p.title || ""))) issues.push(`${tag} R${idx+1}: dirty title "${p.title}"`);
    const txt = `${p.passage_text||""}\n${p.inline_cloze_text||""}`;
    if (badTextRe.test(txt)) issues.push(`${tag} R${idx+1}: raw scraped text`);
    if (/\[\[\s*\[\[|\]\]\s*\]\]/.test(p.inline_cloze_text || "")) issues.push(`${tag} R${idx+1}: nested [[ ]]`);

    if (clozeRanges[idx]) {
      const [lo, hi] = clozeRanges[idx];
      const cl = String(p.inline_cloze_text || "");
      const miss = [];
      for (let n = lo; n <= hi; n++) if (!cl.includes(`[[BLANK:${n}]]`)) miss.push(n);
      if (miss.length) issues.push(`${tag} R${idx+1}: missing [[BLANK:${miss.join(",")}]]`);
    }

    qs.forEach((q, qi) => {
      const qn = qi + 1;
      const opts = q.options || [];
      if (idx !== 2 && opts.length !== optN) issues.push(`${tag} R${idx+1} Q${qn}: opts=${opts.length}`);
      if (opts.some((o) => !String(o || "").trim())) issues.push(`${tag} R${idx+1} Q${qn}: empty option`);
      const isComp = (idx === 0 && qn <= 6) || (idx === 1 && qn >= 6) || (idx === 3 && qn <= 5);
      const stem = String(q.question_text || q.prompt || q.stem || "").trim();
      if (isComp && (!stem || /^question\s*\d+$/i.test(stem))) issues.push(`${tag} R${idx+1} Q${qn}: placeholder stem "${stem}"`);
    });
  });

  // Listening
  (d.listening || []).forEach((p, idx) => {
    const qs = p.items || p.questions || p.mcq_items || [];
    if (qs.length !== lCount[idx]) issues.push(`${tag} L${idx+1}: qs=${qs.length}/${lCount[idx]}`);
    qs.forEach((q, qi) => {
      const opts = q.options || [];
      if (opts.length !== 4) issues.push(`${tag} L${idx+1} Q${qi+1}: opts=${opts.length}`);
      if (opts.some((o) => !String(o || "").trim())) issues.push(`${tag} L${idx+1} Q${qi+1}: empty option`);
    });
  });

  // Speaking
  (d.speaking || []).forEach((p, idx) => {
    if (!String(p.prompt_text || p.prompt || "").trim()) issues.push(`${tag} S${idx+1}: empty prompt`);
    if ([2, 3, 7].includes(idx) && !p.image_url) issues.push(`${tag} S${idx+1}: missing image`);
    if (idx === 4) {
      const opts = [...(p.compare_options || []), p.compare_counter_option].filter(Boolean);
      if (opts.length < 3) issues.push(`${tag} S5: opts=${opts.length}/3`);
      opts.forEach((o, oi) => {
        if (!o?.image_url) issues.push(`${tag} S5 opt${oi+1}: missing image`);
        if (!Array.isArray(o?.specs) || o.specs.length < 3) issues.push(`${tag} S5 opt${oi+1}: specs=${(o?.specs||[]).length}`);
      });
    }
  });

  // Writing
  (d.writing || []).forEach((p, idx) => {
    if (!String(p.prompt_text || p.prompt || "").trim()) issues.push(`${tag} W${idx+1}: empty prompt`);
    if (idx === 0 && (!Array.isArray(p.email_bullets) || p.email_bullets.length < 3)) issues.push(`${tag} W1: email_bullets=${(p.email_bullets||[]).length}`);
    if (idx === 1 && (!Array.isArray(p.survey_options) || p.survey_options.length < 2)) issues.push(`${tag} W2: survey_options=${(p.survey_options||[]).length}`);
  });
}

console.log(`DEEP AUDIT COMPLETE — ${issues.length} issue(s) across 28 mocks x 4 skills (560 tasks):`);
issues.forEach((x) => console.log(" -", x));
