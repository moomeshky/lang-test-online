#!/usr/bin/env node
/**
 * Zero-cost automated Telegram channel poster for @clbtrack.
 *
 * Rotates between:
 *  1) Latest published exam recall prompts in Supabase `exam_questions`
 *     (preferring newest `content->>exam_date`, skipping already-posted IDs).
 *  2) Built-in CLBTrack Learning Hub cards (templates, connectors, collocations,
 *     prepositions) when no unposted recall is available (or when --kind=learning).
 *
 * Tracks posted IDs inside existing `qa_events` table (`source = 'telegram_autopost'`)
 * so zero additional database migrations are required.
 *
 * Usage:
 *   node scripts/post_to_telegram.mjs --dry-run
 *   node scripts/post_to_telegram.mjs --dry-run --kind=learning
 *   node scripts/post_to_telegram.mjs
 */

import fs from "node:fs";
import path from "node:path";

const SITE_URL = "https://www.clbtrack.com";

const LEARNING_HUB_CARDS = [
  {
    id: "lh_template_w1_complaint",
    category: "🧩 قالب ایمیل نمره‌ساز (CLB 7 vs CLB 10)",
    examType: "celpip",
    taskCode: "celpip_w1",
    title: "Formal Complaint Opening (Writing Task 1)",
    bodyLines: [
      "❌ <b>CLB 7:</b> I am writing to complain about the noise in our building.",
      "✅ <b>CLB 10:</b> I am writing to formally bring to your attention an ongoing noise issue that has significantly disrupted residents on the fourth floor over the past two weeks.",
      "",
      "💡 <b>نکته کلیدی:</b> در ایمیل رسمی CELPIP به‌جای جمله کلی، همان ابتدا <i>مدت زمان</i> و <i>اثر مشخص</i> مشکل را دقیق بیان کنید.",
    ],
    link: `${SITE_URL}/learn/templates`,
    hashtags: "#CELPIP #Writing #CLBTrack #مهاجرت_کانادا",
  },
  {
    id: "lh_connector_contrast",
    category: "🔗 اتصال جملات بدون ارور",
    examType: "celpip",
    taskCode: "learning_hub",
    title: "Although vs. Despite (Contrast Connectors)",
    bodyLines: [
      "❌ <b>اشتباه رایج:</b> Despite it was raining heavily, we enjoyed the outdoor festival.",
      "✅ <b>ساختار دقیق:</b> <b>Although</b> it was raining heavily, we enjoyed the outdoor festival.",
      "✅ <b>جایگزین CLB 9+:</b> <b>Despite the heavy rain</b>, we thoroughly enjoyed the outdoor festival.",
      "",
      "💡 <b>قانون طلایی:</b> بعد از <code>Although / Even though</code> جمله کامل (فاعل + فعل) می‌آید، اما بعد از <code>Despite / In spite of</code> فقط اسم یا <code>V-ing</code>.",
    ],
    link: `${SITE_URL}/learn/connectors`,
    hashtags: "#CELPIP #PTECore #Grammar #CLBTrack",
  },
  {
    id: "lh_collocation_decision",
    category: "💎 کالوکیشن نمره‌ساز",
    examType: "celpip",
    taskCode: "learning_hub",
    title: "Upgrading Basic Verbs for CLB 9+",
    bodyLines: [
      "❌ <b>معمولی:</b> This plan will <i>give big benefits</i> and <i>fix the problem</i>.",
      "✅ <b>نمره‌ساز:</b> This initiative will <b>yield substantial benefits</b> and <b>address the root cause</b> of the issue.",
      "",
      "💡 <b>نکته:</b> در Writing Task 2 و Speaking Task 7، جایگزینی افعال ساده مثل <code>give / fix / make</code> با کالوکیشن‌های طبیعی، نمره Vocabulary شما را جهش می‌دهد.",
    ],
    link: `${SITE_URL}/learn/collocations`,
    hashtags: "#CELPIP #PTECore #Vocabulary #CLBTrack",
  },
  {
    id: "lh_preposition_common",
    category: "🎯 حروف اضافه کاربردی",
    examType: "celpip",
    taskCode: "learning_hub",
    title: "Depend ON • Impact ON • Discuss (No Prep!)",
    bodyLines: [
      "❌ <b>اشتباه پرتکرار:</b> We need to <i>discuss about</i> this issue and its <i>effect in</i> commuters.",
      "✅ <b>شکل درست:</b> We need to <b>discuss</b> this issue and its <b>impact on</b> daily commuters.",
      "",
      "💡 <b>یادآوری سریع:</b> فعل <code>discuss</code> هیچ حرف اضافه‌ای نمی‌گیرد؛ و اسم <code>impact / effect</code> همیشه با <code>on</code> می‌آید.",
    ],
    link: `${SITE_URL}/learn/prepositions`,
    hashtags: "#CELPIP #PTECore #Grammar #CLBTrack",
  },
  {
    id: "lh_template_s5_persuade",
    category: "🧩 استراتژی Speaking Task 5",
    examType: "celpip",
    taskCode: "celpip_s5",
    title: "Comparing & Persuading Without Losing Time",
    bodyLines: [
      "🔹 <b>ساختار ۳۰ ثانیه اول:</b> اول موضع خود را روشن بگویید و یکی از نقاط قوت گزینه مقابل را مودبانه بپذیرید:",
      "<i>\"I completely understand why you're leaning toward the downtown condo, especially for the commute. However, considering our budget and space needs, the townhouse is a far smarter choice.\"</i>",
      "",
      "💡 <b>نکته:</b> در ۶۰ ثانیه ضبط، ۲ دلیل مقایسه‌ای مستقیم (قیمت + فضای کار/راحتی) بهتر از ۵ نکته پراکنده نمره می‌گیرد.",
    ],
    link: `${SITE_URL}/practice/celpip/speaking/5`,
    hashtags: "#CELPIP #Speaking #CLBTrack #مهاجرت_کانادا",
  },
  {
    id: "lh_pte_swt_rule",
    category: "🧩 نکته طلایی PTE Core (SWT)",
    examType: "pte_core",
    taskCode: "swt",
    title: "Summarize Written Text — 25 to 50 Words",
    bodyLines: [
      "🔹 در <b>PTE Core</b> برخلاف PTE Academic، در تسک SWT می‌توانید <b>بیش از یک جمله</b> بنویسید، اما محدودیت کلمه دقیقاً <b>۲۵ تا ۵۰ کلمه</b> است.",
      "🔹 دو نکته اصلی پاراگراف‌ها را با پیونددهنده‌هایی مثل <code>Furthermore</code> یا <code>However</code> ترکیب کنید و از کپی کردن جملات طولانی خودداری کنید.",
      "",
      "💡 <b>هدف ایده‌آل:</b> ۳۵ تا ۴۵ کلمه دقیق با املای بدون خطا.",
    ],
    link: `${SITE_URL}/practice/pte-core/writing/summarize_written_text`,
    hashtags: "#PTECore #Writing #CLBTrack #مهاجرت_کانادا",
  },
];

