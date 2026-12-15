export type CelpipSkillKey = "listening" | "reading" | "writing" | "speaking";

export interface CelpipSkillInstruction {
  skill: CelpipSkillKey;
  titleEn: string;
  titleFa: string;
  approxTimeEn: string;
  approxTimeFa: string;
  partsSummaryEn: string;
  bulletsEn: string[];
  bulletsFa: string[];
  hasPracticeTask: boolean;
}

export const CELPIP_OFFICIAL_SKILL_INSTRUCTIONS: Record<
  CelpipSkillKey,
  CelpipSkillInstruction
> = {
  listening: {
    skill: "listening",
    titleEn: "Listening Test Instructions",
    titleFa: "دستورالعمل رسمی بخش شنیداری (Listening)",
    approxTimeEn: "47–55 minutes • 6 Parts + 1 Practice Task",
    approxTimeFa: "حدود ۴۷ تا ۵۵ دقیقه • ۶ بخش رسمی + ۱ سوال دستگرمی",
    partsSummaryEn:
      "You will hear each recording ONLY ONCE. After each passage, answer the questions before time runs out.",
    bulletsEn: [
      "The Listening Test begins with 1 unscored Practice Task so you can test your audio volume and controls.",
      "Each audio recording (and the Part 5 discussion video) plays ONLY ONCE and cannot be paused or replayed.",
      "In Parts 1–3, questions are presented one at a time after the recording finishes; you cannot return to a previous question.",
      "In Parts 4–6, complete the statements using the inline drop-down menus before the timer expires.",
      "Click NEXT when you are ready to move on; once you move forward, you cannot go back.",
    ],
    bulletsFa: [
      "بخش Listening با ۱ سوال دستگرمی (Practice Task) بدون نمره شروع می‌شود تا صدای هدفون و نحوه پاسخ‌دهی را تست کنید.",
      "هر فایل صوتی و ویدیوی Part 5 فقط یک بار پخش می‌شود و امکان مکث یا پخش مجدد وجود ندارد.",
      "در بخش‌های ۱ تا ۳، سوالات به‌صورت صوتی و یکی‌یکی نمایش داده می‌شوند و امکان بازگشت به سوال قبلی نیست.",
      "در بخش‌های ۴ تا ۶، جملات را با منوهای کشویی (Drop-Down) پیش از اتمام زمان تکمیل کنید.",
    ],
    hasPracticeTask: true,
  },
  reading: {
    skill: "reading",
    titleEn: "Reading Test Instructions",
    titleFa: "دستورالعمل رسمی بخش درک مطلب (Reading)",
    approxTimeEn: "55 minutes • 4 Parts + 1 Practice Task",
    approxTimeFa: "حدود ۵۵ دقیقه • ۴ بخش رسمی + ۱ سوال دستگرمی",
    partsSummaryEn:
      "Read the passage or diagram on the LEFT and select the best answer from the drop-down menus on the RIGHT.",
    bulletsEn: [
      "The Reading Test begins with 1 unscored Practice Task to familiarize you with the split-screen and drop-down format.",
      "There are 4 scored parts: Part 1 (Correspondence), Part 2 (Apply a Diagram), Part 3 (Information A–E), and Part 4 (Viewpoints).",
      "The reading passage, email, or visual diagram is displayed on the LEFT; all questions and drop-down menus appear on the RIGHT.",
      "Each part has its own countdown timer. When time runs out, the test advances automatically to the next part.",
      "You may change your answers within the current part until you click NEXT or the timer expires.",
    ],
    bulletsFa: [
      "بخش Reading با ۱ سوال دستگرمی (Practice Task) بدون نمره آغاز می‌شود تا با صفحه دوتایی و منوهای کشویی آشنا شوید.",
      "این مهارت شامل ۴ بخش نمره‌دار است: مکاتبات (Part 1)، تطبیق بروشور/دیاگرام (Part 2)، تطبیق پاراگراف A–E (Part 3) و دیدگاه‌ها (Part 4).",
      "متن یا دیاگرام همیشه در سمت چپ و سوالات کشویی در سمت راست نمایش داده می‌شوند.",
      "هر بخش تایمر مستقل دارد و پس از اتمام زمان به‌صورت خودکار به بخش بعد منتقل می‌شوید.",
    ],
    hasPracticeTask: true,
  },
  writing: {
    skill: "writing",
    titleEn: "Writing Test Instructions",
    titleFa: "دستورالعمل رسمی بخش نگارش (Writing)",
    approxTimeEn: "53 minutes • 2 Tasks",
    approxTimeFa: "۵۳ دقیقه • ۲ تسک رسمی",
    partsSummaryEn:
      "Complete Task 1 (Writing an Email — 27 minutes) and Task 2 (Responding to Survey Questions — 26 minutes).",
    bulletsEn: [
      "Task 1: Write an email of 150–200 words (27 minutes). Pay attention to whether the tone should be formal or informal.",
      "Task 2: Choose Option A or Option B and write a persuasive survey response of 150–200 words (26 minutes).",
      "The prompt appears on the LEFT and your typing area with live word counter appears on the RIGHT.",
      "If you do not finish before the timer runs out, whatever you have typed will be saved automatically.",
    ],
    bulletsFa: [
      "تسک ۱: نگارش یک ایمیل ۱۵۰ تا ۲۰۰ کلمه‌ای در ۲۷ دقیقه (با توجه به لحن رسمی یا غیررسمی).",
      "تسک ۲: انتخاب یکی از گزینه‌های A یا B و نگارش پاسخ نظرسنجی ۱۵۰ تا ۲۰۰ کلمه‌ای در ۲۶ دقیقه.",
      "صورت سوال در سمت چپ و ویرایشگر متن همراه با شمارنده لحظه‌ای کلمات در سمت راست قرار دارد.",
    ],
    hasPracticeTask: false,
  },
  speaking: {
    skill: "speaking",
    titleEn: "Speaking Test Instructions",
    titleFa: "دستورالعمل رسمی بخش مکالمه (Speaking)",
    approxTimeEn: "15–20 minutes • Mic Check + 1 Practice Task + 8 Scored Tasks",
    approxTimeFa: "۱۵ تا ۲۰ دقیقه • تست میکروفون + ۱ سوال دستگرمی + ۸ تسک رسمی",
    partsSummaryEn:
      "First test your microphone, complete 1 unscored Practice Task, and then respond to Tasks 1 through 8.",
    bulletsEn: [
      "Before scored tasks begin, you will complete a quick Microphone Check and 1 unscored Practice Task.",
      "For each task, you are given Preparation Time (30–60 seconds) followed by Recording Time (60–90 seconds).",
      "Recording starts automatically when preparation time ends. Speak clearly at a natural pace.",
      "Task 5 includes a 60-second Selection phase to choose between two options before comparing with the third option.",
    ],
    bulletsFa: [
      "پیش از شروع تسک‌های نمره‌دار، تست میکروفون و ۱ سوال دستگرمی (Practice Task) بدون نمره انجام می‌دهید.",
      "هر تسک دارای زمان آماده‌سازی (۳۰ تا ۶۰ ثانیه) و زمان ضبط پاسخ (۶۰ تا ۹۰ ثانیه) است.",
      "در تسک ۵ ابتدا ۶۰ ثانیه برای انتخاب گزینه اول و سپس ۶۰ ثانیه آماده‌سازی و ۶۰ ثانیه مقایسه و متقاعدسازی دارید.",
    ],
    hasPracticeTask: true,
  },
};

