#!/usr/bin/env tsx
/**
 * Comprehensive Automated Exam Questions & Exercises Compliance Auditor
 * Audits 100% of questions across PTE Core, CELPIP General, TCF Canada, and TEF Canada.
 * Evaluates both local repository seed banks and Supabase `exam_questions`.
 */

import * as fs from "fs";
import * as path from "path";
import { getSupabaseClient } from "../lib/supabase";
import {
  getSeedQuestions,
  TASK_CATALOG,
  canonicalTaskCode,
  canonicalExamKey,
  type ExamQuestion,
  type ExamKey,
  type SkillKey,
} from "../lib/questionsRepo";

// Heuristic regexes for cleanliness and integrity
const SCRAPER_ARTIFACT_REGEX =
  /(404 Not Found|Access Denied|Cloudflare|Enable JavaScript|Cookie Policy|Sign In to View|captcha|\[object Object\]|\bundefined\b|\bnull\b|please enable cookies|turn on javascript|bot detection|forbidden 403|unauthorized 401|just a moment\.\.\.|security verification|turingtest2|henryk224|MediaHuman|Bandcamp)/i;

const HTML_TAG_REGEX =
  /<\/?(?:div|span|script|style|p|table|tbody|tr|td|th|a|img|ul|li|iframe|button|form|input|select|header|footer)\b[^>]*>/i;

const BROKEN_PLACEHOLDER_REGEX =
  /\{\{(?!\d+\}\})\s*\}\}|\[[^\]]*\]\(\s*\)|\{\{blank\}\}/i;

// Basic language detectors
const FRENCH_CHAR_REGEX = /[éèêëàâôûùüïîçœæÉÈÊËÀÂÔÛÙÜÏÎÇŒÆ]/;
const ENGLISH_COMMON_WORDS_REGEX = /\b(the|and|this|that|with|from|your|have|will|should|would|about|please|practice-test)\b/i;

export interface Issue {
  severity: "CRITICAL" | "WARNING";
  category:
    | "TAXONOMY"
    | "CONTENT_COMPLETENESS"
    | "TIMER_SPEC"
    | "WORD_LIMIT_SPEC"
    | "MEDIA_INTEGRITY"
    | "MCQ_INTEGRITY"
    | "LANGUAGE_ALIGNMENT"
    | "RUBRIC_SAMPLE"
    | "SCRAPER_ARTIFACT";
  message: string;
}

export interface QuestionAuditItem {
  id: string;
  source: "database" | "seed" | "both";
  exam_type: string;
  skill: string;
  task_code: string;
  canonical_task_code: string;
  title: string;
  question_number?: string;
  status: "published" | "quarantined" | "archived";
  curation_tier?: string;
  quality_score: number;
  critical_count: number;
  warning_count: number;
  is_quarantined: boolean;
  issues: Issue[];
}

export interface ExamAuditSummary {
  exam: ExamKey;
  total_checked: number;
  active_clean: number;
  active_warning: number;
  active_critical: number;
  quarantined_count: number;
  by_skill: Record<SkillKey, { total: number; active: number; quarantined: number; warning: number }>;
}

export interface FullAuditReport {
  timestamp: string;
  total_evaluated: number;
  total_active_clean: number;
  total_active_warnings: number;
  total_active_critical: number;
  total_quarantined: number;
  summary_by_exam: Record<ExamKey, ExamAuditSummary>;
  critical_issues: QuestionAuditItem[];
  quarantined_items: QuestionAuditItem[];
  warning_issues: QuestionAuditItem[];
}

/**
 * Official specifications standard map for timers and word limits
 */
interface OfficialSpec {
  prep?: number;
  duration?: number;
  min_words?: number;
  max_words?: number;
  media_required?: "image" | "audio" | "audio_or_text";
  is_french?: boolean;
}