const TASK_LABELS = {
  celpip_w1: "Writing Task 1 (Email)",
  celpip_w2: "Writing Task 2 (Survey)",
  celpip_s1: "Speaking Task 1 (Giving Advice)",
  celpip_s2: "Speaking Task 2 (Personal Experience)",
  celpip_s3: "Speaking Task 3 (Describing a Scene)",
  celpip_s4: "Speaking Task 4 (Making Predictions)",
  celpip_s5: "Speaking Task 5 (Comparing & Persuading)",
  celpip_s6: "Speaking Task 6 (Difficult Situation)",
  celpip_s7: "Speaking Task 7 (Expressing Opinions)",
  celpip_s8: "Speaking Task 8 (Unusual Situation)",
  celpip_r1: "Reading Part 1",
  celpip_r2: "Reading Part 2",
  celpip_r3: "Reading Part 3",
  celpip_r4: "Reading Part 4",
  celpip_l1: "Listening Part 1",
  celpip_l2: "Listening Part 2",
  celpip_l3: "Listening Part 3",
  celpip_l4: "Listening Part 4",
  celpip_l5: "Listening Part 5",
  celpip_l6: "Listening Part 6",
  ra: "Read Aloud (RA)",
  swt: "Summarize Written Text (SWT)",
  we: "Write Email (WE)",
  ro: "Re-order Paragraphs (RO)",
  fib_r: "Reading Fill in the Blanks (FIB-R)",
  fib_rw: "R&W Fill in the Blanks (FIB-RW)",
  mcm_r: "Reading MC Multiple (MCM-R)",
  mcs_r: "Reading MC Single (MCS-R)",
};

