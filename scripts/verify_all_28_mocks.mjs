import fs from "fs";
import path from "path";
const dir = path.join("data", "celpip-mocks");
const issues = [];
const badTextRe = /The correct option is:|Show Answer|Reset Test|Answer key|Practice Test [AB]\s*-/i;
const rCount = [11, 8, 9, 10];
const lCount = [8, 5, 6, 5, 8, 6];

for (let i = 1; i <= 28; i++) {
  const tag = `M${String(i).padStart(2, "0")}`;
  const d = JSON.parse(fs.readFileSync(path.join(dir, `mock-${String(i).padStart(2, "0")}.json`), "utf8"));
  if (JSON.stringify(d).includes("packTcy")) issues.push(`${tag}: contains packTcy`);
  (d.reading || []).forEach((p, idx) => {
    const qs = p.items || p.questions || p.mcq_items || [];
    if (qs.length !== rCount[idx]) issues.push(`${tag} R${idx+1}: qs=${qs.length}/${rCount[idx]}`);
    const txt = `${p.passage_text||""}\n${p.inline_cloze_text||""}`;
    if (badTextRe.test(txt)) issues.push(`${tag} R${idx+1}: raw scraped text leftover`);
    if (idx === 1 && !p.image_url) issues.push(`${tag} R2: missing image_url`);
    if (idx === 1 && qs.some((q) => /Jackson|Electric Car/i.test(q.question_text || q.stem || q.prompt || "")) && !/Electric/i.test(p.title || "")) {
      issues.push(`${tag} R2: stale Jackson/Electric text`);
    }
  });
  (d.listening || []).forEach((p, idx) => {
    const qs = p.items || p.questions || p.mcq_items || [];
    if (qs.length !== lCount[idx]) issues.push(`${tag} L${idx+1}: qs=${qs.length}/${lCount[idx]}`);
    if (!p.audio_url && !p.video_url && !(Array.isArray(p.audio_segments) && p.audio_segments.length)) issues.push(`${tag} L${idx+1}: missing media`);
  });
  (d.speaking || []).forEach((p, idx) => {
    if (!String(p.prompt_text || p.prompt || "").trim()) issues.push(`${tag} S${idx+1}: empty prompt`);
    if ([2, 3, 7].includes(idx) && !p.image_url) issues.push(`${tag} S${idx+1}: missing image_url`);
    if (idx === 4 && ([...(p.compare_options || []), p.compare_counter_option].filter((o) => o?.image_url).length < 3)) issues.push(`${tag} S5: missing option photo(s)`);
  });
  (d.writing || []).forEach((p, idx) => {
    if (!String(p.prompt_text || p.prompt || "").trim()) issues.push(`${tag} W${idx+1}: empty prompt`);
  });
}
console.log(issues.length ? `Found ${issues.length} issue(s):\n` + issues.map((x) => " - " + x).join("\n") : "ALL 28 MOCKS x 4 SKILLS: 100% CLEAN (0 issues)!");