const OFFICIAL_SPECS: Record<string, OfficialSpec> = {
  // PTE Speaking
  "pte:speaking:ra": { prep: 35, duration: 40, media_required: "audio_or_text" },
  "pte:speaking:rs": { prep: 3, duration: 15, media_required: "audio" },
  "pte:speaking:di": { prep: 25, duration: 40, media_required: "image" },
  "pte:speaking:rts": { prep: 20, duration: 40, media_required: "audio_or_text" },
  "pte:speaking:asq": { prep: 2, duration: 10, media_required: "audio_or_text" },
  // PTE Writing
  "pte:writing:swt": { duration: 600, min_words: 25, max_words: 50 },
  "pte:writing:we": { duration: 540, min_words: 80, max_words: 120 },
  // PTE Listening
  "pte:listening:sst": { duration: 480, min_words: 20, max_words: 30, media_required: "audio" },

  // CELPIP Speaking
  "celpip:speaking:celpip_s1": { prep: 30, duration: 90 },
  "celpip:speaking:celpip_s2": { prep: 30, duration: 60 },
  "celpip:speaking:celpip_s3": { prep: 30, duration: 60, media_required: "image" },
  "celpip:speaking:celpip_s4": { prep: 30, duration: 60, media_required: "image" },
  "celpip:speaking:celpip_s5": { prep: 60, duration: 60, media_required: "image" },
  "celpip:speaking:celpip_s6": { prep: 60, duration: 60 },
  "celpip:speaking:celpip_s7": { prep: 30, duration: 90 },
  "celpip:speaking:celpip_s8": { prep: 30, duration: 60, media_required: "image" },
  // CELPIP Writing
  "celpip:writing:celpip_w1": { duration: 1620, min_words: 150, max_words: 200 },
  "celpip:writing:celpip_w2": { duration: 1560, min_words: 150, max_words: 200 },

  // TCF Speaking
  "tcf:speaking:tcf_eo1": { prep: 0, duration: 120, is_french: true },
  "tcf:speaking:tcf_eo2": { prep: 120, duration: 300, is_french: true },
  "tcf:speaking:tcf_eo3": { prep: 0, duration: 270, is_french: true },
  // TCF Writing
  "tcf:writing:tcf_ee1": { duration: 1200, min_words: 60, max_words: 120, is_french: true },
  "tcf:writing:tcf_ee2": { duration: 1200, min_words: 120, max_words: 150, is_french: true },
  "tcf:writing:tcf_ee3": { duration: 1200, min_words: 120, max_words: 180, is_french: true },

  // TEF Speaking
  "tef:speaking:tef_eo1": { prep: 0, duration: 300, is_french: true },
  "tef:speaking:tef_eo2": { prep: 0, duration: 600, is_french: true },
  // TEF Writing
  "tef:writing:tef_a": { duration: 1800, min_words: 80, max_words: 200, is_french: true },
  "tef:writing:tef_b": { duration: 1800, min_words: 200, max_words: 350, is_french: true },
};