function parseArgs(argv) {
  const opts = { dryRun: false, kind: "auto" };
  for (const arg of argv) {
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg.startsWith("--kind=")) opts.kind = arg.slice("--kind=".length).trim().toLowerCase();
  }
  return opts;
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    out[k] = v;
  }
  return out;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function truncateClean(str, maxLen) {
  const s = String(str || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trimEnd()}…`;
}

async function fetchPostedIds(supabaseUrl, serviceKey) {
  if (!supabaseUrl || !serviceKey) return new Set();
  try {
    const url = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/qa_events?select=question_id&source=eq.telegram_autopost&limit=1000`;
    const res = await fetch(url, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return new Set();
    const rows = await res.json();
    return new Set(
      (Array.isArray(rows) ? rows : [])
        .map((r) => String(r?.question_id || "").trim())
        .filter(Boolean)
    );
  } catch {
    return new Set();
  }
}

async function fetchLatestUnpostedRecall(supabaseUrl, serviceKey, postedIds) {
  if (!supabaseUrl || !serviceKey) return null;
  try {
    const url = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/exam_questions?select=id,exam_type,skill,task_code,title,is_prediction,content,created_at&status=eq.published&exam_type=in.(celpip,pte)&order=created_at.desc&limit=250`;
    const res = await fetch(url, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const candidates = rows.filter((r) => {
      if (!r?.id || postedIds.has(String(r.id))) return false;
      const c = r.content && typeof r.content === "object" ? r.content : {};
      const isRecall =
        c.source_type === "recall" ||
        Boolean(c.exam_date) ||
        Boolean(r.is_prediction);
      if (!isRecall) return false;
      const prompt = String(c.prompt_text || c.passage_text || "").trim();
      return prompt.length >= 30;
    });

    if (candidates.length === 0) return null;

    // Prefer newest content->>exam_date, falling back to created_at
    candidates.sort((a, b) => {
      const dateA = String(a?.content?.exam_date || "");
      const dateB = String(b?.content?.exam_date || "");
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return String(b?.created_at || "").localeCompare(String(a?.created_at || ""));
    });

    return candidates[0];
  } catch {
    return null;
  }
}

function buildRecallMessage(row) {
  const isPte = String(row.exam_type || "").toLowerCase().includes("pte");
  const examName = isPte ? "PTE Core" : "CELPIP General";
  const hashtag = isPte ? "#PTECore" : "#CELPIP";
  const taskLabel = TASK_LABELS[row.task_code] || row.task_code || row.skill || "Exam Task";
  const c = row.content && typeof row.content === "object" ? row.content : {};
  const examDate = typeof c.exam_date === "string" && c.exam_date.trim() ? c.exam_date.trim() : null;
  const promptText = truncateClean(c.prompt_text || c.passage_text || "", 520);
  const title = truncateClean(row.title || taskLabel, 100);

  const lines = [
    `🇨🇦 <b>گزارش سوال واقعی آزمون ${escapeHtml(examName)}</b>`,
    `📌 <b>بخش:</b> ${escapeHtml(taskLabel)}${examDate ? `  •  📅 ${escapeHtml(examDate)}` : ""}`,
    "",
    `📝 <b>${escapeHtml(title)}</b>`,
    `<blockquote>${escapeHtml(promptText)}</blockquote>`,
    "",
    "🎯 تمرین رایگان این سوال با تایمر رسمی و تحلیل هوشمند CLB در سایت:",
    `🔗 ${SITE_URL}`,
    "",
    `${hashtag} #CLBTrack #مهاجرت_کانادا`,
  ];

  return {
    postType: "recall",
    itemId: String(row.id),
    examType: isPte ? "pte_core" : "celpip",
    taskCode: String(row.task_code || ""),
    title,
    html: lines.join("\n"),
  };
}

