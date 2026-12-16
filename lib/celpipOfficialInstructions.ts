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
      "این مهارت شامل ۴ بخش است: مکاتبات (Part 1)، تطبیق بروشور/دیاگرام (Part 2)، تطبیق پاراگراف A–E (Part 3) و دیدگاه‌ها (Part 4).",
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
    "Listen to the short statement and choose the best answer. This task is NOT scored.",
  audioScript:
    "I wanted to go to the concert, but I had to work late.",
  question: "Choose the sentence that is closest in meaning to the statement:",
  options: [
    "He didn't go to the concert.",
    "He went to the concert.",
    "He wanted to work late.",
    "He arrived at the concert late.",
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

export interface CelpipPartInstruction {
  titleEn: string;
  titleFa: string;
  bodyEn: string[];
  bodyFa: string;
}

export const CELPIP_LISTENING_PART_INSTRUCTIONS: Record<number, CelpipPartInstruction> = {
  1: {
    titleEn: "Listening Part 1: Listening to Problem Solving",
    titleFa: "دستورالعمل بخش ۱ شنیداری: حل مسئله در مکالمه روزمره",
    bodyEn: [
      "You will hear a conversation in 3 sections. You will hear each section only once.",
      "After each section, you will hear 2 or 3 questions. You will hear the questions only once.",
      "Choose the best answer to each question.",
    ],
    bodyFa:
      "مکالمه‌ای در ۳ بخش صوتی متوالی پخش می‌شود (هر بخش فقط یک‌بار). پس از هر بخش، ۲ تا ۳ سوال صوتی پخش خواهد شد.",
  },
  2: {
    titleEn: "Listening Part 2: Listening to a Daily Life Conversation",
    titleFa: "دستورالعمل بخش ۲ شنیداری: مکالمه زندگی روزمره",
    bodyEn: [
      "You will hear a conversation followed by 5 questions.",
      "Listen to each question. You will hear the questions only once.",
      "Choose the best answer to each question.",
    ],
    bodyFa:
      "یک مکالمه روزمره پخش می‌شود و پس از آن ۵ سوال صوتی مطرح می‌گردد. فایل صوتی و سوالات فقط یک‌بار پخش می‌شوند.",
  },
  3: {
    titleEn: "Listening Part 3: Listening for Information",
    titleFa: "دستورالعمل بخش ۳ شنیداری: گوش دادن برای کسب اطلاعات",
    bodyEn: [
      "You will hear a conversation/interview followed by 6 questions.",
      "Listen to each question. You will hear the questions only once.",
      "Choose the best answer to each question.",
    ],
    bodyFa:
      "یک مصاحبه یا گفتگوی تخصصی پخش می‌شود و سپس ۶ سوال صوتی مطرح می‌گردد. به جزئیات و اطلاعات کلیدی دقت کنید.",
  },
  4: {
    titleEn: "Listening Part 4: Listening to a News Item",
    titleFa: "دستورالعمل بخش ۴ شنیداری: گزارش خبری رادیویی",
    bodyEn: [
      "You will hear a news item once. It is about 1.5 minutes long.",
      "Then 5 questions will appear.",
      "Choose the best way to complete each statement from the drop-down menu.",
    ],
    bodyFa:
      "یک گزارش خبری کوتاه (حدود ۱.۵ دقیقه) فقط یک‌بار پخش می‌شود. سپس ۵ جمله را با منوهای کشویی (Drop-Down) تکمیل کنید.",
  },
  5: {
    titleEn: "Listening Part 5: Listening to a Discussion",
    titleFa: "دستورالعمل بخش ۵ شنیداری: تماشای ویدیوی جلسه کاری",
    bodyEn: [
      "You will watch a 2-minute video of three people having a discussion.",
      "You will watch the video only once.",
      "Then 8 questions will appear. Choose the best way to answer each question from the drop-down menu.",
    ],
    bodyFa:
      "یک ویدیوی ۲ دقیقه‌ای از گفتگوی سه نفره فقط یک‌بار پخش می‌شود. به چهره، لباس و دیدگاه هر شخص دقت کنید و سپس به ۸ سوال کشویی پاسخ دهید.",
  },
  6: {
    titleEn: "Listening Part 6: Listening for Viewpoints",
    titleFa: "دستورالعمل بخش ۶ شنیداری: تحلیل دیدگاه‌ها",
    bodyEn: [
      "You will hear a report once. It is about 3 minutes long.",
      "Then 6 questions will appear.",
      "Choose the best way to complete each statement from the drop-down menu.",
    ],
    bodyFa:
      "یک گزارش تحلیلی حدوداً ۳ دقیقه‌ای درباره دیدگاه‌های مختلف فقط یک‌بار پخش می‌شود. سپس ۶ جمله را با منوی کشویی تکمیل نمایید.",
  },
};

export const CELPIP_READING_PART_INSTRUCTIONS: Record<number, CelpipPartInstruction> = {
  1: {
    titleEn: "Reading Part 1: Reading Correspondence",
    titleFa: "دستورالعمل بخش ۱ درک مطلب: نامه‌نگاری و مکاتبات",
    bodyEn: [
      "Read the message on the left carefully.",
      "Answer Questions 1–6 using the drop-down menus on the right.",
      "Then complete the reply message (Questions 7–11) by choosing the best option for each blank.",
    ],
    bodyFa:
      "متن ایمیل سمت چپ را بخوانید، ابتدا به سوالات ۱ تا ۶ پاسخ دهید و سپس پاسخ ایمیل (سوالات ۷ تا ۱۱) را با منوهای کشویی تکمیل کنید.",
  },
  2: {
    titleEn: "Reading Part 2: Reading to Apply a Diagram",
    titleFa: "دستورالعمل بخش ۲ درک مطلب: تطبیق نمودار / بروشور",
    bodyEn: [
      "Examine the diagram, brochure, or schedule on the left (click to enlarge if needed).",
      "Complete the email on the right (Questions 1–5) using the drop-down menus.",
      "Then answer the remaining comprehension questions (Questions 6–8).",
    ],
    bodyFa:
      "بروشور یا جدول سمت چپ را بررسی کنید (برای بزرگ‌نمایی روی تصویر کلیک کنید)، سپس ایمیل (۱ تا ۵) و سوالات ۶ تا ۸ را پاسخ دهید.",
  },
  3: {
    titleEn: "Reading Part 3: Reading for Information",
    titleFa: "دستورالعمل بخش ۳ درک مطلب: تطبیق پاراگراف‌ها (A تا E)",
    bodyEn: [
      "Read the 4 paragraphs (A–D) on the left.",
      "For each statement on the right, decide which paragraph (A, B, C, or D) contains that information.",
      "Select E if the information is NOT given in any of the paragraphs.",
    ],
    bodyFa:
      "پاراگراف‌های A تا D را بخوانید و برای هر گزاره مشخص کنید اطلاعات آن در کدام پاراگراف آمده است (در صورت نبودن، E را انتخاب کنید).",
  },
  4: {
    titleEn: "Reading Part 4: Reading for Viewpoints",
    titleFa: "دستورالعمل بخش ۴ درک مطلب: تحلیل دیدگاه‌ها",
    bodyEn: [
      "Read the opinion article on the left.",
      "Answer Questions 1–5 about the perspectives presented in the article.",
      "Then complete the reader's comment (Questions 6–10) using the inline drop-down menus.",
    ],
    bodyFa:
      "مقاله دیدگاه‌ها را بخوانید، ابتدا به سوالات ۱ تا ۵ پاسخ دهید و سپس کامنت خواننده (سوالات ۶ تا ۱۰) را با منوهای کشویی تکمیل کنید.",
  },
};