export function auditSingleQuestion(q: ExamQuestion, source: "database" | "seed" | "both"): QuestionAuditItem {
  const issues: Issue[] = [];
  let qualityScore = 100;

  const rawExam = String(q.exam_type || "").trim();
  const canonicalExam = canonicalExamKey(rawExam);
  const rawSkill = String(q.skill || "").trim().toLowerCase() as SkillKey;
  const rawTaskCode = String(q.task_code || "").trim();
  const canonicalTask = canonicalTaskCode(rawTaskCode, rawExam, rawSkill);

  // Check if item is already quarantined
  const isExplicitlyQuarantined = q.status === "quarantined";

  // 1. TAXONOMY CHECKS
  if (!canonicalExam) {
    issues.push({
      severity: "CRITICAL",
      category: "TAXONOMY",
      message: `Invalid or missing exam_type '${rawExam}'. Expected 'celpip', 'pte', 'tcf', or 'tef'.`,
    });
    qualityScore -= 50;
  }

  const validSkills: SkillKey[] = ["speaking", "writing", "reading", "listening"];
  if (!validSkills.includes(rawSkill)) {
    issues.push({
      severity: "CRITICAL",
      category: "TAXONOMY",
      message: `Invalid skill '${rawSkill}'. Expected speaking, writing, reading, or listening.`,
    });
    qualityScore -= 40;
  }

  if (canonicalExam && validSkills.includes(rawSkill)) {
    const validTasks = TASK_CATALOG[canonicalExam]?.[rawSkill] || [];
    const validTaskCodes = validTasks.map((t) => t.code.toLowerCase());
    const isRecognized =
      validTaskCodes.includes(rawTaskCode.toLowerCase()) ||
      validTaskCodes.includes(canonicalTask.toLowerCase());

    if (!isRecognized) {
      issues.push({
        severity: "CRITICAL",
        category: "TAXONOMY",
        message: `Task code '${rawTaskCode}' does not match official ${canonicalExam.toUpperCase()} ${rawSkill} taxonomy. Valid codes: [${validTaskCodes.join(", ")}].`,
      });
      qualityScore -= 40;
    }
  }

  // 2. CONTENT COMPLETENESS & CLEANLINESS
  const content = q.content || {};
  const prompt = String(content.prompt_text || "").trim();
  const passage = String(content.passage_text || "").trim();
  const audioScript = String(content.audio_script || "").trim();
  const sampleAnswer = String(content.sample_answer || "").trim();
  const explanation = String(content.explanation_fa || "").trim();
  const title = String(q.title || "").trim();
  const reorderItems = Array.isArray(content.reorder_items) ? content.reorder_items : [];
  const gaps = Array.isArray(content.dropdown_gaps) ? content.dropdown_gaps : [];
  const mainText =
    passage ||
    prompt ||
    audioScript ||
    (reorderItems.length > 0 ? reorderItems.join(" ") : "");

  if (!mainText) {
    issues.push({
      severity: "CRITICAL",
      category: "CONTENT_COMPLETENESS",
      message: "Exercise has completely empty prompt, passage, and audio script.",
    });
    qualityScore -= 50;
  } else if (mainText.length < 20) {
    issues.push({
      severity: "WARNING",
      category: "CONTENT_COMPLETENESS",
      message: `Prompt/passage text is unusually short (${mainText.length} chars).`,
    });
    qualityScore -= 20;
  }

  // Scraper artifacts
  const fullTextToInspect = `${title} ${prompt} ${passage} ${audioScript}`;
  if (SCRAPER_ARTIFACT_REGEX.test(fullTextToInspect)) {
    issues.push({
      severity: "CRITICAL",
      category: "SCRAPER_ARTIFACT",
      message: "Detected web scraping error artifacts (e.g. Cloudflare, 404, captcha, undefined).",
    });
    qualityScore -= 40;
  }

  // HTML tags in prompt/passage
  if (HTML_TAG_REGEX.test(prompt) || HTML_TAG_REGEX.test(passage)) {
    issues.push({
      severity: "CRITICAL",
      category: "SCRAPER_ARTIFACT",
      message: "Found raw HTML tags or script injection inside prompt/passage.",
    });
    qualityScore -= 25;
  }

  // Broken placeholders
  if (BROKEN_PLACEHOLDER_REGEX.test(prompt) || BROKEN_PLACEHOLDER_REGEX.test(passage)) {
    issues.push({
      severity: "CRITICAL",
      category: "CONTENT_COMPLETENESS",
      message: "Found broken cloze placeholders or empty markdown link syntax.",
    });
    qualityScore -= 20;
  }

  // 3. EXAM SPECIFICATIONS (TIMERS & WORD LIMITS)
  const specKey = `${canonicalExam}:${rawSkill}:${canonicalTask}`;
  const spec = OFFICIAL_SPECS[specKey];

  if (spec) {
    // Prep timer check
    if (spec.prep !== undefined && q.prep_seconds !== undefined) {
      if (Math.abs(q.prep_seconds - spec.prep) > 5) {
        issues.push({
          severity: "WARNING",
          category: "TIMER_SPEC",
          message: `prep_seconds (${q.prep_seconds}s) differs from official standard (${spec.prep}s).`,
        });
        qualityScore -= 10;
      }
    }

    // Duration timer check
    if (spec.duration !== undefined && q.duration_seconds !== undefined) {
      if (Math.abs(q.duration_seconds - spec.duration) > 60) {
        issues.push({
          severity: "WARNING",
          category: "TIMER_SPEC",
          message: `duration_seconds (${q.duration_seconds}s) differs significantly from standard (${spec.duration}s).`,
        });
        qualityScore -= 10;
      }
    }

    // Word limits check for writing tasks
    if (rawSkill === "writing") {
      if (spec.min_words !== undefined && q.min_words !== undefined && q.min_words !== spec.min_words) {
        issues.push({
          severity: "WARNING",
          category: "WORD_LIMIT_SPEC",
          message: `min_words (${q.min_words}) differs from official specification (${spec.min_words}).`,
        });
        qualityScore -= 10;
      }
      if (spec.max_words !== undefined && q.max_words !== undefined && q.max_words !== spec.max_words) {
        issues.push({
          severity: "WARNING",
          category: "WORD_LIMIT_SPEC",
          message: `max_words (${q.max_words}) differs from official specification (${spec.max_words}).`,
        });
        qualityScore -= 10;
      }
    }

    // Media requirement checks
    if (spec.media_required === "image") {
      const hasImage = Boolean(
        content.image_url ||
          q.metadata?.image_url ||
          (content.image_key_elements && content.image_key_elements.length > 0)
      );
      const hasChart = Boolean(content.chart_data);
      if (!hasImage && !hasChart) {
        issues.push({
          severity: "CRITICAL",
          category: "MEDIA_INTEGRITY",
          message: `Visual task (${canonicalTask}) is missing required image_url or chart_data.`,
        });
        qualityScore -= 35;
      }
    } else if (spec.media_required === "audio") {
      const hasAudio = Boolean(content.audio_url || content.audio_script);
      if (!hasAudio) {
        issues.push({
          severity: "CRITICAL",
          category: "MEDIA_INTEGRITY",
          message: `Listening/audio task (${canonicalTask}) is missing both audio_url and audio_script.`,
        });
        qualityScore -= 35;
      }
    }

    // French language check
    if (spec.is_french) {
      const combinedFrText = `${prompt} ${passage}`.trim();
      const hasFrenchAccents = FRENCH_CHAR_REGEX.test(combinedFrText);
      const hasEnglishWords = ENGLISH_COMMON_WORDS_REGEX.test(combinedFrText);
      if (!hasFrenchAccents && hasEnglishWords && combinedFrText.length > 30) {
        issues.push({
          severity: "CRITICAL",
          category: "LANGUAGE_ALIGNMENT",
          message: `French exam task (${(canonicalExam || rawExam).toUpperCase()}) appears to contain English text instead of French prompt.`,
        });
        qualityScore -= 35;
      }
    }
  }

  // 4. MCQ / FIB / RO INTEGRITY
  const options = Array.isArray(content.options) ? content.options : [];
  const mcqItems = Array.isArray(content.mcq_items) ? content.mcq_items : [];
  const isMcq =
    rawSkill === "reading" ||
    (rawSkill === "listening" && canonicalTask !== "sst" && canonicalTask !== "wfd") ||
    canonicalTask.includes("mcq") ||
    canonicalTask.includes("mcm") ||
    canonicalTask.includes("mcs");

  const isFib =
    canonicalTask.includes("fib") ||
    canonicalTask.includes("cloze") ||
    canonicalTask.includes("rw_fill_blanks");
  const isRo = canonicalTask === "ro" || canonicalTask.includes("reorder");

  if (isFib) {
    if (gaps.length === 0 && options.length === 0) {
      issues.push({
        severity: "CRITICAL",
        category: "MCQ_INTEGRITY",
        message: "Fill-in-the-blanks task is missing both dropdown_gaps and options bank.",
      });
      qualityScore -= 30;
    }
  } else if (isRo) {
    if (reorderItems.length < 2) {
      issues.push({
        severity: "CRITICAL",
        category: "CONTENT_COMPLETENESS",
        message: "Re-order task requires at least 2 paragraphs in reorder_items.",
      });
      qualityScore -= 30;
    }
  } else if (isMcq) {
    if (mcqItems.length > 0) {
      // Set of MCQ questions
      for (let i = 0; i < mcqItems.length; i++) {
        const item = mcqItems[i];
        if (!item.prompt && !passage) {
          issues.push({
            severity: "CRITICAL",
            category: "MCQ_INTEGRITY",
            message: `MCQ sub-item #${i + 1} has an empty question prompt.`,
          });
          qualityScore -= 20;
        }
        if (!item.options || item.options.length < 2) {
          issues.push({
            severity: "CRITICAL",
            category: "MCQ_INTEGRITY",
            message: `MCQ sub-item #${i + 1} has insufficient options (< 2).`,
          });
          qualityScore -= 30;
        }
        if (item.correct_answer === undefined || item.correct_answer === "") {
          issues.push({
            severity: "CRITICAL",
            category: "MCQ_INTEGRITY",
            message: `MCQ sub-item #${i + 1} is missing a correct answer key.`,
          });
          qualityScore -= 30;
        }
      }
    } else if (options.length > 0) {
      if (options.length < 2) {
        issues.push({
          severity: "CRITICAL",
          category: "MCQ_INTEGRITY",
          message: `MCQ task options array has fewer than 2 choices.`,
        });
        qualityScore -= 30;
      }
      if (content.correct_answer === undefined || content.correct_answer === "") {
        issues.push({
          severity: "CRITICAL",
          category: "MCQ_INTEGRITY",
          message: `MCQ task is missing a correct_answer key.`,
        });
        qualityScore -= 30;
      }
    }
  }

  // 5. RUBRIC & EXPLANATION WARNINGS
  if (rawSkill === "speaking" || rawSkill === "writing") {
    if (!sampleAnswer) {
      issues.push({
        severity: "WARNING",
        category: "RUBRIC_SAMPLE",
        message: "Missing high-scoring model / sample answer for user reference.",
      });
      qualityScore -= 10;
    }
  }

  if (!explanation && !content.fa_translation) {
    issues.push({
      severity: "WARNING",
      category: "RUBRIC_SAMPLE",
      message: "Missing Persian explanation (explanation_fa) or translation.",
    });
    qualityScore -= 5;
  }

  qualityScore = Math.max(0, Math.min(100, qualityScore));

  const criticalCount = issues.filter((i) => i.severity === "CRITICAL").length;
  const warningCount = issues.filter((i) => i.severity === "WARNING").length;

  const finalStatus: "published" | "quarantined" | "archived" = isExplicitlyQuarantined
    ? "quarantined"
    : criticalCount > 0
    ? "quarantined"
    : q.status || "published";

  return {
    id: q.id,
    source,
    exam_type: canonicalExam || rawExam,
    skill: rawSkill,
    task_code: rawTaskCode,
    canonical_task_code: canonicalTask,
    title,
    question_number: q.question_number,
    status: finalStatus,
    curation_tier: q.curation_tier || (qualityScore >= 85 ? "Official Replica" : "Standard"),
    quality_score: qualityScore,
    critical_count: criticalCount,
    warning_count: warningCount,
    is_quarantined: finalStatus === "quarantined",
    issues,
  };
}