export const CELPIP_LISTENING_PRACTICE_TASK = {
  title: "Listening Practice Task (Unscored)",
  instruction:
    "Listen to the short conversation below and answer the sample question. This task is NOT scored.",
  audioScript:
    "Woman: Excuse me, is this the bus stop for Route 14 going downtown? Man: Oh, Route 14 was temporarily moved one block east to Maple Street because of road construction this week. Woman: Thanks so much! I would have waited here forever.",
  question: "Where should the woman go to catch Route 14?",
  options: [
    "One block east to Maple Street",
    "Across the street from the library",
    "Two blocks west to Oak Avenue",
    "Inside the central train station",
  ],
  correctIndex: 0,
};

export const CELPIP_READING_PRACTICE_TASK = {
  title: "Reading Practice Task (Unscored)",
  instruction:
    "Read the short notice on the left and select the best answer from the drop-down menu on the right. This task is NOT scored.",
  passage:
    "COMMUNITY RECREATION CENTRE\nPool Maintenance Notice\n\nPlease be advised that the main indoor swimming pool will be closed for annual maintenance from Monday, May 4 through Thursday, May 7.\n\nAll fitness classes, the weight room, and the indoor running track will remain open during regular hours (6:00 a.m. – 10:00 p.m.).\n\nThe swimming pool will reopen on Friday, May 8 at 7:00 a.m. We apologize for any inconvenience.",
  statementPrefix: "According to the notice, the swimming pool will reopen on",
  options: [
    "Friday morning.",
    "Monday afternoon.",
    "Thursday evening.",
    "Saturday morning.",
  ],
  correctIndex: 0,
};

export const CELPIP_SPEAKING_PRACTICE_TASK = {
  title: "Speaking Practice Task (Unscored)",
  prompt: "Talk about one of your best friends.",
  prepSeconds: 30,
  recordSeconds: 60,
  tipsFa:
    "این سوال فقط برای گرم کردن و اطمینان از عملکرد میکروفون است و هیچ نمره‌ای در کارنامه نهایی شما ندارد.",
};
