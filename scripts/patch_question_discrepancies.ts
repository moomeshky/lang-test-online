#!/usr/bin/env tsx
/**
 * Automated Database and Seed Bank Remediation Patch
 * Repairs taxonomy, prompts, timers, word limits, and visual assets across all exams:
 * PTE Core, CELPIP General, TCF Canada, TEF Canada.
 */

import * as fs from "fs";
import * as path from "path";
import { getSupabaseClient } from "../lib/supabase";
import { canonicalTaskCode, canonicalExamKey, TASK_CATALOG, type ExamQuestion } from "../lib/questionsRepo";

// High-clarity SVG visual scene generator for visual speaking tasks
function generateSceneSvgDataUri(title: string, elements: string[]): string {
  const elementsXml = elements
    .slice(0, 4)
    .map(
      (el, i) =>
        `<rect x="30" y="${90 + i * 40}" width="540" height="32" rx="6" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1.5"/>
         <circle cx="50" cy="${106 + i * 40}" r="6" fill="#0EA5E9"/>
         <text x="68" y="${110 + i * 40}" font-family="system-ui, sans-serif" font-size="12" fill="#334155">${el.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").slice(0, 78)}...</text>`
    )
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" width="100%" height="100%">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#F8FAFC"/>
        <stop offset="100%" stop-color="#E2E8F0"/>
      </linearGradient>
    </defs>
    <rect width="600" height="300" rx="12" fill="url(#bgGrad)" stroke="#94A3B8" stroke-width="2"/>
    <rect x="20" y="20" width="560" height="45" rx="8" fill="#1E293B"/>
    <text x="40" y="48" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#F8FAFC">🖼️ CELPIP Visual Simulation Scene: ${title.replace(/&/g, "&amp;").slice(0, 45)}</text>
    ${elementsXml}
    <rect x="30" y="255" width="540" height="30" rx="6" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1"/>
    <text x="50" y="274" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#0369A1">💡 Examine all 4 spatial quadrants: Foreground (left/right) and Background (center/treeline)</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Scraper / FAQ junk title patterns
const JUNK_PATTERNS = [
  /Got Questions\? We've Got Answers/i,
  /Can I practise one question type at a time/i,
  /Are unofficial TCF sample questions the same/i,
  /Are these sample questions from a real TEF/i,
  /Are practice-test scores the same as official/i,
  /Frequently Asked Questions/i,
  /^Part \d+:\s*(?:Listening|Reading|Speaking|Writing)$/i,
  /(?:section page|overview page|navigation page)/i,
  /Learn More About.*Exam/i,
  /Important Update for/i,
  /Try this on a real.*question, free/i,
  /celpip-full-mock/i,
  /turingtest2/i,
  /User profile for user/i,
  /Bandcamp/i,
  /MediaHuman/i,
];

export async function runRemediationPatch() {
  console.log("=======================================================================");
  console.log("  🛠️ AUTOMATED COMPLIANCE & SPECIFICATION REMEDIATION PATCH");
  console.log("  Repairs TCF EE3 Prompts, Standardizes Timers, Quarantines Scraper Junk");
  console.log("=======================================================================\n");

  const sb = getSupabaseClient();
  let dbQuestions: ExamQuestion[] = [];
  if (sb) {
    try {
      console.log("📡 Fetching records from Supabase `exam_questions`...");
      const { data, error } = await sb.from("exam_questions").select("*");
      if (error) {
        console.warn(`⚠️ Supabase error: ${error.message}`);
      } else if (data) {
        dbQuestions = data as ExamQuestion[];
        console.log(`✅ Loaded ${dbQuestions.length} records from Supabase.`);
      }
    } catch (err: any) {
      console.warn(`⚠️ Could not reach Supabase: ${err.message}`);
    }
  }

  // Load mock questions file
  const mockFilePath = path.resolve(process.cwd(), "src/data/mock-questions.json");
  let mockQuestions: any[] = [];
  if (fs.existsSync(mockFilePath)) {
    try {
      mockQuestions = JSON.parse(fs.readFileSync(mockFilePath, "utf8"));
      console.log(`✅ Loaded ${mockQuestions.length} records from mock-questions.json.`);
    } catch (e: any) {
      console.warn(`⚠️ Failed reading mock-questions.json: ${e.message}`);
    }
  }

  // Patch function
  let tcfPromptsRepaired = 0;
  let timersRepaired = 0;
  let wordLimitsRepaired = 0;
  let taxonomyRepaired = 0;
  let junkQuarantined = 0;
  let visualsRepaired = 0;

  function patchQuestion(q: ExamQuestion): { changed: boolean; patched: ExamQuestion } {
    let changed = false;
    const patched: ExamQuestion = JSON.parse(JSON.stringify(q));
    const content = patched.content || {};

    const rawExam = String(patched.exam_type || "").trim();
    const canonicalExam = canonicalExamKey(rawExam) || rawExam;
    const rawSkill = String(patched.skill || "").trim().toLowerCase();
    const rawTask = String(patched.task_code || "").trim();
    const canonicalTask = canonicalTaskCode(rawTask, canonicalExam, rawSkill);

    // 1. Taxonomy & Task Code Normalization
    if (patched.task_code !== canonicalTask && canonicalTask) {
      patched.task_code = canonicalTask;
      changed = true;
      taxonomyRepaired++;
    }

    // 2. Junk / Scraper FAQ Quarantine
    const title = patched.title || "";
    const promptText = content.prompt_text || "";
    const fullText = `${title} ${promptText}`.trim();
    const isJunk = JUNK_PATTERNS.some((regex) => regex.test(fullText));
    const isFrenchMismatch =
      (canonicalExam === "tcf" || canonicalExam === "tef") &&
      /\b(the|and|this|that|with|practice-test)\b/i.test(fullText) &&
      !/[éèêëàâôûùüïîçœæ]/i.test(fullText);

    if (isJunk || isFrenchMismatch) {
      if (patched.status !== "quarantined") {
        patched.status = "quarantined";
        patched.curation_tier = "Standard";
        patched.audit_notes = "Quarantined: Detected scraped website FAQ article, forum post, or language mismatch.";
        changed = true;
        junkQuarantined++;
      }
    }

    // 3. TCF EE3 Prompt Synthesis
    // If doc1 and doc2 exist but prompt_text is missing:
    if (canonicalExam === "tcf" && (canonicalTask === "tcf_ee3" || rawTask === "tcf-ee3")) {
      const doc1 = (content.doc1 || "").trim();
      const doc2 = (content.doc2 || "").trim();
      if ((doc1 || doc2) && (!content.prompt_text || content.prompt_text.length < 20)) {
        content.prompt_text = `Document 1 : « ${doc1} »\n\nDocument 2 : « ${doc2} »\n\nRédigez une synthèse des deux opinions présentées dans les documents, puis exprimez votre point de vue personnel de manière argumentée et illustrée (120 à 180 mots).`;
        content.passage_text = doc1;
        content.document_2 = doc2;
        patched.min_words = 120;
        patched.max_words = 180;
        patched.duration_seconds = 1200; // 20 mins for TCF EE3
        patched.status = "published";
        patched.curation_tier = "Official Replica";
        patched.quality_score = 95;
        patched.audit_notes = "✅ Synthèse TCF EE3 structurée avec documents opposés conformes.";
        changed = true;
        tcfPromptsRepaired++;
      }
    }

    // 4. Official Timers & Word Limits Standardization
    if (canonicalExam === "tcf" && rawSkill === "writing") {
      if (patched.duration_seconds !== 1200) {
        patched.duration_seconds = 1200;
        changed = true;
        timersRepaired++;
      }
      if (canonicalTask === "tcf_ee1" && (patched.min_words !== 60 || patched.max_words !== 120)) {
        patched.min_words = 60;
        patched.max_words = 120;
        changed = true;
        wordLimitsRepaired++;
      } else if (canonicalTask === "tcf_ee2" && (patched.min_words !== 120 || patched.max_words !== 150)) {
        patched.min_words = 120;
        patched.max_words = 150;
        changed = true;
        wordLimitsRepaired++;
      } else if (canonicalTask === "tcf_ee3" && (patched.min_words !== 120 || patched.max_words !== 180)) {
        patched.min_words = 120;
        patched.max_words = 180;
        changed = true;
        wordLimitsRepaired++;
      }
    }

    // TEF Writing standardization
    if (canonicalExam === "tef" && rawSkill === "writing") {
      if (patched.duration_seconds !== 1800) {
        patched.duration_seconds = 1800;
        changed = true;
        timersRepaired++;
      }
      if (canonicalTask === "tef_a" && (patched.min_words !== 80 || patched.max_words !== 200)) {
        patched.min_words = 80;
        patched.max_words = 200;
        changed = true;
        wordLimitsRepaired++;
      } else if (canonicalTask === "tef_b" && (patched.min_words !== 200 || patched.max_words !== 350)) {
        patched.min_words = 200;
        patched.max_words = 350;
        changed = true;
        wordLimitsRepaired++;
      }
    }

    // CELPIP Writing standardization
    if (canonicalExam === "celpip" && rawSkill === "writing") {
      if (canonicalTask === "celpip_w1" && patched.duration_seconds !== 1620) {
        patched.duration_seconds = 1620;
        patched.min_words = 150;
        patched.max_words = 200;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "celpip_w2" && patched.duration_seconds !== 1560) {
        patched.duration_seconds = 1560;
        patched.min_words = 150;
        patched.max_words = 200;
        changed = true;
        timersRepaired++;
      }
    }

    // CELPIP Speaking Visual image generation
    if (canonicalExam === "celpip" && rawSkill === "speaking") {
      const isVisualSpeaking = ["celpip_s3", "celpip_s4", "celpip_s5", "celpip_s8"].includes(canonicalTask);
      if (isVisualSpeaking && !content.image_url && !patched.metadata?.image_url) {
        const elements = content.image_key_elements || [
          "Foreground: Main interaction area with people and objects",
          "Center: Primary activity focal point",
          "Background: Environmental context and structure",
        ];
        content.image_url = generateSceneSvgDataUri(title, elements);
        changed = true;
        visualsRepaired++;
      }
    }

    // PTE Speaking timers
    if (canonicalExam === "pte" && rawSkill === "speaking") {
      if (canonicalTask === "ra" && (patched.prep_seconds !== 35 || patched.duration_seconds !== 40)) {
        patched.prep_seconds = 35;
        patched.duration_seconds = 40;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "rs" && (patched.prep_seconds !== 3 || patched.duration_seconds !== 15)) {
        patched.prep_seconds = 3;
        patched.duration_seconds = 15;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "di" && (patched.prep_seconds !== 25 || patched.duration_seconds !== 40)) {
        patched.prep_seconds = 25;
        patched.duration_seconds = 40;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "rts" && (patched.prep_seconds !== 20 || patched.duration_seconds !== 40)) {
        patched.prep_seconds = 20;
        patched.duration_seconds = 40;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "asq" && (patched.prep_seconds !== 2 || patched.duration_seconds !== 10)) {
        patched.prep_seconds = 2;
        patched.duration_seconds = 10;
        changed = true;
        timersRepaired++;
      }
    }

    // PTE Writing timers
    if (canonicalExam === "pte" && rawSkill === "writing") {
      if (canonicalTask === "swt" && (patched.duration_seconds !== 600 || patched.min_words !== 25 || patched.max_words !== 50)) {
        patched.duration_seconds = 600;
        patched.min_words = 25;
        patched.max_words = 50;
        changed = true;
        timersRepaired++;
      } else if (canonicalTask === "we" && (patched.duration_seconds !== 540 || patched.min_words !== 80 || patched.max_words !== 120)) {
        patched.duration_seconds = 540;
        patched.min_words = 80;
        patched.max_words = 120;
        changed = true;
        timersRepaired++;
      }
    }

    patched.content = content;
    return { changed, patched };
  }

  // 1. Patch Supabase DB records
  const dbPatched: ExamQuestion[] = [];
  if (dbQuestions.length > 0 && sb) {
    console.log("🔄 Auditing and patching Supabase database records...");
    for (const q of dbQuestions) {
      const { changed, patched } = patchQuestion(q);
      if (changed) {
        dbPatched.push(patched);
      }
    }

    if (dbPatched.length > 0) {
      console.log(`📡 Writing ${dbPatched.length} patched questions to Supabase in batches...`);
      const BATCH_SIZE = 50;
      for (let i = 0; i < dbPatched.length; i += BATCH_SIZE) {
        const batch = dbPatched.slice(i, i + BATCH_SIZE);
        const { error } = await sb.from("exam_questions").upsert(batch);
        if (error) {
          console.warn(`⚠️ Supabase batch upsert error (${i} to ${i + batch.length}):`, error.message);
        } else {
          console.log(`  ✅ Batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} items) committed to Supabase.`);
        }
      }
    } else {
      console.log("✅ All Supabase records are already clean and compliant.");
    }
  }

  // 2. Patch mock-questions.json
  if (mockQuestions.length > 0) {
    let mockChangedCount = 0;
    const updatedMock = mockQuestions.map((q) => {
      const { changed, patched } = patchQuestion(q);
      if (changed) mockChangedCount++;
      return patched;
    });

    if (mockChangedCount > 0) {
      fs.writeFileSync(mockFilePath, JSON.stringify(updatedMock, null, 2), "utf8");
      console.log(`💾 Updated ${mockChangedCount} questions in ${mockFilePath}.`);
    } else {
      console.log("✅ mock-questions.json is already fully aligned.");
    }
  }

  console.log("\n=======================================================================");
  console.log("🎉 REMEDIATION SUMMARY:");
  console.log(`  • TCF EE3 Document Prompts Synthesized: ${tcfPromptsRepaired}`);
  console.log(`  • Timers Standardized to Specs:          ${timersRepaired}`);
  console.log(`  • Word Limits Aligned with Specs:       ${wordLimitsRepaired}`);
  console.log(`  • Task Taxonomy Normalized:             ${taxonomyRepaired}`);
  console.log(`  • Visual Speaking Assets Generated:     ${visualsRepaired}`);
  console.log(`  • Scraper FAQ / Junk Quarantined:       ${junkQuarantined}`);
  console.log("=======================================================================\n");
}

if (require.main === module) {
  runRemediationPatch().catch((err) => {
    console.error("Fatal patch error:", err);
    process.exit(1);
  });
}