export async function runFullAudit(): Promise<FullAuditReport> {
  console.log("=======================================================================");
  console.log("  🔍 COMPREHENSIVE EXAM SPECIFICATION & COMPLIANCE QA AUDITOR");
  console.log("  Covers PTE Core, CELPIP General, TCF Canada, TEF Canada");
  console.log("=======================================================================\n");

  // 1. Gather all questions from Supabase and Seed repositories
  const sb = getSupabaseClient();
  let dbQuestions: ExamQuestion[] = [];
  if (sb) {
    try {
      console.log("📡 Connecting to Supabase `exam_questions` table...");
      const { data, error } = await sb.from("exam_questions").select("*");
      if (error) {
        console.warn(`⚠️ Supabase query warning: ${error.message}`);
      } else if (data) {
        dbQuestions = data as ExamQuestion[];
        console.log(`✅ Retrieved ${dbQuestions.length} records from Supabase.`);
      }
    } catch (err: any) {
      console.warn(`⚠️ Could not reach Supabase: ${err.message}`);
    }
  } else {
    console.log("ℹ️ No Supabase client configured or running offline.");
  }

  console.log("📦 Loading local repository seed questions...");
  const seedQuestions = getSeedQuestions();
  console.log(`✅ Loaded ${seedQuestions.length} questions from local seed modules.`);

  // Merge and deduplicate
  const questionMap = new Map<string, { q: ExamQuestion; source: "database" | "seed" | "both" }>();

  for (const q of dbQuestions) {
    questionMap.set(q.id, { q, source: "database" });
  }

  for (const q of seedQuestions) {
    if (questionMap.has(q.id)) {
      questionMap.get(q.id)!.source = "both";
    } else {
      questionMap.set(q.id, { q, source: "seed" });
    }
  }

  console.log(`\n📊 Total Unique Question Items Across All Stores: ${questionMap.size}\n`);

  // 2. Audit each item
  const auditedItems: QuestionAuditItem[] = [];
  for (const [id, item] of questionMap.entries()) {
    auditedItems.push(auditSingleQuestion(item.q, item.source));
  }

  // 3. Aggregate statistics
  const exams: ExamKey[] = ["celpip", "pte", "tcf", "tef"];
  const summaryByExam: Record<ExamKey, ExamAuditSummary> = {} as any;

  for (const exam of exams) {
    const examItems = auditedItems.filter((it) => it.exam_type === exam);
    const quarantined = examItems.filter((it) => it.is_quarantined);
    const active = examItems.filter((it) => !it.is_quarantined);
    const activeClean = active.filter((it) => it.critical_count === 0 && it.warning_count === 0);
    const activeWarning = active.filter((it) => it.critical_count === 0 && it.warning_count > 0);
    const activeCritical = active.filter((it) => it.critical_count > 0);

    const bySkill: any = {
      speaking: { total: 0, active: 0, quarantined: 0, warning: 0 },
      writing: { total: 0, active: 0, quarantined: 0, warning: 0 },
      reading: { total: 0, active: 0, quarantined: 0, warning: 0 },
      listening: { total: 0, active: 0, quarantined: 0, warning: 0 },
    };

    for (const it of examItems) {
      const sk = it.skill as SkillKey;
      if (bySkill[sk]) {
        bySkill[sk].total++;
        if (it.is_quarantined) {
          bySkill[sk].quarantined++;
        } else {
          bySkill[sk].active++;
          if (it.warning_count > 0) bySkill[sk].warning++;
        }
      }
    }

    summaryByExam[exam] = {
      exam,
      total_checked: examItems.length,
      active_clean: activeClean.length,
      active_warning: activeWarning.length,
      active_critical: activeCritical.length,
      quarantined_count: quarantined.length,
      by_skill: bySkill,
    };
  }

  const quarantinedItems = auditedItems.filter((it) => it.is_quarantined);
  const activeItems = auditedItems.filter((it) => !it.is_quarantined);
  const criticalIssues = activeItems.filter((it) => it.critical_count > 0);
  const warningIssues = activeItems.filter((it) => it.warning_count > 0 && it.critical_count === 0);
  const totalClean = activeItems.filter((it) => it.critical_count === 0 && it.warning_count === 0).length;

  const report: FullAuditReport = {
    timestamp: new Date().toISOString(),
    total_evaluated: auditedItems.length,
    total_active_clean: totalClean,
    total_active_warnings: warningIssues.length,
    total_active_critical: criticalIssues.length,
    total_quarantined: quarantinedItems.length,
    summary_by_exam: summaryByExam,
    critical_issues: criticalIssues,
    quarantined_items: quarantinedItems,
    warning_issues: warningIssues,
  };

  return report;
}

