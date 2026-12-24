import fs from "fs";
import path from "path";

function findFile(dir, name) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const hit = findFile(full, name);
      if (hit) return hit;
    } else if (ent.name.toLowerCase() === name.toLowerCase()) return full;
  }
  return null;
}

const file = findFile(path.join(process.cwd(), "data"), "set-04-b.json");
if (!file) { console.log("set-04-b.json not found"); process.exit(1); }
const raw = JSON.parse(fs.readFileSync(file, "utf8"));

const hits = [];
const walk = (node) => {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  const tc = String(node.task_code || node.taskCode || node.id || "").toLowerCase();
  const t = String(node.title || node.task_title || "");
  if (tc.includes("s5") || /comparing\s+and\s+persuading|task\s*5/i.test(t) || Array.isArray(node.compare_options)) {
    if (node.title || node.prompt || node.prompt_text) hits.push(node);
  }
  Object.values(node).forEach(walk);
};
walk(raw);
console.log("FILE:", file);
console.log(JSON.stringify(hits[0] || {}, null, 2));