function pickLearningHubCard(postedIds) {
  const unposted = LEARNING_HUB_CARDS.find((c) => !postedIds.has(c.id));
  if (unposted) return unposted;
  // Deterministic rotation by day of year if all built-in cards have already been posted
  const now = new Date();
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
  return LEARNING_HUB_CARDS[dayOfYear % LEARNING_HUB_CARDS.length];
}

function buildLearningHubMessage(card) {
  const lines = [
    `${card.category}`,
    `<b>${escapeHtml(card.title)}</b>`,
    "",
    ...card.bodyLines,
    "",
    `🚀 تمرین و مرور کامل در مرکز یادگیری CLBTrack:`,
    `🔗 ${card.link}`,
    "",
    card.hashtags,
  ];

  return {
    postType: "learning_hub",
    itemId: card.id,
    examType: card.examType,
    taskCode: card.taskCode,
    title: card.title,
    html: lines.join("\n"),
  };
}

async function sendTelegramMessage(botToken, chatId, html) {
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok) {
    throw new Error(`Telegram API error (${res.status}): ${json?.description || JSON.stringify(json).slice(0, 200)}`);
  }
  return json.result;
}

async function recordPostedEvent(supabaseUrl, serviceKey, post, chatId, telegramMessageId) {
  if (!supabaseUrl || !serviceKey) return;
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/qa_events`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        exam_type: post.examType,
        source: "telegram_autopost",
        severity: "info",
        task_code: post.taskCode || null,
        question_id: post.itemId,
        event_code: "telegram_posted",
        message: `Posted to ${chatId}: ${post.title}`.slice(0, 240),
        metadata: {
          chat_id: chatId,
          post_type: post.postType,
          telegram_message_id: telegramMessageId ?? null,
        },
        status: "resolved",
        resolved_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      console.warn(`[telegram-autopost] Warning: failed to log qa_events row (${res.status})`);
    }
  } catch (err) {
    console.warn(`[telegram-autopost] Warning: qa_events logging error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...loadEnvLocal(), ...process.env };

  const botToken = (env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (env.TELEGRAM_CHAT_ID || "@clbtrack").trim() || "@clbtrack";
  const supabaseUrl = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  const postedIds = await fetchPostedIds(supabaseUrl, serviceKey);

  let selectedPost = null;
  if (opts.kind !== "learning") {
    const recallRow = await fetchLatestUnpostedRecall(supabaseUrl, serviceKey, postedIds);
    if (recallRow) {
      selectedPost = buildRecallMessage(recallRow);
    }
  }

  if (!selectedPost) {
    const card = pickLearningHubCard(postedIds);
    selectedPost = buildLearningHubMessage(card);
  }

  console.log("=== CLBTrack Telegram Autopost ===");
  console.log(`Mode:        ${opts.dryRun ? "DRY-RUN (NO SEND, NO DB WRITE)" : "LIVE POST"}`);
  console.log(`Target Chat: ${chatId}`);
  console.log(`Post Type:   ${selectedPost.postType}`);
  console.log(`Item ID:     ${selectedPost.itemId}`);
  console.log(`Posted Hist: ${postedIds.size} previously posted IDs`);
  console.log("\n--- Formatted Message (HTML) ---\n");
  console.log(selectedPost.html);
  console.log("\n--------------------------------");

  if (opts.dryRun) {
    console.log("Dry-run complete. No message sent and nothing written to Supabase.");
    return;
  }

  if (!botToken) {
    console.error("ERROR: TELEGRAM_BOT_TOKEN environment variable is required for live posting.");
    process.exit(1);
  }

  const tgResult = await sendTelegramMessage(botToken, chatId, selectedPost.html);
  console.log(`SUCCESS: Sent Telegram message_id=${tgResult?.message_id} to ${chatId}`);

  await recordPostedEvent(supabaseUrl, serviceKey, selectedPost, chatId, tgResult?.message_id);
}

main().catch((err) => {
  console.error("FATAL:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
