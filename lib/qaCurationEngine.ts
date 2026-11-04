import type { ExamQuestion, QuestionStatus, CurationTier } from "@/lib/questionsRepo";

export interface AuditResult {
  status: QuestionStatus;
  curation_tier: CurationTier;
  quality_score: number;
  audit_notes: string;
  violations: string[];
  recommendations: string[];
  passed: boolean;
}

const SCRAPER_ARTIFACT_REGEX =
  /(404 Not Found|Access Denied|Cloudflare|Enable JavaScript|Cookie Policy|Sign In to View|captcha|\[object Object\]|\bundefined\b|\bnull\b|please enable cookies|turn on javascript|bot detection|forbidden 403|unauthorized 401|just a moment\.\.\.|security verification)/i;

const HTML_TAG_REGEX =
  /<\/?(?:div|span|script|style|p|table|tbody|tr|td|th|a|img|ul|li|iframe|button|form|input|select|header|footer)\b[^>]*>/i;

const BROKEN_PLACEHOLDER_REGEX =
  /\{\{(?!\d+\}\})\s*\}\}|\[[^\]]*\]\(\s*\)|\{\{blank\}\}/i;

/**
 * Deterministic and heuristic QA auditing engine for exam questions
 */
export function auditExamQuestion(q: ExamQuestion): AuditResult {
  const violations: string[] = [];
  const recommendations: string[] = [];
  let qualityScore = 100;

  const isPte = q.exam_type === "pte" || (q.exam_type as string) === "pte-core";
  const prompt = (q.content?.prompt_text || "").trim();
  const passage = (q.content?.passage_text || "").trim();
  const script = (q.content?.audio_script || "").trim();
  const sampleAnswer = (q.content?.sample_answer || "").trim();
  const explanation = (q.content?.explanation_fa || "").trim();
  const title = (q.title || "").trim();
  const options = Array.isArray(q.content?.options) ? q.content.options : [];

  const mainText = passage || prompt || script;

  // -------------------------------------------------------------
  // Check 1: Content Completeness & Scraper Artifacts
  // -------------------------------------------------------------
  if (!mainText) {
    violations.push("صورت سوال یا متن تسک کاملاً خالی است.");
    qualityScore -= 50;
  } else if (mainText.length < 30) {
    violations.push(`متن سوال بسیار کوتاه است (${mainText.length} کاراکتر؛ حداقل ۳۰ کاراکتر الزامی است).`);
    qualityScore -= 35;
  }

  // Scraper / Crawler artifacts
  if (SCRAPER_ARTIFACT_REGEX.test(prompt) || SCRAPER_ARTIFACT_REGEX.test(passage) || SCRAPER_ARTIFACT_REGEX.test(title)) {
    violations.push("آرتیفکت‌های بات یا خزنده وب (نظیر Cloudflare، Access Denied یا 404) شناسایی شد.");
    qualityScore -= 40;
  }

  // Raw HTML tags
  if (HTML_TAG_REGEX.test(prompt) || HTML_TAG_REGEX.test(passage)) {
    violations.push("تگ‌های خام HTML یا اسکریپت در متن سوال یافت شد.");
    qualityScore -= 25;
  }

  // Broken placeholders
  if (BROKEN_PLACEHOLDER_REGEX.test(prompt) || BROKEN_PLACEHOLDER_REGEX.test(passage)) {
    violations.push("پلیس‌هولدرهای شکسته یا لینک‌های خالی در متن شناسایی شد.");
    qualityScore -= 20;
  }

  // -------------------------------------------------------------
  // Check 2: Task Integrity & Structural Dependencies
  // -------------------------------------------------------------
  const taskCode = (q.task_code || "").toLowerCase();

  // Multiple Choice Questions (MCQ) Integrity
  const isMcqTask =
    q.skill === "reading" ||
    q.skill === "listening" ||
    taskCode.includes("mcq") ||
    taskCode.includes("mcm") ||
    taskCode.includes("mcs") ||
    options.length > 0;

  if (isMcqTask) {
    // If it is explicitly an MCQ format, verify option array
    const validOptions = options.map((opt) => String(opt || "").trim()).filter(Boolean);
    if (validOptions.length < 3) {
      violations.push(`گزینه‌های چهارگزینه‌ای ناقص است (${validOptions.length} گزینه موجود؛ حداقل ۳ گزینه الزامی است).`);
      qualityScore -= 35;
    }
  }

  // Picture Speaking Tasks
  const isPictureTask =
    (q.exam_type === "celpip" && (taskCode.includes("s3") || taskCode.includes("s4") || taskCode === "3" || taskCode === "4")) ||
    (isPte && (taskCode.includes("di") || taskCode === "describe_image"));

  if (isPictureTask) {
    const hasImage = Boolean(q.content?.image_url || q.metadata?.image_url);
    const hasChart = Boolean(q.content?.chart_data);
    if (!hasImage && !hasChart) {
      violations.push("این تسک تصویرمحور است اما فاقد تصویر (image_url) یا نمودار (chart_data) می‌باشد.");
      qualityScore -= 30;
    }
  }

  // Cloze / Fill in the Blanks Integrity
  const isClozeTask =
    taskCode.includes("fib") ||
    taskCode.includes("cloze") ||
    taskCode.includes("rw_fill_blanks") ||
    taskCode.includes("r_fill_blanks");

  if (isClozeTask) {
    const hasBlanks = /\{\{\d+\}\}/.test(passage || prompt);
    const hasGaps = Array.isArray(q.content?.dropdown_gaps) && q.content.dropdown_gaps.length > 0;
    if (!hasBlanks && !hasGaps && options.length === 0) {
      violations.push("متن جای خالی فاقd قالب استاندارد {{1}} یا گزینه‌های جاگذاری است.");
      qualityScore -= 30;
    }
  }

  // -------------------------------------------------------------
  // Quality Boosters & Recommendations
  // -------------------------------------------------------------
  if (!sampleAnswer) {
    recommendations.push("پاسخ نمونه عالی (Model Answer) برای این سوال ثبت نشده است.");
    qualityScore -= 10;
  }

  if (!explanation) {
    recommendations.push("توضیحات و نکات اگزمینر به زبان فارسی ثبت نشده است.");
    qualityScore -= 5;
  }

  // Clamp quality score
  qualityScore = Math.max(0, Math.min(100, qualityScore));

  // -------------------------------------------------------------
  // Check 3: Status & Curation Tier Resolution
  // -------------------------------------------------------------
  const isCriticalFault = violations.length > 0 || qualityScore < 70;

  let status: QuestionStatus = isCriticalFault ? "quarantined" : "published";
  // Preserve archived status if explicitly set by admin
  if (q.status === "archived") {
    status = "archived";
  }

  let curationTier: CurationTier = "Standard";
  if (!isCriticalFault) {
    if (isPte && (q.is_prediction || q.metadata?.is_prediction || q.metadata?.is_core_p)) {
      curationTier = "Predicted";
    } else if (q.curation_tier === "Official Replica") {
      // Preserve manually curated Official Replica status
      curationTier = "Official Replica";
    } else {
      curationTier = "Standard";
    }
  }

  // Format Persian audit notes
  let auditNotes = "";
  if (isCriticalFault) {
    auditNotes = `❌ رد در بازبینی کیفی: ${violations.join(" • ")}`;
  } else if (curationTier === "Official Replica") {
    auditNotes = `✅ تایید خودکار: شبیه‌ساز رسمی (Official Replica) با نمره کیفیت ${qualityScore}`;
  } else if (curationTier === "Predicted") {
    auditNotes = `🔥 تایید خودکار: پیش‌بینی ماه Core P با نمره کیفیت ${qualityScore}`;
  } else {
    auditNotes = `✅ تایید استاندارد با نمره کیفیت ${qualityScore}`;
  }

  return {
    status,
    curation_tier: curationTier,
    quality_score: qualityScore,
    audit_notes: auditNotes,
    violations,
    recommendations,
    passed: !isCriticalFault,
  };
}