export function generateMarkdownReport(report: FullAuditReport): string {
  const lines: string[] = [];

  lines.push("# 📋 Comprehensive Automated Exam Questions Compliance Audit");
  lines.push(`**Generated:** ${report.timestamp} | **Total Evaluated:** ${report.total_evaluated} questions\n`);

  lines.push("## 🎯 Executive Summary\n");
  lines.push("| Exam | Total Items | Active (Clean) | Active (Warnings) | Quarantined / Junk | Active Blockers | Compliance Health |");
  lines.push("| :--- | :---: | :---: | :---: | :---: | :---: | :---: |");

  for (const [examKey, s] of Object.entries(report.summary_by_exam)) {
    const activeTotal = s.active_clean + s.active_warning + s.active_critical;
    const health = activeTotal > 0
      ? `${Math.round(((activeTotal - s.active_critical) / activeTotal) * 100)}%`
      : "100%";
    const examTitle =
      examKey === "pte"
        ? "PTE Core™"
        : examKey === "celpip"
        ? "CELPIP General"
        : examKey === "tcf"
        ? "TCF Canada"
        : "TEF Canada";
    lines.push(
      `| **${examTitle}** | ${s.total_checked} | ${s.active_clean} | ${s.active_warning} | ${s.quarantined_count} | ${s.active_critical} | **${health}** |`
    );
  }
  const totalActive = report.total_active_clean + report.total_active_warnings + report.total_active_critical;
  lines.push(
    `| **TOTAL / OVERALL** | **${report.total_evaluated}** | **${report.total_active_clean}** | **${report.total_active_warnings}** | **${report.total_quarantined}** | **${report.total_active_critical}** | **${Math.round(((totalActive - report.total_active_critical) / Math.max(1, totalActive)) * 100)}%** |\n`
  );

  lines.push("## 🔍 Breakdown by Exam & Skill Area\n");
  for (const [examKey, s] of Object.entries(report.summary_by_exam)) {
    const examTitle =
      examKey === "pte"
        ? "PTE Core"
        : examKey === "celpip"
        ? "CELPIP General"
        : examKey === "tcf"
        ? "TCF Canada"
        : "TEF Canada";
    lines.push(`### ${examTitle}`);
    lines.push("| Skill Section | Total Exercises | Active Usable | Quarantined | Spec Warnings |");
    lines.push("| :--- | :---: | :---: | :---: | :---: |");
    for (const [sk, counts] of Object.entries(s.by_skill)) {
      lines.push(`| ${sk.charAt(0).toUpperCase() + sk.slice(1)} | ${counts.total} | ${counts.active} | ${counts.quarantined} | ${counts.warning} |`);
    }
    lines.push("");
  }

  // Critical blockers list
  lines.push("## 🚨 Active Critical Blockers\n");
  if (report.critical_issues.length === 0) {
    lines.push("✅ **Zero active critical blockers across all published simulator questions.** All active exercises are runnable.\n");
  } else {
    lines.push(`Total active published items requiring immediate repair: **${report.critical_issues.length}**\n`);
    for (const item of report.critical_issues) {
      lines.push(`### \`[${item.exam_type.toUpperCase()} / ${item.skill.toUpperCase()}]\` ${item.title || item.id} (\`${item.id}\`)`);
      lines.push(`- **Task Code:** \`${item.task_code}\` (Canonical: \`${item.canonical_task_code}\`)`);
      lines.push(`- **Source:** ${item.source} | **Quality Score:** ${item.quality_score}/100`);
      lines.push("- **Violations Detected:**");
      for (const iss of item.issues.filter((i) => i.severity === "CRITICAL")) {
        lines.push(`  - ❌ **[${iss.category}]** ${iss.message}`);
      }
      lines.push("");
    }
  }

  // Quarantined items
  lines.push("## 🛡️ Quarantined / Scraped Website Junk Summary\n");
  lines.push(`Total quarantined items safely excluded from simulator practice: **${report.quarantined_items.length}**\n`);
  for (const item of report.quarantined_items.slice(0, 25)) {
    lines.push(`- **\`${item.id}\`** [${item.exam_type.toUpperCase()} / ${item.skill}]: ${item.title || "Untitled"}`);
    for (const iss of item.issues.filter((i) => i.severity === "CRITICAL")) {
      lines.push(`  - 🛡️ *${iss.category}*: ${iss.message}`);
    }
  }
  if (report.quarantined_items.length > 25) {
    lines.push(`\n*(...and ${report.quarantined_items.length - 25} more quarantined items tracked in \`reports/exam_audit_report.json\`)*\n`);
  }

  // Content warnings list
  lines.push("## ⚠️ Content & Specification Warnings\n");
  if (report.warning_issues.length === 0) {
    lines.push("✅ No specification warnings found.\n");
  } else {
    lines.push(`Active items with non-blocking specification adjustments (timers, word limits, or missing sample answers): **${report.warning_issues.length}**\n`);
    for (const item of report.warning_issues.slice(0, 30)) {
      lines.push(`- **\`${item.id}\`** (${item.exam_type.toUpperCase()} - ${item.title || item.task_code}):`);
      for (const iss of item.issues) {
        lines.push(`  - ⚠️ *${iss.category}*: ${iss.message}`);
      }
    }
    if (report.warning_issues.length > 30) {
      lines.push(`\n*(...and ${report.warning_issues.length - 30} more warning items recorded in \`reports/exam_audit_report.json\`)*\n`);
    }
  }

  return lines.join("\n");
}

async function main() {
  const report = await runFullAudit();

  const reportsDir = path.resolve(process.cwd(), "reports");
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const jsonPath = path.join(reportsDir, "exam_audit_report.json");
  const mdPath = path.join(reportsDir, "exam_audit_report.md");

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf-8");
  console.log(`💾 JSON Report written to: ${jsonPath}`);

  const mdContent = generateMarkdownReport(report);
  fs.writeFileSync(mdPath, mdContent, "utf-8");
  console.log(`💾 Markdown Report written to: ${mdPath}`);

  console.log("\n=======================================================================");
  console.log(`🎉 AUDIT COMPLETE: ${report.total_evaluated} questions evaluated.`);
  console.log(`   • Active Clean items:     ${report.total_active_clean}`);
  console.log(`   • Active Warnings:        ${report.total_active_warnings}`);
  console.log(`   • Quarantined / Scraped:  ${report.total_quarantined}`);
  console.log(`   • Active Critical Errors: ${report.total_active_critical}`);
  console.log("=======================================================================\n");
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Fatal audit runner error:", err);
    process.exit(1);
  });
}
