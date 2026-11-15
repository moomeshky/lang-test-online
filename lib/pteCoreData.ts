export type PteSkill = "speaking" | "writing" | "reading" | "listening";

export type PteModuleSlug =
  // Speaking
  | "read-aloud"
  | "repeat-sentence"
  | "describe-image"
  | "respond-to-situation"
  | "answer-short-question"
  // Writing
  | "summarize-written-text"
  | "write-email"
  // Reading
  | "rw-fill-blanks"
  | "mcm-reading"
  | "reorder-paragraphs"
  | "r-fill-blanks"
  | "mcs-reading"
  // Listening
  | "summarize-spoken-text"
  | "mcm-listening"
  | "listening-fill-blanks"
  | "mcs-listening"
  | "select-missing-word"
  | "highlight-incorrect-words"
  | "write-from-dictation";

export interface PteModuleMeta {
  slug: PteModuleSlug;
  abbr: string;
  skill: PteSkill;
  codeBadge: string;
  priorityBadge: string;
  integratedBoostBadge: string;
  stars: number;
  title: string;
  faTitle: string;
  shortDesc: string;
  faDesc: string;
  timeGuide: string;
  scoringCriteriaFa: string[];
}

export interface PteDescribeImageChartData {
  chartType: "bar" | "line" | "map" | "process";
  chartTitle: string;
  unitLabel: string;
  series: {
    label: string;
    value1: number;
    value2?: number;
    tag?: string;
  }[];
  series1Name?: string;
  series2Name?: string;
}

export interface PteDropdownBlankItem {
  blankNumber: number; // 1, 2, 3, 4...
  options: [string, string, string, string];
  correctIdx: number;
  explanationEn: string;
  explanationFa: string;
}

export interface PteWordBankBlankItem {
  blankNumber: number;
  correctWord: string;
  explanationFa: string;
}

export interface PteReorderSentenceItem {
  id: string;
  text: string;
  correctPosition: number; // 0-indexed position in the correct sequence
}

export interface PteListeningBlankItem {
  blankNumber: number;
  correctWord: string;
  hintFa: string;
}

export interface PteMcqChoiceItem {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface PteQuestionItem {
  id: string;
  questionCode?: string; // e.g., "#RA-101"
  isCoreP?: boolean;
  isMonthlyNew?: boolean;
  appearanceCount?: number;
  moduleSlug: PteModuleSlug;
  skill: PteSkill;
  title: string;
  faTitle: string;
  levelBadge: string;
  prepSeconds?: number;
  recordOrWorkSeconds: number;
  // Speaking / General
  promptText?: string;
  faPromptTranslation?: string;
  readAloudOrAudioText?: string;
  chartData?: PteDescribeImageChartData;
  keyPoints?: string[];
  templateLines?: string[];
  modelAnswer?: string;
  scoringNotesFa: string;
  // Writing
  passageText?: string;
  wordMin?: number;
  wordMax?: number;
  emailBullets?: string[];
  // Reading: rw-fill-blanks & r-fill-blanks
  // Passage with tokens like {{1}}, {{2}}, {{3}}, {{4}}
  clozePassage?: string;
  dropdownBlanks?: PteDropdownBlankItem[];
  wordBankBlanks?: PteWordBankBlankItem[];
  wordBankOptions?: string[];
  // Reading: reorder-paragraphs
  reorderItems?: PteReorderSentenceItem[];
  // Reading: MCM-R & MCS-R
  mcqQuestionPrompt?: string;
  mcqChoices?: PteMcqChoiceItem[];
  // Listening: listening-fill-blanks
  // Transcript with tokens like {{1}}, {{2}}, {{3}}, {{4}}
  listeningBlanks?: PteListeningBlankItem[];
  // Listening: highlight-incorrect-words
  hiwWrongWords?: string[];
  isAiGenerated?: boolean;
}

export const PTE_MODULES_META: PteModuleMeta[] = [
  // =========================================================================
  // SPEAKING (5 Official APEUni PTE Core Modules: RA, RS, DI, RTS, ASQ)
  // =========================================================================
  {
    slug: "read-aloud",
    abbr: "RA",
    skill: "speaking",
    codeBadge: "RA • Speaking & Reading",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Speaking + Reading",
    stars: 5,
    title: "Read Aloud",
    faTitle: "روخوانی متن (RA — Read Aloud)",
    shortDesc:
      "Read a 45–60 word general or academic paragraph aloud with natural pacing, stress, and pronunciation.",
    faDesc:
      "روخوانی پاراگراف ۴۵ تا ۶۰ کلمه‌ای در ۴۰ ثانیه؛ حدود ۳۰٪ نمره Reading شما مستقیماً از این تسک تامین می‌شود.",
    timeGuide: "35s Prep • 40s Record",
    scoringCriteriaFa: [
      "محتوا (Content): ادا کردن دقیق تمام کلمات بدون جا انداختن، جایگزین کردن یا اضافه کردن کلمه.",
      "روانی کلام (Oral Fluency): ریتم یکنواخت، مکث کوتاه در ویرگول و نقطه، و پرهیز از مکث‌های طولانی یا تپق.",
      "تلفظ (Pronunciation): ادای واضح صامت‌های پایانی (-ed, -s) و استرس صحیح کلمات چندسیلابی.",
    ],
  },
  {
    slug: "repeat-sentence",
    abbr: "RS",
    skill: "speaking",
    codeBadge: "RS • Speaking & Listening",
    priorityBadge: "🔥 Top Priority",
    integratedBoostBadge: "Boosts: Speaking + Listening",
    stars: 5,
    title: "Repeat Sentence",
    faTitle: "تکرار جمله شنیده‌شده (RS — Repeat Sentence)",
    shortDesc:
      "Listen to a 10–14 word audio recording of a sentence and repeat it back word-for-word.",
    faDesc:
      "شنیدن یک جمله ۱۰ تا ۱۴ کلمه‌ای و تکرار دقیق آن از حافظه کوتاه‌مدت؛ امتیازآورترین تسک مشترک Speaking و Listening.",
    timeGuide: "Audio Clip • 15s Record",
    scoringCriteriaFa: [
      "محتوا (Content): تکرار ۱۰۰٪ کلمات با ترتیب صحیح ۳ نمره کامل دارد؛ تکرار حداقل ۵۰٪ کلمات ۲ نمره دارد.",
      "روانی کلام (Oral Fluency): حتی اگر یک کلمه را فراموش کردید، بدون مکث و با لحن جمله اصلی ادامه دهید.",
      "تلفظ (Pronunciation): تقلید لحن و آهنگ جمله‌بندی (Intonation) گوینده اصلی.",
    ],
  },
  {
    slug: "describe-image",
    abbr: "DI",
    skill: "speaking",
    codeBadge: "DI • Core Speaking",
    priorityBadge: "⭐ Core Speaking",
    integratedBoostBadge: "Boosts: Speaking Only (25s Prep, 40s Record)",
    stars: 4,
    title: "Describe Image",
    faTitle: "توصیف نمودار و نقشه (DI — Describe Image)",
    shortDesc:
      "Analyze a bar chart, line graph, layout map, or process diagram in 25s and describe its key trends in 40s.",
    faDesc:
      "توصیف نمودار ستونی، خطی یا نقشه در ۴۰ ثانیه با استفاده از شابلون استاندارد CLB 9/10.",
    timeGuide: "25s Prep • 40s Record",
    scoringCriteriaFa: [
      "محتوا (Content): اشاره به عنوان نمودار، حداقل ۳ داده کلیدی (بیشترین، کمترین، روند کلی) و جمله جمع‌بندی (Overall).",
      "روانی کلام (Oral Fluency): صحبت پیوسته به مدت ۳۲ تا ۳۸ ثانیه با استفاده از قالب‌های روان بدون مکث.",
      "تلفظ (Pronunciation): بیان واضح اعداد، درصدها و سال‌ها.",
    ],
  },
  {
    slug: "respond-to-situation",
    abbr: "RTS",
    skill: "speaking",
    codeBadge: "RTS • Core Speaking",
    priorityBadge: "⭐ Core Speaking",
    integratedBoostBadge: "Boosts: Speaking Only (20s Prep, 40s Record)",
    stars: 4,
    title: "Respond to a Situation",
    faTitle: "پاسخ به موقعیت روزمره (RTS — Respond to a Situation)",
    shortDesc:
      "Listen to and read a real-life Canadian workplace, housing, or community scenario (20s prep, 40s record).",
    faDesc:
      "تسک اختصاصی PTE Core: پاسخ شفاهی طبیعی و مودبانه به یک موقعیت واقعی کاری، مسکن یا خدمات شهری.",
    timeGuide: "20s Prep • 40s Record",
    scoringCriteriaFa: [
      "تناسب لحن (Appropriateness): رعایت لحن رسمی با مدیر/صاحب‌خانه یا صمیمی با دوست/همکار.",
      "پوشش کامل موقعیت: خطاب قرار دادن مستقیم مخاطب، توضیح علت و ارائه راه‌حل عملی در ۴۰ ثانیه.",
      "روانی و تلفظ: صحبت طبیعی بدون مکث‌های مصنوعی.",
    ],
  },
  {
    slug: "answer-short-question",
    abbr: "ASQ",
    skill: "speaking",
    codeBadge: "ASQ • Listening & Speaking",
    priorityBadge: "⚡ Quick Points",
    integratedBoostBadge: "Boosts: Listening + Speaking",
    stars: 2,
    title: "Answer Short Question",
    faTitle: "پاسخ کوتاه یک یا دو کلمه‌ای (ASQ — Answer Short Question)",
    shortDesc:
      "Listen to a short general-knowledge question and reply with a single word or brief phrase.",
    faDesc:
      "شنیدن یک پرسش کوتاه عمومی و بیان پاسخ در ۱ تا ۳ کلمه در عرض ۱۰ ثانیه.",
    timeGuide: "Audio Question • 10s Record",
    scoringCriteriaFa: [
      "پاسخ دقیق (Exact Keyword): فقط کلمه کلیدی خواسته شده را واضح بیان کنید (نیازی به جمله کامل نیست).",
      "سرعت واکنش: بلافاصله پس از اتمام صدای گوینده و باز شدن میکروفون پاسخ را بگویید.",
    ],
  },

  // =========================================================================
  // WRITING (2 Official APEUni PTE Core Modules: SWT, WE)
  // =========================================================================
  {
    slug: "summarize-written-text",
    abbr: "SWT",
    skill: "writing",
    codeBadge: "SWT • Writing & Reading",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Writing + Reading (25–50 words)",
    stars: 4,
    title: "Summarize Written Text",
    faTitle: "خلاصه‌نویسی متن (SWT — Summarize Written Text)",
    shortDesc:
      "Read a 150–200 word passage and write a concise summary of 25–50 words in 10 minutes.",
    faDesc:
      "خلاصه کردن متن ۱۵۰ تا ۲۰۰ کلمه‌ای در محدودیت سخت‌گیرانه ۲۵ تا ۵۰ کلمه در ۱۰ دقیقه.",
    timeGuide: "10 Mins • 25–50 Words",
    scoringCriteriaFa: [
      "فرم (Form): تعداد کلمات باید حتماً بین ۲۵ تا ۵۰ کلمه باشد (بهترین بازه: ۳۵ تا ۴۵ کلمه).",
      "محتوا (Content): پوشش ایده اصلی پاراگراف اول و نتیجه‌گیری پاراگراف آخر بدون وارد کردن مثال‌های جزئی.",
      "گرامر و واژگان: استفاده از حروف ربط دقیق (such as, whereas, consequently) و املای صحیح.",
    ],
  },
  {
    slug: "write-email",
    abbr: "WE",
    skill: "writing",
    codeBadge: "WE • Core Writing",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Writing Only (80–120 words | 9 mins)",
    stars: 4,
    title: "Write Email",
    faTitle: "نگارش ایمیل هدفمند (WE — Write Email)",
    shortDesc:
      "Write an 80–120 word email in 9 minutes addressing three specific bullet points with appropriate tone.",
    faDesc:
      "نگارش ایمیل ۸۰ تا ۱۲۰ کلمه‌ای در ۹ دقیقه با پوشش کامل هر ۳ بولت‌پوینت خواسته شده در صورت سوال.",
    timeGuide: "9 Mins • 80–120 Words",
    scoringCriteriaFa: [
      "فرم و تعداد کلمات: بازه استاندارد ۸۰ تا ۱۲۰ کلمه (بهترین طول: ۹۵ تا ۱۱۵ کلمه).",
      "پوشش هر ۳ خواسته (3 Bullet Points): اختصاص یک پاراگراف کوتاه یا جمله مرکب روشن به هر بولت‌پوینت.",
      "قالب ایمیل (Email Conventions): شروع با Dear ...، جمله هدف ایمیل، بدنه منسجم و پایان رسمی (Sincerely / Best regards).",
    ],
  },

  // =========================================================================
  // READING (5 Official APEUni PTE Core Modules: FIB-RW, MCM-R, RO, FIB-R, MCS-R)
  // =========================================================================
  {
    slug: "rw-fill-blanks",
    abbr: "FIB-RW",
    skill: "reading",
    codeBadge: "FIB-RW • Reading & Writing",
    priorityBadge: "🔥 Top Priority",
    integratedBoostBadge: "Boosts: Reading + Writing (Inline Dropdowns)",
    stars: 5,
    title: "Reading & Writing: Fill in the Blanks",
    faTitle: "جاخالی با منوی کشویی (FIB-RW — R&W Fill in the Blanks)",
    shortDesc:
      "Select the best word from a 4-option inline dropdown menu for each blank in the passage.",
    faDesc:
      "مهم‌ترین بخش ریدینگ PTE Core: انتخاب کلمه صحیح از منوی کشویی چهارگزینه‌ای بر اساس گرامر و Collocation.",
    timeGuide: "Inline Dropdowns • Top Weight",
    scoringCriteriaFa: [
      "هم‌نشینی واژگان (Collocations): تشخیص اینکه کدام فعل، قید یا صفت به طور طبیعی کنار کلمات قبل و بعد از جای خالی می‌آید.",
      "ساختار گرامری: بررسی حرف اضافه بعد از جای خالی (مثلاً comply with، result in، reliant on).",
      "بدون نمره منفی: هر جای خالی صحیح ۱ نمره مستقیم به هر دو مهارت Reading و Writing اضافه می‌کند.",
    ],
  },
  {
    slug: "mcm-reading",
    abbr: "MCM-R",
    skill: "reading",
    codeBadge: "MCM-R • Multiple Answers",
    priorityBadge: "⚠️ Negative Marking",
    integratedBoostBadge: "Boosts: Reading Only",
    stars: 2,
    title: "Multiple Choice, Multiple Answers",
    faTitle: "چهارگزینه‌ای چندپاسخی (MCM-R — Multiple Answers)",
    shortDesc:
      "Read the passage and select ALL correct options (more than one response is correct).",
    faDesc:
      "انتخاب ۲ گزینه صحیح از بین ۵ گزینه بر اساس اطلاعات صریح متن (دارای نمره منفی برای انتخاب غلط).",
    timeGuide: "Select 2+ Options • Fast Scan",
    scoringCriteriaFa: [
      "قانون نمره منفی: هر گزینه درست +۱ و هر گزینه غلط -۱ نمره دارد؛ اگر بین دو گزینه شک دارید فقط گزینه‌ای که ۱۰۰٪ مطمئن هستید را بزنید.",
      "پاسخ در جملات کلیدی متن: به قیدهای مقدار (all, never, exclusively) حساس باشید.",
    ],
  },
  {
    slug: "reorder-paragraphs",
    abbr: "RO",
    skill: "reading",
    codeBadge: "RO • Pair Scoring",
    priorityBadge: "⭐ Core Reading",
    integratedBoostBadge: "Boosts: Reading Only (Pair Scoring)",
    stars: 4,
    title: "Re-order Paragraphs",
    faTitle: "مرتب‌سازی پاراگراف‌ها (RO — Re-order Paragraphs)",
    shortDesc:
      "Move scrambled source boxes to the target panel and order them into a logical sequence.",
    faDesc:
      "انتقال جملات از ستون مبدا (Source) به ستون هدف (Target) و چیدمان منطقی با نمره‌دهی جفتی (Adjacent Pairs).",
    timeGuide: "Source → Target • Pair Scoring",
    scoringCriteriaFa: [
      "پیدا کردن جمله اول (Independent Topic Sentence): جمله‌ای که با ضمیر (He, They, This, However, Therefore) شروع نمی‌شود و موضوع کلی را معرفی می‌کند.",
      "ردیابی ضمایر و ارجاعات (Reference Tracking): اتصال This policy، Such measures یا These findings به اسم معرفی‌شده در جمله قبل.",
      "امتیازدهی جفتی: هر دو جمله‌ای که به درستی پشت سر هم قرار بگیرند ۱ امتیاز کسب می‌کنند.",
    ],
  },
  {
    slug: "r-fill-blanks",
    abbr: "FIB-R",
    skill: "reading",
    codeBadge: "FIB-R • Word Bank",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Reading Only (Draggable Word Bank)",
    stars: 4,
    title: "Reading: Fill in the Blanks",
    faTitle: "جاخالی از بانک کلمات (FIB-R — Drag & Click Word Bank)",
    shortDesc:
      "Fill in the passage blanks by dragging or clicking words from a bank of 7–8 options below the text.",
    faDesc:
      "انتخاب کلمه مناسب از بانک کلمات پایین متن؛ دومین تسک امتیازآور بخش ریدینگ.",
    timeGuide: "Word Bank • High Weight",
    scoringCriteriaFa: [
      "تشخیص نقش کلمه (Part of Speech): قبل از نگاه به بانک کلمات، مشخص کنید جای خالی نیاز به اسم جمع، صفت، قید یا فعل گذشته دارد.",
      "حذف گزینه‌های انحرافی: در بانک کلمات همیشه ۳ تا ۴ کلمه اضافی با نقش گرامری مشابه وجود دارد که باید با معنا حذف شوند.",
    ],
  },
  {
    slug: "mcs-reading",
    abbr: "MCS-R",
    skill: "reading",
    codeBadge: "MCS-R • Single Answer",
    priorityBadge: "⚡ Fast 60s Task",
    integratedBoostBadge: "Boosts: Reading Only",
    stars: 2,
    title: "Multiple Choice, Single Answer",
    faTitle: "چهارگزینه‌ای تک‌پاسخی (MCS-R — Single Answer)",
    shortDesc:
      "Read a short passage and select the single best option from four choices.",
    faDesc:
      "پاسخ به یک تست چهارگزینه‌ای از متن؛ بدون نمره منفی (حداکثر ۶۰ ثانیه زمان اختصاص دهید).",
    timeGuide: "1 Correct Option • Max 60s",
    scoringCriteriaFa: [
      "مدیریت زمان: بیش از ۶۰ ثانیه روی MCS-R توقف نکنید تا زمان کافی برای FIB-RW و FIB-R داشته باشید.",
      "تشخیص هدف نویسنده (Main Idea / Inference): گزینه صحیح معمولاً بازنویسی (Paraphrase) جمله نتیجه‌گیری متن است.",
    ],
  },

  // =========================================================================
  // LISTENING (3 Core High-Impact Modules: SST, FIB-L, WFD)
  // =========================================================================
  {
    slug: "summarize-spoken-text",
    abbr: "SST",
    skill: "listening",
    codeBadge: "SST • Listening & Writing",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Listening + Writing (20–30 words)",
    stars: 4,
    title: "Summarize Spoken Text",
    faTitle: "خلاصه‌نویسی فایل صوتی (SST — Summarize Spoken Text)",
    shortDesc:
      "Listen to a 45–60s audio recording and write a concise 20–30 word summary in 8 minutes.",
    faDesc:
      "شنیدن یک فایل صوتی و نوشتن خلاصه ۲۰ تا ۳۰ کلمه‌ای در PTE Core؛ موثر بر هر دو مهارت Listening و Writing.",
    timeGuide: "8 Mins • 20–30 Words",
    scoringCriteriaFa: [
      "محدودیت سخت‌گیرانه کلمات در PTE Core: خلاصه فایل صوتی در PTE Core باید دقیقاً بین ۲۰ تا ۳۰ کلمه باشد!",
      "نت‌برداری هوشمند: هنگام پخش صدا ۳ تا ۴ کلمه کلیدی و نتیجه‌گیری اصلی گوینده را یادداشت کنید.",
      "صحت املا و گرامر: از کلماتی استفاده کنید که از املای ۱۰۰٪ آن‌ها مطمئن هستید.",
    ],
  },
  {
    slug: "mcm-listening",
    abbr: "MCM-L",
    skill: "listening",
    codeBadge: "MCM-L • Multiple Answers",
    priorityBadge: "⚠️ Negative Marking",
    integratedBoostBadge: "Boosts: Listening Only",
    stars: 2,
    title: "Multiple Choice, Multiple Answers (Listening)",
    faTitle: "چهارگزینه‌ای چندپاسخی شنیداری (MCM-L — Multiple Answers)",
    shortDesc:
      "Listen to the audio recording and select ALL correct options (negative marking applies).",
    faDesc:
      "گوش دادن به فایل صوتی و انتخاب بیش از یک گزینه صحیح (دارای نمره منفی برای انتخاب غلط).",
    timeGuide: "Select 2+ Options • Audio Once",
    scoringCriteriaFa: [
      "قانون نمره منفی: هر گزینه درست +۱ و هر گزینه غلط -۱ امتیاز دارد (حداقل نمره ۰).",
      "فقط گزینه‌ای را انتخاب کنید که ۱۰۰٪ از شنیدن معادل آن در فایل صوتی مطمئن هستید.",
    ],
  },
  {
    slug: "listening-fill-blanks",
    abbr: "FIB-L",
    skill: "listening",
    codeBadge: "FIB-L • Listening & Writing",
    priorityBadge: "🔥 High Priority",
    integratedBoostBadge: "Boosts: Listening + Writing (Inline Typing)",
    stars: 4,
    title: "Fill in the Blanks (Listening)",
    faTitle: "تایپ کلمات جاافتاده صوتی (FIB-L — Fill in the Blanks)",
    shortDesc:
      "Listen to the audio clip and type the exact missing words into the inline boxes in the transcript.",
    faDesc:
      "شنیدن فایل صوتی و تایپ دقیق املای کلمات جاافتاده در متن؛ آزمون هم‌زمان شنیدار و املای انگلیسی.",
    timeGuide: "Audio + Inline Typing",
    scoringCriteriaFa: [
      "توجه به -s جمع و -ed گذشته: پس از اتمام فایل صوتی، گرامر جمله را چک کنید تا مطمئن شوید کلمه مفرد/جمع یا گذشته است.",
      "املای دقیق (Spelling): حتی یک حرف جابجا باعث از دست رفتن نمره آن جای خالی می‌شود.",
    ],
  },
  {
    slug: "mcs-listening",
    abbr: "MCS-L",
    skill: "listening",
    codeBadge: "MCS-L • Single Answer",
    priorityBadge: "⚡ Fast 45s Task",
    integratedBoostBadge: "Boosts: Listening Only",
    stars: 2,
    title: "Multiple Choice, Single Answer (Listening)",
    faTitle: "چهارگزینه‌ای تک‌پاسخی شنیداری (MCS-L — Single Answer)",
    shortDesc:
      "Listen to a short audio clip and choose the single best answer to the prompt.",
    faDesc:
      "گوش دادن به فایل صوتی کوتاه و انتخاب تنها یک گزینه صحیح (بدون نمره منفی).",
    timeGuide: "1 Correct Option • Fast Pick",
    scoringCriteriaFa: [
      "بدون نمره منفی: حتی اگر شک دارید حتماً یک گزینه را انتخاب کنید و سریع به سوال بعد بروید تا زمان برای WFD بماند.",
      "تمرکز بر هدف اصلی گوینده یا علت رویداد مطرح‌شده در صوت.",
    ],
  },
  {
    slug: "select-missing-word",
    abbr: "SMW",
    skill: "listening",
    codeBadge: "SMW • Beep Completion",
    priorityBadge: "⚡ Fast 45s Task",
    integratedBoostBadge: "Boosts: Listening Only",
    stars: 2,
    title: "Select Missing Word",
    faTitle: "انتخاب کلمه/عبارت جایگزین بوق (SMW — Select Missing Word)",
    shortDesc:
      "The final word or phrase of the audio is replaced by a beep. Select the option that logically completes it.",
    faDesc:
      "کلمه یا عبارت پایانی فایل صوتی با صدای بوق جایگزین شده است؛ گزینه‌ای که از نظر معنایی و گرامری جمله را کامل می‌کند انتخاب نمایید.",
    timeGuide: "End Beep • 1 Correct Option",
    scoringCriteriaFa: [
      "توجه ویژه به جمله آخر و کلمات ربط قبل از بوق (مثلاً however، therefore، instead of).",
      "بدون نمره منفی: بلافاصله پس از بوق گزینه مناسب را انتخاب و تایید کنید.",
    ],
  },
  {
    slug: "highlight-incorrect-words",
    abbr: "HIW",
    skill: "listening",
    codeBadge: "HIW • Listening & Reading",
    priorityBadge: "🔥 High Priority (Negative Marking)",
    integratedBoostBadge: "Boosts: Listening + Reading",
    stars: 4,
    title: "Highlight Incorrect Words",
    faTitle: "یافتن کلمات مغایر با فایل صوتی (HIW — Highlight Incorrect Words)",
    shortDesc:
      "Follow the transcript while listening to the audio and click on words that differ from what the speaker says.",
    faDesc:
      "حرکت دادن نشانگر ماوس روی کلمات متن هم‌زمان با پخش صدا و کلیک روی ۴ تا ۶ کلمه‌ای که گوینده متفاوت از متن می‌خواند.",
    timeGuide: "Live Tracking • +1 / -1 Scoring",
    scoringCriteriaFa: [
      "قانون نمره منفی: هر کلمه مغایر که درست هایلایت شود +۱ و هر کلمه سالم که به اشتباه کلیک شود -۱ نمره دارد (حداقل ۰).",
      "پیش از شروع صدا، در ۱۰ ثانیه آمادگی چشم خود را روی اسامی، افعال و صفت‌های متن ببرید و هم‌زمان با صدای گوینده خط به خط جلو بروید.",
    ],
  },
  {
    slug: "write-from-dictation",
    abbr: "WFD",
    skill: "listening",
    codeBadge: "WFD • King of PTE",
    priorityBadge: "🔥🔥 Highest Priority in Exam",
    integratedBoostBadge: "Boosts: Listening + Writing (Word-by-Word)",
    stars: 5,
    title: "Write from Dictation",
    faTitle: "دیکته‌نویسی جملات پایانی (WFD — Write from Dictation)",
    shortDesc:
      "Listen to a single sentence played via audio and type it out word-for-word with exact spelling.",
    faDesc:
      "مهم‌ترین تسک کل آزمون PTE Core در انتهای بخش Listening: هر کلمه صحیح ۱ نمره مستقیم به Listening و Writing می‌دهد.",
    timeGuide: "1 Sentence • Word-by-Word Score",
    scoringCriteriaFa: [
      "نمره‌دهی کلمه‌به‌کلمه: هر کلمه‌ای که با املای درست بنویسید ۱ نمره کامل دارد.",
      "حرف بزرگ اول جمله و نقطه پایانی: همیشه جمله را با حرف بزرگ (Capital Letter) شروع کنید و در انتها نقطه بگذارید.",
    ],
  },
];

// ===========================================================================
// COMPLETE SEED QUESTION BANK (50+ Rich PTE Core Practice Items)
// ===========================================================================
export const PTE_CORE_QUESTIONS_BANK: PteQuestionItem[] = [
  // =========================================================================
  // 1. SPEAKING — READ ALOUD (5 Items)
  // =========================================================================
  {
    id: "pte-ra-1",
    moduleSlug: "read-aloud",
    skill: "speaking",
    title: "Northern Renewable Micro-Grids",
    faTitle: "ریزشبکه‌های انرژی پاک در جوامع شمالی کانادا",
    levelBadge: "CLB 9+",
    prepSeconds: 35,
    recordOrWorkSeconds: 40,
    readAloudOrAudioText:
      "Transitioning remote northern communities from diesel generators to solar and wind micro-grids requires substantial initial investment. Nevertheless, long-term operational savings and dramatic reductions in carbon emissions make clean energy infrastructure an urgent priority for regional policymakers.",
    scoringNotesFa:
      "کلمات کلیدی چندسیلابی: Transitioning، generators، substantial، operational، infrastructure، policymakers. در ویرگول بعد از Nevertheless مکث کوتاه طبیعی داشته باشید.",
  },
  {
    id: "pte-ra-2",
    moduleSlug: "read-aloud",
    skill: "speaking",
    title: "Flexible Hybrid Workplaces in Canada",
    faTitle: "سیاست‌های کار ترکیبی (حضوری و دورکاری) در شرکت‌های کانادایی",
    levelBadge: "CLB 9",
    prepSeconds: 35,
    recordOrWorkSeconds: 40,
    readAloudOrAudioText:
      "Many Canadian organizations have adopted hybrid scheduling models that allow staff to split their week between home offices and central headquarters. Human resource directors report that flexible arrangements significantly improve employee retention while reducing daily commuter traffic across metropolitan corridors.",
    scoringNotesFa:
      "به تلفظ دقیق پسوندهای جمع در organizations، models، offices، arrangements و corridors دقت کنید.",
  },
  {
    id: "pte-ra-3",
    moduleSlug: "read-aloud",
    skill: "speaking",
    title: "Urban Tree Canopies & Heat Islands",
    faTitle: "نقش پوشش درختان شهری در کاهش جزایر گرمایی",
    levelBadge: "CLB 9+",
    prepSeconds: 35,
    recordOrWorkSeconds: 40,
    readAloudOrAudioText:
      "Expanding urban tree canopies is one of the most cost-effective strategies for cooling densely populated neighborhoods during summer heatwaves. In addition to shading asphalt streets, mature street trees absorb stormwater runoff and filter microscopic pollutants from the surrounding atmosphere.",
    scoringNotesFa:
      "گروه‌بندی عبارات (Chunking): Expanding urban tree canopies / is one of the most cost-effective strategies / for cooling densely populated neighborhoods.",
  },
  {
    id: "pte-ra-4",
    moduleSlug: "read-aloud",
    skill: "speaking",
    title: "Digital Health Records & Patient Privacy",
    faTitle: "پرونده‌های سلامت الکترونیک و حفاظت از اطلاعات بیماران",
    levelBadge: "CLB 10",
    prepSeconds: 35,
    recordOrWorkSeconds: 40,
    readAloudOrAudioText:
      "Modernizing provincial healthcare databases enables physicians and pharmacists to coordinate prescriptions instantaneously across clinics. However, cybersecurity specialists emphasize that strict encryption protocols and routine staff training remain essential to safeguard confidential medical histories against unauthorized access.",
    scoringNotesFa:
      "کلمه instantaneously و unauthorized را در ۳۵ ثانیه زمان آمادگی دو بار با صدای بلند تمرین کنید تا هنگام ضبط تپق نزنید.",
  },
  {
    id: "pte-ra-5",
    moduleSlug: "read-aloud",
    skill: "speaking",
    title: "Apprenticeship Grants in Skilled Trades",
    faTitle: "کمک‌هزینه‌های کارآموزی در مشاغل فنی و مهندسی",
    levelBadge: "CLB 8+",
    prepSeconds: 35,
    recordOrWorkSeconds: 40,
    readAloudOrAudioText:
      "To address ongoing labor shortages in residential construction, provincial ministries have expanded financial grants for registered apprentices in electrical, plumbing, and carpentry trades. Graduates who complete their certification within four years also qualify for tool allowances and tax credits.",
    scoringNotesFa:
      "در لیست سه تایی electrical, plumbing, and carpentry آهنگ صدا را در دو مورد اول کمی بالا و در carpentry پایین بیاورید.",
  },

  // =========================================================================
  // 2. SPEAKING — REPEAT SENTENCE (5 Items)
  // =========================================================================
  {
    id: "pte-rs-1",
    moduleSlug: "repeat-sentence",
    skill: "speaking",
    title: "Safety Orientation Mandatory Attendance",
    faTitle: "حضور الزامی در جلسه توجیهی ایمنی کارگاه",
    levelBadge: "CLB 9",
    prepSeconds: 3,
    recordOrWorkSeconds: 15,
    readAloudOrAudioText:
      "All new warehouse employees must attend the safety orientation before operating heavy machinery.",
    scoringNotesFa:
      "جمله ۱۳ کلمه‌ای است؛ آن را به ۳ بخش ذهنی تقسیم کنید: All new warehouse employees / must attend the safety orientation / before operating heavy machinery.",
  },
  {
    id: "pte-rs-2",
    moduleSlug: "repeat-sentence",
    skill: "speaking",
    title: "Parking Permit Renewal Deadline",
    faTitle: "مهلت تمدید مجوز پارکینگ کارکنان",
    levelBadge: "CLB 8+",
    prepSeconds: 3,
    recordOrWorkSeconds: 15,
    readAloudOrAudioText:
      "Please submit your parking permit renewal form to the reception desk by Friday afternoon.",
    scoringNotesFa:
      "دقت به حروف اضافه: to the reception desk و by Friday afternoon.",
  },
  {
    id: "pte-rs-3",
    moduleSlug: "repeat-sentence",
    skill: "speaking",
    title: "Quarterly Financial Report Revision",
    faTitle: "بازنگری گزارش مالی فصلی پیش از جلسه هیئت‌مدیره",
    levelBadge: "CLB 10",
    prepSeconds: 3,
    recordOrWorkSeconds: 15,
    readAloudOrAudioText:
      "The accounting department revised the quarterly budget forecast prior to the board meeting.",
    scoringNotesFa:
      "به ادای دقیق -ed در revised و عبارت ربطی prior to دقت کنید.",
  },
  {
    id: "pte-rs-4",
    moduleSlug: "repeat-sentence",
    skill: "speaking",
    title: "Community Center Swimming Pool Closure",
    faTitle: "تعطیلی موقت استخر مجموعه ورزشی محله برای تعمیرات",
    levelBadge: "CLB 9",
    prepSeconds: 3,
    recordOrWorkSeconds: 15,
    readAloudOrAudioText:
      "The indoor swimming pool will remain closed for routine maintenance throughout next weekend.",
    scoringNotesFa:
      "عبارت کلیدی: will remain closed / for routine maintenance / throughout next weekend.",
  },
  {
    id: "pte-rs-5",
    moduleSlug: "repeat-sentence",
    skill: "speaking",
    title: "Public Library Digital Borrowing",
    faTitle: "امانت گرفتن کتاب‌های صوتی با کارت کتابخانه عمومی",
    levelBadge: "CLB 9",
    prepSeconds: 3,
    recordOrWorkSeconds: 15,
    readAloudOrAudioText:
      "Residents with a valid library card can download audiobooks and magazines free of charge.",
    scoringNotesFa:
      "ساختار پایانی free of charge و جمع بودن audiobooks and magazines را دقیق ادا کنید.",
  },

  // =========================================================================
  // 3. SPEAKING — DESCRIBE IMAGE (4 Items: Bar, Line, Map, Process)
  // =========================================================================
  {
    id: "pte-di-1",
    moduleSlug: "describe-image",
    skill: "speaking",
    title: "Canadian Urban Commuter Modes (2015 vs. 2025)",
    faTitle: "نمودار ستونی مقایسه روش‌های حمل‌ونقل شهری کانادا",
    levelBadge: "CLB 9+",
    prepSeconds: 25,
    recordOrWorkSeconds: 40,
    chartData: {
      chartType: "bar",
      chartTitle: "Urban Commuter Transport Share: 2015 vs. 2025 (%)",
      unitLabel: "% of Daily Commuters",
      series1Name: "2015",
      series2Name: "2025",
      series: [
        { label: "Private Car", value1: 62, value2: 44 },
        { label: "Public Transit", value1: 28, value2: 41 },
        { label: "Cycling & E-Bikes", value1: 5, value2: 10 },
        { label: "Walking", value1: 5, value2: 5 },
      ],
    },
    keyPoints: [
      "Title: Urban Commuter Transport Share comparing 2015 and 2025",
      "Highest shift: Private Car dropped from 62% in 2015 to 44% in 2025",
      "Major growth: Public Transit rose sharply from 28% to 41%",
      "Cycling & E-Bikes doubled from 5% to 10%, while Walking stayed constant at 5%",
    ],
    modelAnswer:
      "This bar chart illustrates the percentage breakdown of urban commuter transport modes in Canada between 2015 and 2025. Most notably, private car usage declined significantly from 62 percent in 2015 to 44 percent in 2025. In contrast, public transit experienced dramatic growth, rising from 28 percent to 41 percent over the same decade. Meanwhile, cycling and e-bikes doubled from 5 percent to 10 percent, while walking remained unchanged at 5 percent. Overall, the chart demonstrates a clear shift away from private vehicles toward sustainable public transit.",
    scoringNotesFa:
      "در ۴۰ ثانیه حتماً عنوان، کاهش خودرو شخصی (۶۲٪ به ۴۴٪)، جهش حمل‌ونقل عمومی (۲۸٪ به ۴۱٪) و یک جمله نتیجه‌گیری کلی با Overall بیان کنید.",
  },
  {
    id: "pte-di-2",
    moduleSlug: "describe-image",
    skill: "speaking",
    title: "Monthly Residential Solar Generation (kWh)",
    faTitle: "نمودار خطی تولید برق خورشیدی خانگی در طول سال",
    levelBadge: "CLB 9+",
    prepSeconds: 25,
    recordOrWorkSeconds: 40,
    chartData: {
      chartType: "line",
      chartTitle: "Average Monthly Rooftop Solar Output in Ontario (kWh)",
      unitLabel: "Kilowatt-hours (kWh)",
      series: [
        { label: "Jan", value1: 240 },
        { label: "Mar", value1: 580 },
        { label: "May", value1: 890 },
        { label: "Jul", value1: 1020 },
        { label: "Sep", value1: 710 },
        { label: "Nov", value1: 290 },
      ],
    },
    keyPoints: [
      "Title: Average Monthly Rooftop Solar Output in Ontario measured in kilowatt-hours",
      "Peak production occurs in July at 1,020 kWh, followed by May at 890 kWh",
      "Lowest generation occurs in winter: January (240 kWh) and November (290 kWh)",
      "Overall trend: Bell-shaped seasonal curve peaking in mid-summer",
    ],
    modelAnswer:
      "The line graph depicts the average monthly rooftop solar electricity generation in Ontario, measured in kilowatt-hours from January to November. Generation begins at a seasonal low of 240 kilowatt-hours in January before climbing steadily through spring to reach 580 in March and 890 in May. Output peaks in July at 1,020 kilowatt-hours due to longer summer daylight hours. Subsequently, production declines to 710 in September and drops to 290 kilowatt-hours in November. Overall, solar output follows a strong seasonal bell curve.",
    scoringNotesFa:
      "در نمودارهای خطی از افعال توصیف روند مانند climbs steadily، peaks at 1,020 in July و declines sharply in autumn استفاده کنید.",
  },
  {
    id: "pte-di-3",
    moduleSlug: "describe-image",
    skill: "speaking",
    title: "Community Innovation Hub — Ground Floor Layout Map",
    faTitle: "نقشه پلان طبقه همکف مرکز نوآوری و کتابخانه محلی",
    levelBadge: "CLB 10",
    prepSeconds: 25,
    recordOrWorkSeconds: 40,
    chartData: {
      chartType: "map",
      chartTitle: "Floor Plan: Westside Community Innovation Hub",
      unitLabel: "Spatial Layout",
      series: [
        { label: "North-West: Quiet Digital Library", value1: 35, tag: "Top Left" },
        { label: "North-East: 3D Printing Maker Lab", value1: 30, tag: "Top Right" },
        { label: "Center: Reception & Atrium Café", value1: 20, tag: "Center" },
        { label: "South: Main Entrance & Auditorium", value1: 15, tag: "Bottom" },
      ],
    },
    keyPoints: [
      "Main Entrance and 150-seat Auditorium are located along the southern section",
      "Reception Desk and Atrium Café sit right in the center of the building",
      "Quiet Digital Library is in the north-west corner (top left)",
      "3D Printing Maker Lab is located in the north-east wing (top right)",
    ],
    modelAnswer:
      "This layout map illustrates the ground floor plan of the Westside Community Innovation Hub. Visitors enter through the Main Entrance at the southern end of the building, right next to the auditorium. Directly in the center of the floor plan is the reception desk and an atrium café that connects all wings. Moving to the northern half, the Quiet Digital Library is situated in the north-west corner, while the 3D Printing Maker Lab occupies the north-east section. Overall, the layout separates quiet study zones from noisy collaborative areas.",
    scoringNotesFa:
      "در توصیف نقشه‌ها (Layout Maps) از جهات جغرافیایی (northern, southern, north-west, in the center, adjacent to) استفاده کنید.",
  },
  {
    id: "pte-di-4",
    moduleSlug: "describe-image",
    skill: "speaking",
    title: "Closed-Loop Glass Bottle Recycling Process",
    faTitle: "نمودار فرآیند چرخه بازیافت بطری‌های شیشه‌ای",
    levelBadge: "CLB 9",
    prepSeconds: 25,
    recordOrWorkSeconds: 40,
    chartData: {
      chartType: "process",
      chartTitle: "4-Stage Closed-Loop Glass Bottle Recycling Process",
      unitLabel: "Process Stages",
      series: [
        { label: "Stage 1: Consumer Deposit Return", value1: 25, tag: "Collection" },
        { label: "Stage 2: Optical Color Sorting", value1: 50, tag: "Sorting" },
        { label: "Stage 3: Crushing into Cullet & Melting (1500°C)", value1: 75, tag: "Furnace" },
        { label: "Stage 4: Molding & Refilling at Local Brewery", value1: 100, tag: "Reuse" },
      ],
    },
    keyPoints: [
      "Stage 1: Consumers return empty glass bottles to retail deposit kiosks",
      "Stage 2: Automated optical sensors sort bottles by color (clear, green, amber)",
      "Stage 3: Glass is crushed into cullet and melted in a furnace at 1,500 degrees Celsius",
      "Stage 4: New bottles are molded and refilled, completing the closed-loop cycle",
    ],
    modelAnswer:
      "This process diagram outlines the four stages of closed-loop glass bottle recycling. In the first stage, consumers return used bottles to retail deposit collection points. Second, the bottles are transported to a facility where optical sensors sort them by color. In the third stage, the sorted glass is crushed into cullet and melted inside a high-temperature furnace at 1,500 degrees Celsius. Finally, in stage four, the molten glass is molded into brand-new bottles and refilled at local beverage plants, creating a sustainable circular process.",
    scoringNotesFa:
      "برای نمودارهای فرآیندی (Process Diagrams) از عبارت‌های ترتیبی First, In the second stage, Subsequently و Finally استفاده کنید.",
  },

  // =========================================================================
  // 4. SPEAKING — RESPOND TO A SITUATION (5 Items)
  // =========================================================================
  {
    id: "pte-rts-1",
    moduleSlug: "respond-to-situation",
    skill: "speaking",
    title: "Requesting a Deadline Extension for a Client Report",
    faTitle: "درخواست تمدید ۲ روزه مهلت تحویل گزارش از مدیر بخش",
    levelBadge: "CLB 9+",
    prepSeconds: 20,
    recordOrWorkSeconds: 40,
    promptText:
      "You are working on a quarterly market analysis report due tomorrow morning, but the finance team just sent updated sales figures that require recalculating all charts. Leave a voice message for your supervisor, Mr. Morales, explaining the situation and asking for a 48-hour extension.",
    faPromptTranslation:
      "شما در حال آماده‌سازی گزارش تحلیل بازار برای فردا صبح هستید، اما تیم مالی به‌تازگی ارقام جدیدی فرستاده که نیازمند محاسبه مجدد تمام نمودارهاست. برای سرپرست خود (آقای مورالس) پیام صوتی بگذارید، علت را توضیح دهید و ۴۸ ساعت مهلت بیشتر بخواهید.",
    readAloudOrAudioText:
      "You are working on a quarterly market analysis report due tomorrow morning, but the finance team just sent updated sales figures that require recalculating all charts. Leave a voice message for your supervisor, Mr. Morales, explaining the situation and asking for a 48-hour extension.",
    modelAnswer:
      "Good afternoon, Mr. Morales. I'm calling to give you a quick update on the quarterly market analysis report scheduled for tomorrow morning. Just an hour ago, the finance department sent over revised fourth-quarter sales figures, which means I need to recalculate our revenue tables and update the visual charts so our presentation is 100% accurate. Because of this last-minute data revision, would it be possible to extend the deadline by 48 hours to Thursday morning? Meanwhile, I can email you the executive summary draft by 5 PM today. Thank you for understanding!",
    scoringNotesFa:
      "نکات کلیدی نمره کامل: ۱) خطاب رسمی (Good afternoon, Mr. Morales)، ۲) ذکر علت دقیق (revised finance data)، ۳) درخواست مشخص (48-hour extension) و پیشنهاد جبرانی.",
  },
  {
    id: "pte-rts-2",
    moduleSlug: "respond-to-situation",
    skill: "speaking",
    title: "Reporting a Heating Issue to Your Building Manager",
    faTitle: "اطلاع دادن خرابی رادیاتور شوفاژ آپارتمان به مدیر ساختمان",
    levelBadge: "CLB 9",
    prepSeconds: 20,
    recordOrWorkSeconds: 40,
    promptText:
      "It is winter and the heating radiator in your apartment bedroom stopped working last night. Call your building superintendent, Ms. Tremblay, describe the issue, and arrange a time for a technician to inspect the unit today.",
    faPromptTranslation:
      "فصل زمستان است و رادیاتور شوفاژ اتاق خواب آپارتمان شما از دیشب از کار افتاده است. با مدیر ساختمان (خانم ترامبلی) تماس بگیرید، مشکل را شرح دهید و برای بازدید تکنسین در امروز هماهنگ کنید.",
    readAloudOrAudioText:
      "It is winter and the heating radiator in your apartment bedroom stopped working last night. Call your building superintendent, Ms. Tremblay, describe the issue, and arrange a time for a technician to inspect the unit today.",
    modelAnswer:
      "Hi Ms. Tremblay, this is Amir calling from Apartment 408. I'm reaching out because the heating radiator in my bedroom completely stopped working last night, and with the freezing temperatures outside, the room has become quite cold. I checked the thermostat valve, but the pipe remains ice-cold. Could you please send an HVAC technician to inspect the radiator sometime today? I will be working from home until 3:00 PM, or I can authorize maintenance to enter with the master key if they come later. Thanks so much for your prompt help!",
    scoringNotesFa:
      "معرفی شماره واحد (Apartment 408)، شرح مشکل، و ارائه ساعت دقیق حضور در منزل برای ورود تعمیرکار.",
  },
  {
    id: "pte-rts-3",
    moduleSlug: "respond-to-situation",
    skill: "speaking",
    title: "Returning a Defective Espresso Machine to a Store",
    faTitle: "درخواست تعویض دستگاه اسپرسوساز معیوب از خدمات مشتریان فروشگاه",
    levelBadge: "CLB 9",
    prepSeconds: 20,
    recordOrWorkSeconds: 40,
    promptText:
      "You bought a new espresso machine online three days ago, but when you unpacked it, the water reservoir was cracked and leaking. Speak to the store's customer service manager to explain the defect and request an immediate replacement.",
    faPromptTranslation:
      "سه روز پیش یک دستگاه اسپرسوساز آنلاین خریده‌اید، اما هنگام باز کردن جعبه متوجه شدید مخزن آب آن ترک خورده و نشتی دارد. با مدیر خدمات مشتریان فروشگاه صحبت کنید و درخواست تعویض فوری بدهید.",
    readAloudOrAudioText:
      "You bought a new espresso machine online three days ago, but when you unpacked it, the water reservoir was cracked and leaking. Speak to the store's customer service manager to explain the defect and request an immediate replacement.",
    modelAnswer:
      "Hello, I'm calling regarding order number 7842 for the stainless-steel espresso machine I purchased from your website three days ago. Unfortunately, when I unboxed the appliance this morning and filled the tank, I discovered a large crack along the bottom of the water reservoir causing water to leak onto my counter. Since the machine arrived damaged right out of the box, I would like to request a free replacement unit along with a prepaid return shipping label. I have already taken photos of the crack and the receipt.",
    scoringNotesFa:
      "لحن محترمانه اما قاطع (Polite yet firm): ذکر شماره سفارش، توضیح خرابی مخزن آب، و درخواست تعویض بدون هزینه ارسال.",
  },
  {
    id: "pte-rts-4",
    moduleSlug: "respond-to-situation",
    skill: "speaking",
    title: "Apologizing to a Friend for Missing a Dinner Party",
    faTitle: "عذرخواهی از دوست بابت جا ماندن از مهمانی شام به دلیل تاخیر قطار",
    levelBadge: "CLB 8+",
    prepSeconds: 20,
    recordOrWorkSeconds: 40,
    promptText:
      "You were supposed to attend your close friend Chloe's birthday dinner tonight, but your commuter train has been halted on the tracks due to a signal failure. Call Chloe to apologize, explain why you are stuck, and suggest making it up to her this weekend.",
    faPromptTranslation:
      "قرار بود امشب در شام تولد دوست صمیمی‌تان (کلوئی) شرکت کنید، اما قطار شهری به دلیل نقص فنی سیگنال روی ریل متوقف شده است. با کلوئی تماس بگیرید، عذرخواهی کنید و پیشنهاد دهید آخر هفته جبران کنید.",
    readAloudOrAudioText:
      "You were supposed to attend your close friend Chloe's birthday dinner tonight, but your commuter train has been halted on the tracks due to a signal failure. Call Chloe to apologize, explain why you are stuck, and suggest making it up to her this weekend.",
    modelAnswer:
      "Hey Chloe! Happy birthday! Listen, I am so incredibly sorry, but I'm currently stuck on the commuter train between stations because of an unexpected signal failure on the tracks. The conductor just announced that we won't be moving for at least another forty-five minutes, so there's no way I'll make it to the restaurant in time for dinner. I feel terrible missing your celebration! Please let me make it up to you this Saturday—my treat for brunch at your favorite café downtown!",
    scoringNotesFa:
      "در این سناریو مخاطب دوست صمیمی است؛ بنابراین لحن باید گرم و صمیمی (Hey Chloe! / I feel terrible / my treat for brunch) باشد.",
  },
  {
    id: "pte-rts-5",
    moduleSlug: "respond-to-situation",
    skill: "speaking",
    title: "Welcoming a New Intern on Their First Day",
    faTitle: "خوش‌آمدگویی و راهنمایی کارآموز جدید در روز اول کاری",
    levelBadge: "CLB 9+",
    prepSeconds: 20,
    recordOrWorkSeconds: 40,
    promptText:
      "A new marketing intern, Lucas, has just arrived at your office for his first day, but the team manager is stuck in a client call. Welcome Lucas, explain where he can set up his laptop, and outline the schedule for this morning.",
    faPromptTranslation:
      "کارآموز جدید بخش مارکتینگ (لوکاس) در اولین روز کاری‌اش وارد دفتر شده اما مدیر تیم در جلسه تلفنی است. به او خوش‌آمد بگویید، میز کارش را نشان دهید و برنامه صبح امروز را توضیح دهید.",
    readAloudOrAudioText:
      "A new marketing intern, Lucas, has just arrived at your office for his first day, but the team manager is stuck in a client call. Welcome Lucas, explain where he can set up his laptop, and outline the schedule for this morning.",
    modelAnswer:
      "Hi Lucas, welcome to the marketing team! We're thrilled to have you on board. Our manager, Elena, is currently wrapping up an urgent client call, so she asked me to get you settled in. You can set up your laptop at the desk right by the window, and the IT welcome packet on your chair has your Wi-Fi credentials. At 10:00 AM, I'll give you a quick tour of the floor, and at 11:00 AM you'll join our weekly creative brainstorming meeting. Let me grab you a coffee!",
    scoringNotesFa:
      "لحن حرفه‌ای و صمیمی همکارانه (Collegial tone) با ذکر سه مورد خواسته شده: خوش‌آمدگویی، محل استقرار لپ‌تاپ و برنامه صبح.",
  },

  // =========================================================================
  // 5. WRITING — SUMMARIZE WRITTEN TEXT (4 Items: 25–50 words, 10 mins)
  // =========================================================================
  {
    id: "pte-swt-1",
    moduleSlug: "summarize-written-text",
    skill: "writing",
    title: "Modular Mass-Timber Construction in Canadian Cities",
    faTitle: "ساخت‌وساز پیش‌ساخته با چوب مهندسی‌شده (Mass Timber) در کانادا",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 600,
    wordMin: 25,
    wordMax: 50,
    passageText:
      "Across Canadian metropolitan centers, architects and municipal planners are increasingly turning to cross-laminated mass timber as a sustainable alternative to conventional steel and concrete for mid-rise residential buildings. Manufactured in precision factories from sustainably harvested spruce and pine, mass-timber panels lock away atmospheric carbon while offering fire-resistance ratings comparable to traditional materials. Because wall and floor modules arrive on-site pre-cut with window and plumbing openings, construction crews can assemble a twelve-story apartment complex nearly thirty percent faster and with minimal neighborhood noise. However, industry analysts note that widespread adoption still faces hurdles, including higher upfront insurance premiums and a shortage of structural engineers trained in timber building codes.",
    keyPoints: [
      "Mass timber is a sustainable, carbon-storing alternative to steel and concrete",
      "Prefabricated panels speed up mid-rise construction by 30% and reduce noise",
      "Challenges include higher insurance costs and a shortage of trained engineers",
    ],
    modelAnswer:
      "Canadian cities are adopting prefabricated mass timber for mid-rise housing because it reduces carbon emissions and accelerates construction by thirty percent, although high insurance premiums and a shortage of specialized engineers still limit widespread implementation.",
    scoringNotesFa:
      "نمونه پاسخ بالا دقیقاً ۳۵ کلمه است (در بازه طلایی ۲۵ تا ۵۰ کلمه) و هر ۳ بخش متن (موضوع، مزایا و چالش پایانی) را با حروف ربط because و although پوشش داده است.",
  },
  {
    id: "pte-swt-2",
    moduleSlug: "summarize-written-text",
    skill: "writing",
    title: "Right-to-Disconnect Legislation & Employee Well-Being",
    faTitle: "قانون «حق قطع ارتباط کاری پس از ساعت اداری» و سلامت روان کارکنان",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 600,
    wordMin: 25,
    wordMax: 50,
    passageText:
      "As smartphones and cloud collaboration platforms have blurred the boundary between professional duties and personal life, several provinces have introduced 'right-to-disconnect' policies requiring employers with more than twenty-five staff members to establish clear after-hours communication rules. Occupational health researchers have long warned that constant evening emails prevent psychological recovery, leading to chronic sleep disruption and elevated turnover rates. Companies that have voluntarily silenced non-urgent server notifications after 6:00 PM report higher daytime focus and stronger job satisfaction. Nevertheless, global firms operating across multiple time zones argue that rigid restrictions can delay client support unless flexible shift handovers are implemented.",
    keyPoints: [
      "Provinces have introduced right-to-disconnect policies to curb after-hours emails",
      "Disconnecting after work prevents burnout and boosts daytime productivity",
      "Global firms operating across time zones require flexible shift handovers",
    ],
    modelAnswer:
      "Provincial right-to-disconnect policies protect employees from after-hours digital fatigue and improve daytime productivity, yet multinational companies operating across time zones must implement flexible shift handovers to maintain responsive client support.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۳۰ کلمه. توجه کنید که در PTE Core هم استفاده از یک جمله مرکب با ، yet / ، whereas و هم استفاده از دو جمله کوتاه مجاز است.",
  },
  {
    id: "pte-swt-3",
    moduleSlug: "summarize-written-text",
    skill: "writing",
    title: "Urban Vertical Farming in Northern Climates",
    faTitle: "کشاورزی عمودی سرپوشیده برای تامین سبزیجات تازه در زمستان کانادا",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 600,
    wordMin: 25,
    wordMax: 50,
    passageText:
      "Because harsh winter temperatures shorten the outdoor growing season across much of Canada, supermarkets historically relied on leafy greens trucked thousands of kilometers from California and Mexico. In response, agri-tech startups have converted vacant urban warehouses into climate-controlled vertical farms using hydroponic nutrient mist and energy-efficient LED spectrum lighting. These indoor facilities use ninety-five percent less water than conventional field agriculture, eliminate chemical pesticides, and deliver harvest-fresh produce to local grocers year-round. Despite these environmental advantages, high electricity expenses limit vertical farms primarily to fast-growing herbs and salad greens rather than staple grain crops.",
    keyPoints: [
      "Hydroponic vertical farms provide fresh local produce during Canadian winters",
      "They save 95% of water and eliminate pesticides and long-distance transport",
      "High electricity costs restrict production to leafy greens rather than staple grains",
    ],
    modelAnswer:
      "Indoor vertical farms enable year-round local vegetable production in Canada while conserving ninety-five percent of water and eliminating pesticides, though high electricity costs restrict cultivation mainly to leafy greens.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۲۹ کلمه. تمامی نکات کلیدی بدون کپی کردن مستقیم جملات طولانی متن، بازنویسی (Paraphrase) شده‌اند.",
  },
  {
    id: "pte-swt-4",
    moduleSlug: "summarize-written-text",
    skill: "writing",
    title: "Congestion Pricing & Bus Rapid Transit Corridors",
    faTitle: "عوارض ترافیکی مرکز شهر و تامین بودجه خطوط اتوبوس تندرو",
    levelBadge: "CLB 10",
    recordOrWorkSeconds: 600,
    wordMin: 25,
    wordMax: 50,
    passageText:
      "Urban transportation economists increasingly recommend peak-hour congestion pricing as a dual solution for metropolitan gridlock and transit underfunding. By charging private motorists a modest fee to enter downtown commercial zones between 7:00 AM and 6:00 PM, municipalities can discourage solo car trips while generating dedicated revenue to expand high-frequency bus rapid transit. Cities that have implemented such zones have recorded twenty percent faster bus speeds and measurable improvements in downtown air quality. To ensure social equity, however, policymakers must pair congestion charges with discounted transit passes for low-income suburban commuters and exemptions for mobility-impaired residents.",
    keyPoints: [
      "Peak-hour congestion pricing reduces downtown traffic and funds bus rapid transit",
      "It improves bus speeds by 20% and enhances urban air quality",
      "Equity requires transit discounts for low-income commuters and disability exemptions",
    ],
    modelAnswer:
      "Downtown congestion pricing reduces peak-hour traffic, improves air quality, and funds faster public transit; however, cities must provide low-income transit discounts and disability exemptions to ensure social fairness.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۲۸ کلمه. استفاده از نقطه ویرگول (; however,) یکی از بهترین تکنیک‌ها برای کسب نمره کامل گرامر در Summarize Written Text است.",
  },

  // =========================================================================
  // 6. WRITING — WRITE EMAIL (4 Items: 80–120 words, 9 mins)
  // =========================================================================
  {
    id: "pte-we-1",
    moduleSlug: "write-email",
    skill: "writing",
    title: "Suggesting Improvements to the Employee Wellness Program",
    faTitle: "ایمیل به بخش منابع انسانی برای پیشنهاد بهبود برنامه سلامت کارکنان",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 540,
    wordMin: 80,
    wordMax: 120,
    promptText:
      "Your company's Human Resources director, Ms. Brenda Alvarez, has invited staff feedback on how to improve the annual Employee Wellness Program. Write an email to Ms. Alvarez (80–120 words) in which you:",
    faPromptTranslation:
      "مدیر منابع انسانی شرکت شما (خانم برندا آلوارز) از کارکنان خواسته پیشنهادهای خود را برای ارتقای «برنامه سلامت سالانه کارکنان» ارسال کنند. ایمیلی بین ۸۰ تا ۱۲۰ کلمه به او بنویسید که شامل ۳ مورد زیر باشد:",
    emailBullets: [
      "Express appreciation for a specific wellness activity offered last year.",
      "Identify one current health challenge faced by desk-bound staff.",
      "Propose two practical new initiatives for this year's budget.",
    ],
    modelAnswer:
      "Dear Ms. Alvarez,\n\nI am writing to share my suggestions for the upcoming Employee Wellness Program. First, I would like to thank your department for organizing last autumn's mindfulness workshops, which helped our team manage project stress effectively.\n\nHowever, because most staff members now spend over seven hours a day seated at computer monitors, many colleagues are experiencing chronic back strain and eye fatigue.\n\nTo address this issue within this year's budget, I recommend offering subsidized ergonomic standing-desk converters and partnering with a local fitness studio to host twice-weekly lunchtime stretching classes.\n\nThank you for valuing employee well-being.\n\nSincerely,\nAlex Morgan",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۱۰۳ کلمه (دقیقاً در بازه ۸۰ تا ۱۲۰ کلمه). هر بولت‌پوینت در یک پاراگراف کوتاه و شفاف پوشش داده شده است.",
  },
  {
    id: "pte-we-2",
    moduleSlug: "write-email",
    skill: "writing",
    title: "Requesting Community Library Space for a Coding Club",
    faTitle: "درخواست رزرو اتاق جلسات کتابخانه محله برای باشگاه برنامه‌نویسی نوجوانان",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 540,
    wordMin: 80,
    wordMax: 120,
    promptText:
      "You are a volunteer software engineer who wants to launch a free weekend coding workshop for local high school students. Write an email to the Oakville Public Library director, Mr. David Grant (80–120 words), in which you:",
    faPromptTranslation:
      "شما یک مهندس نرم‌افزار داوطلب هستید که می‌خواهید کارگاه رایگان برنامه‌نویسی آخر هفته برای دانش‌آموزان دبیرستانی محله برگزار کنید. ایمیلی ۸۰ تا ۱۲۰ کلمه‌ای به مدیر کتابخانه عمومی (آقای دیوید گرنت) بنویسید:",
    emailBullets: [
      "Introduce yourself and explain the educational goal of the coding club.",
      "Specify the room, schedule, and equipment you would like to request.",
      "Explain how the workshop will benefit the library and local youth.",
    ],
    modelAnswer:
      "Dear Mr. Grant,\n\nAs a local senior software engineer and long-time library member, I am writing to propose a free introductory Python coding workshop for neighborhood high school students.\n\nI would like to request the use of the second-floor Multimedia Room on Saturday mornings from 10:00 AM to 12:00 PM throughout November, along with access to the overhead projector and Wi-Fi network.\n\nHosting this workshop will empower local teenagers with practical digital skills for future careers while attracting more families to utilize the library's STEM resources.\n\nI look forward to discussing this partnership.\n\nBest regards,\nSamira Rahimi",
    scoringNotesFa:
      "تعداد کلمات: ۹۸ کلمه. لحن رسمی (Dear Mr. Grant ... Best regards) و پوشش کامل هر ۳ بولت‌پوینت.",
  },
  {
    id: "pte-we-3",
    moduleSlug: "write-email",
    skill: "writing",
    title: "Contesting an Incorrect Commercial Utility Bill",
    faTitle: "اعتراض رسمی به قبض برق اشتباه صادرشده برای فروشگاه",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 540,
    wordMin: 80,
    wordMax: 120,
    promptText:
      "You manage a small bakery and just received a monthly electricity bill that is three times higher than normal, even though your bakery was closed for renovations for two weeks. Write an email to Metro Hydro Billing Support (80–120 words) in which you:",
    faPromptTranslation:
      "شما مدیر یک نانوایی کوچک هستید و قبض برق این ماه سه برابر حالت عادی صادر شده، در حالی که مغازه دو هفته برای بازسازی تعطیل بوده است. ایمیلی ۸۰ تا ۱۲۰ کلمه‌ای به پشتیبانی اداره برق بنویسید:",
    emailBullets: [
      "State your account details and describe the billing discrepancy.",
      "Explain why the high consumption figure is impossible for last month.",
      "Request a smart-meter audit and an adjusted invoice before the due date.",
    ],
    modelAnswer:
      "Dear Metro Hydro Billing Support,\n\nI am writing regarding Commercial Account #44910 for Sunrise Bakery to dispute the October electricity invoice of $1,450, which is nearly triple our usual monthly charge.\n\nThis consumption figure is clearly inaccurate because our bakery was completely closed for interior flooring renovations from October 5 to October 19, during which all commercial ovens and refrigerators were unplugged.\n\nCould you please schedule an urgent technician audit of our digital smart meter and issue a corrected invoice prior to the November 15 automatic payment date?\n\nThank you for your prompt assistance.\n\nSincerely,\nDaniel Cho",
    scoringNotesFa:
      "تعداد کلمات: ۹۸ کلمه. استفاده از واژگان دقیق اداری: dispute the invoice، discrepancy، smart-meter audit.",
  },
  {
    id: "pte-we-4",
    moduleSlug: "write-email",
    skill: "writing",
    title: "Inviting a Guest Speaker to a Professional Networking Event",
    faTitle: "دعوت از یک کارآفرین موفق به عنوان سخنران ویژه رویداد شبکه‌سازی",
    levelBadge: "CLB 10",
    recordOrWorkSeconds: 540,
    wordMin: 80,
    wordMax: 120,
    promptText:
      "You are organizing an annual networking evening for newcomer professionals in Vancouver. Write an email to Dr. Priya Nair, founder of a successful green-tech startup (80–120 words), in which you:",
    faPromptTranslation:
      "شما برگزارکننده رویداد سالانه شبکه‌سازی متخصصان تازه‌وارد در ونکوور هستید. ایمیلی ۸۰ تا ۱۲۰ کلمه‌ای به دکتر پریا نایر (بنیان‌گذار یک استارتاپ موفق فناوری سبز) بنویسید:",
    emailBullets: [
      "Invite her to deliver the keynote speech and explain why she was chosen.",
      "Provide the date, venue, and topic focus of the event.",
      "Mention the honorarium and travel arrangements offered by your organization.",
    ],
    modelAnswer:
      "Dear Dr. Nair,\n\nOn behalf of the Vancouver Newcomer Professionals Network, I am delighted to invite you to deliver the twenty-minute keynote address at our Annual Career Summit. Your inspiring journey founding EcoVolt makes you an ideal role model for our members.\n\nThe event will take place on Friday, December 6, from 6:00 PM to 9:00 PM at the Harbour Convention Centre, focusing on sustainable innovation in British Columbia.\n\nOur organization is pleased to offer a $750 speaking honorarium along with complimentary chauffeur transport to and from the venue.\n\nWarm regards,\nNadia Khorasani",
    scoringNotesFa:
      "تعداد کلمات: ۹۵ کلمه. ساختار دعوت‌نامه رسمی با عبارت On behalf of و پوشش دقیق تاریخ، مکان و حق‌الزحمه (honorarium).",
  },

  // =========================================================================
  // 7. READING — R&W: FILL IN THE BLANKS (4 Items: Inline Dropdowns)
  // =========================================================================
  {
    id: "pte-rwfib-1",
    moduleSlug: "rw-fill-blanks",
    skill: "reading",
    title: "Biodegradable Packaging in Canadian Supermarkets",
    faTitle: "بسته‌بندی زیست‌تخریب‌پذیر در زنجیره تامین فروشگاه‌های کانادا",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 180,
    clozePassage:
      "Over the past five years, major Canadian grocery chains have faced mounting pressure from environmentally conscious consumers to {{1}} single-use plastics. While biodegradable alternatives derived from seaweed and agricultural byproducts offer a promising solution, supply chain analysts warn that scaling production remains {{2}} prohibitive for small regional vendors. Consequently, federal regulators have introduced phased tax incentives designed to {{3}} the adoption of reusable containers across distribution hubs, provided that retailers {{4}} strict food-safety sterilization standards.",
    dropdownBlanks: [
      {
        blankNumber: 1,
        options: ["eliminate", "cultivate", "exaggerate", "fluctuate"],
        correctIdx: 0,
        explanationEn:
          "'Eliminate single-use plastics' is the standard C1 collocation matching consumer pressure on sustainability.",
        explanationFa:
          "فعل «eliminate» (حذف کامل کردن) هم‌نشین دقیق و طبیعی برای single-use plastics است.",
      },
      {
        blankNumber: 2,
        options: ["financially", "casually", "reluctantly", "randomly"],
        correctIdx: 0,
        explanationEn:
          "'Financially prohibitive' is a strong adverb-adjective collocation meaning too expensive to scale.",
        explanationFa:
          "عبارت «financially prohibitive» یک کالوکیشن سطح بالا به معنای «از نظر مالی بازدارنده و بسیار پرهزینه» است.",
      },
      {
        blankNumber: 3,
        options: ["accelerate", "deteriorate", "hesitate", "confiscate"],
        correctIdx: 0,
        explanationEn:
          "Tax incentives are introduced to 'accelerate' (speed up) the adoption of green practices.",
        explanationFa:
          "مشوق‌های مالیاتی با هدف «accelerate» (سرعت بخشیدن به) پذیرش ظروف چندبارمصرف ارائه می‌شوند.",
      },
      {
        blankNumber: 4,
        options: ["comply with", "consist of", "object to", "recover from"],
        correctIdx: 0,
        explanationEn:
          "'Comply with standards/regulations' is the exact phrasal collocation required here.",
        explanationFa:
          "برای پیروی کردن از استانداردها و قوانین (standards/regulations) همیشه از «comply with» استفاده می‌شود.",
      },
    ],
    scoringNotesFa:
      "در R&W Fill in the Blanks به کلمات قبل و بعد از جای خالی دقت کنید: single-use plastics (نیازمند eliminate)، prohibitive (نیازمند قید financially) و standards (نیازمند comply with).",
  },
  {
    id: "pte-rwfib-2",
    moduleSlug: "rw-fill-blanks",
    skill: "reading",
    title: "Artificial Intelligence in Diagnostic Radiology",
    faTitle: "نقش هوش مصنوعی در تشخیص زودهنگام تصاویر پزشکی",
    levelBadge: "CLB 10",
    recordOrWorkSeconds: 180,
    clozePassage:
      "Deep-learning algorithms trained on millions of anonymized X-rays have demonstrated remarkable {{1}} in detecting early-stage pulmonary anomalies. Rather than replacing human radiologists, these automated tools serve as a reliable second opinion that {{2}} diagnostic fatigue during overnight hospital shifts. Hospital administrators emphasize, however, that clinical accountability {{3}} rests with licensed physicians, who must verify algorithmic flags before {{4}} any treatment regimen.",
    dropdownBlanks: [
      {
        blankNumber: 1,
        options: ["precision", "illusion", "omission", "digression"],
        correctIdx: 0,
        explanationEn:
          "'Remarkable precision' (accuracy) fits the context of detecting early-stage medical anomalies.",
        explanationFa:
          "واژه «precision» (دقت بالا) با صفت remarkable و تشخیص زودهنگام ناهنجاری‌های پزشکی همخوانی کامل دارد.",
      },
      {
        blankNumber: 2,
        options: ["alleviates", "aggravates", "fabricates", "mandates"],
        correctIdx: 0,
        explanationEn:
          "Automated tools 'alleviate' (relieve/reduce) diagnostic fatigue during long shifts.",
        explanationFa:
          "فعل «alleviates» (کاهش دادن / تسکین بخشیدن) هم‌نشین رسمی برای خستگی (fatigue) در شیفت‌های شبانه است.",
      },
      {
        blankNumber: 3,
        options: ["ultimately", "scarcely", "accidentally", "vaguely"],
        correctIdx: 0,
        explanationEn:
          "'Ultimately rests with' means the final responsibility belongs to licensed physicians.",
        explanationFa:
          "کالوکیشن «ultimately rests with» به معنای «در نهایت بر عهده ... قرار دارد» است.",
      },
      {
        blankNumber: 4,
        options: ["initiating", "evaporating", "speculating", "obstructing"],
        correctIdx: 0,
        explanationEn:
          "'Initiating a treatment regimen' means starting a medical treatment plan.",
        explanationFa:
          "بعد از حرف اضافه before فعل ingدار می‌آید و «initiating any treatment regimen» یعنی آغاز کردن برنامه درمانی.",
      },
    ],
    scoringNotesFa:
      "دو کالوکیشن بسیار پرتکرار آزمون PTE در این متن: alleviate fatigue و ultimately rests with.",
  },
  {
    id: "pte-rwfib-3",
    moduleSlug: "rw-fill-blanks",
    skill: "reading",
    title: "Micro-Credentials & Lifelong Upskilling in Tech",
    faTitle: "گواهینامه‌های مهارتی کوتاه‌مدت (Micro-Credentials) در بازار کار",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 180,
    clozePassage:
      "As technological automation reshapes traditional administrative roles, Canadian community colleges have launched modular micro-credential programs tailored to mid-career professionals. Unlike four-year university degrees, these intensive certificates focus on {{1}} competencies such as cloud cybersecurity and data visualization. Employers increasingly recognize these credentials as {{2}} evidence of a candidate's adaptability, especially when courses are {{3}} in partnership with industry associations and include hands-on capstone {{4}}.",
    dropdownBlanks: [
      {
        blankNumber: 1,
        options: ["practical", "obsolete", "theoretical", "ambiguous"],
        correctIdx: 0,
        explanationEn:
          "Short intensive certificates contrast with four-year degrees by focusing on 'practical competencies'.",
        explanationFa:
          "در تضاد با مدارک چهارساله دانشگاهی، این دوره‌های فشرده بر مهارت‌های کاربردی و عملی («practical competencies») تمرکز دارند.",
      },
      {
        blankNumber: 2,
        options: ["tangible", "negligible", "hostile", "fragile"],
        correctIdx: 0,
        explanationEn:
          "'Tangible evidence' is a classic C1 collocation meaning concrete, measurable proof.",
        explanationFa:
          "عبارت «tangible evidence» (مدرک ملموس و عینی) یکی از پرتکرارترین هم‌نشینی‌های PTE است.",
      },
      {
        blankNumber: 3,
        options: ["designed", "abolished", "postponed", "concealed"],
        correctIdx: 0,
        explanationEn:
          "Courses are 'designed in partnership with' industry associations.",
        explanationFa:
          "دوره‌های آموزشی با همکاری انجمن‌های صنعتی طراحی («designed in partnership with») می‌شوند.",
      },
      {
        blankNumber: 4,
        options: ["assessments", "compliments", "ornaments", "fragments"],
        correctIdx: 0,
        explanationEn:
          "'Hands-on capstone assessments' (projects/evaluations) completes the educational context.",
        explanationFa:
          "واژه «assessments» (ارزیابی‌ها/پروژه‌های عملی پایانی) با عبارت آموزشی hands-on capstone تناسب دارد.",
      },
    ],
    scoringNotesFa:
      "کالوکیشن طلایی این متن: tangible evidence (شواهد ملموس) و designed in partnership with.",
  },
  {
    id: "pte-rwfib-4",
    moduleSlug: "rw-fill-blanks",
    skill: "reading",
    title: "Municipal Stormwater Management & Rain Gardens",
    faTitle: "مدیریت روان‌آب‌های شهری با باغچه‌های بارانی و آسفالت نفوذپذیر",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 180,
    clozePassage:
      "Rapid suburban expansion has replaced natural wetlands with impermeable concrete surfaces, significantly increasing the {{1}} of flash flooding during autumn storms. To mitigate this risk without spending billions on underground concrete tunnels, civil engineers are {{2}} green infrastructure solutions such as sunken rain gardens and porous pavement. These bioswales allow rainwater to {{3}} gradually into the underlying soil, replenishing groundwater aquifers while {{4}} heavy metals before they reach local rivers.",
    dropdownBlanks: [
      {
        blankNumber: 1,
        options: ["likelihood", "livelihood", "neighborhood", "childhood"],
        correctIdx: 0,
        explanationEn:
          "'Increasing the likelihood of flash flooding' means raising the probability of floods.",
        explanationFa:
          "واژه «likelihood» (احتمال وقوع) با عبارت of flash flooding هم‌نشین است (شبیه بودن املایی به livelihood یک تله رایج است).",
      },
      {
        blankNumber: 2,
        options: ["implementing", "complaining", "abandoning", "prohibiting"],
        correctIdx: 0,
        explanationEn:
          "Engineers are 'implementing' (putting into practice) green infrastructure solutions.",
        explanationFa:
          "مهندسان عمران در حال اجرای («implementing») راهکارهای زیرساخت سبز هستند.",
      },
      {
        blankNumber: 3,
        options: ["seep", "boil", "freeze", "erupt"],
        correctIdx: 0,
        explanationEn:
          "'Seep gradually into the soil' describes water slowly soaking through porous ground.",
        explanationFa:
          "فعل «seep into» به معنای نفوذ کردن و تراوش تدریجی آب به داخل خاک است.",
      },
      {
        blankNumber: 4,
        options: ["filtering out", "giving up", "calling off", "turning down"],
        correctIdx: 0,
        explanationEn:
          "Bioswales 'filter out' heavy metals before water reaches local rivers.",
        explanationFa:
          "فعل مرکب «filtering out» به معنای تصفیه کردن و جداسازی فلزات سنگین از آب باران است.",
      },
    ],
    scoringNotesFa:
      "تفاوت معنایی likelihood (احتمال) و livelihood (معاش/زندگی) یکی از سوالات پرتکرار ریدینگ PTE است.",
  },

  // =========================================================================
  // 8. READING — READING: FILL IN THE BLANKS (4 Items: Word Bank)
  // =========================================================================
  {
    id: "pte-rfib-1",
    moduleSlug: "r-fill-blanks",
    skill: "reading",
    title: "Bilingual Customer Support in Canadian Banking",
    faTitle: "خدمات مشتریان دوزبانه در سیستم بانکی کانادا",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 150,
    clozePassage:
      "In Canada's competitive retail banking sector, offering seamless customer support in both official languages is not merely a regulatory {{1}}, but a strategic advantage. Financial institutions that invest in bilingual training programs report higher client {{2}} across diverse provinces. Furthermore, modern AI translation assistants now help call-center agents {{3}} complex mortgage terminology accurately, ensuring that newcomers receive {{4}} financial guidance.",
    wordBankBlanks: [
      {
        blankNumber: 1,
        correctWord: "obligation",
        explanationFa:
          "بعد از صفت regulatory نیاز به یک اسم مفرد داریم: «regulatory obligation» (الزام قانونی).",
      },
      {
        blankNumber: 2,
        correctWord: "retention",
        explanationFa:
          "کالوکیشن «client retention» به معنای حفظ و وفاداری مشتریان بانکی است.",
      },
      {
        blankNumber: 3,
        correctWord: "clarify",
        explanationFa:
          "بعد از help call-center agents نیاز به فعل ساده (bare infinitive) داریم: «clarify terminology» (شفاف‌سازی اصطلاحات).",
      },
      {
        blankNumber: 4,
        correctWord: "transparent",
        explanationFa:
          "قبل از عبارت اسمی financial guidance نیاز به صفت داریم: «transparent financial guidance» (راهنمایی مالی شفاف).",
      },
    ],
    wordBankOptions: [
      "obligation",
      "retention",
      "clarify",
      "transparent",
      "hesitation",
      "obscure",
      "multiply",
      "reluctant",
    ],
    scoringNotesFa:
      "از بین ۸ کلمه بانک واژگان، ۴ کلمه صحیح را بر اساس نقش دستوری (اسم، فعل پایه، صفت) و کالوکیشن انتخاب کنید.",
  },
  {
    id: "pte-rfib-2",
    moduleSlug: "r-fill-blanks",
    skill: "reading",
    title: "Electric School Bus Fleet Transition",
    faTitle: "جایگزینی اتوبوس‌های مدارس دیزلی با ناوگان برقی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 150,
    clozePassage:
      "Several provincial school boards have begun replacing aging diesel buses with zero-emission electric {{1}} to protect children from exhaust fumes. Because school buses follow predictable daily {{2}} and return to central depots every afternoon, overnight charging can be scheduled during off-peak electricity {{3}}. Cold-weather trials in Quebec have also confirmed that insulated battery packs maintain {{4}} range even in sub-zero January temperatures.",
    wordBankBlanks: [
      {
        blankNumber: 1,
        correctWord: "vehicles",
        explanationFa:
          "صفت electric نیازمند اسم جمع «vehicles» (خودروها/وسایل نقلیه برقی) در تقابل با diesel buses است.",
      },
      {
        blankNumber: 2,
        correctWord: "routes",
        explanationFa:
          "کالوکیشن «predictable daily routes» (مسیرهای روزانه قابل پیش‌بینی اتوبوس مدرسه).",
      },
      {
        blankNumber: 3,
        correctWord: "hours",
        explanationFa:
          "عبارت استاندارد «off-peak electricity hours» (ساعات کم‌باری مصرف برق در شب).",
      },
      {
        blankNumber: 4,
        correctWord: "reliable",
        explanationFa:
          "قبل از اسم range نیاز به صفت مثبت داریم: «maintain reliable range» (حفظ بُرد حرکتی قابل اطمینان).",
      },
    ],
    wordBankOptions: [
      "vehicles",
      "routes",
      "hours",
      "reliable",
      "fragile",
      "passengers",
      "penalties",
      "scattered",
    ],
    scoringNotesFa:
      "هم‌نشینی‌های کلیدی: predictable daily routes و off-peak electricity hours.",
  },
  {
    id: "pte-rfib-3",
    moduleSlug: "r-fill-blanks",
    skill: "reading",
    title: "Ergonomic Lighting in Open-Plan Offices",
    faTitle: "نورپردازی ارگونومیک و تاثیر نور طبیعی بر بهره‌وری کارکنان",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 150,
    clozePassage:
      "Workplace architectural studies consistently show that access to natural daylight plays a pivotal {{1}} in regulating employees' circadian rhythms. Workers seated near expansive windows experience fewer afternoon headaches and demonstrate greater {{2}} on analytical tasks. Where structural layouts limit window access, facility managers can install smart LED panels that {{3}} shifts in outdoor sunlight intensity throughout the {{4}}.",
    wordBankBlanks: [
      {
        blankNumber: 1,
        correctWord: "role",
        explanationFa:
          "کالوکیشن معروف «plays a pivotal role in» (ایفای نقش محوری و کلیدی در...).",
      },
      {
        blankNumber: 2,
        correctWord: "concentration",
        explanationFa:
          "حرف اضافه on بعد از جای خالی نشان می‌دهد که «concentration on analytical tasks» (تمرکز بر وظایف تحلیلی) صحیح است.",
      },
      {
        blankNumber: 3,
        correctWord: "simulate",
        explanationFa:
          "پنل‌های هوشمند LED تغییرات نور خورشید را شبیه‌سازی می‌کنند («simulate shifts in outdoor sunlight»).",
      },
      {
        blankNumber: 4,
        correctWord: "workday",
        explanationFa:
          "در طول روز کاری: «throughout the workday».",
      },
    ],
    wordBankOptions: [
      "role",
      "concentration",
      "simulate",
      "workday",
      "obstacle",
      "distraction",
      "prohibit",
      "vacation",
    ],
    scoringNotesFa:
      "حرف اضافه on بعد از جای خالی ۲ راهنمای مستقیم برای انتخاب concentration است.",
  },
  {
    id: "pte-rfib-4",
    moduleSlug: "r-fill-blanks",
    skill: "reading",
    title: "Food Waste Reduction via Smart Inventory Sensors",
    faTitle: "کاهش ضایعات مواد غذایی در رستوران‌ها با حسگرهای هوشمند انبارداری",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 150,
    clozePassage:
      "Commercial restaurants discard nearly twenty percent of purchased ingredients due to over-ordering and improper cold-storage {{1}}. By installing wireless temperature sensors and automated inventory software, kitchen managers can track {{2}} dates in real time. Chefs can then design daily lunch specials around ingredients approaching their shelf-life limit, turning potential {{3}} into profitable menu {{4}}.",
    wordBankBlanks: [
      {
        blankNumber: 1,
        correctWord: "monitoring",
        explanationFa:
          "عبارت «improper cold-storage monitoring» (نظارت نادرست بر سردخانه).",
      },
      {
        blankNumber: 2,
        correctWord: "expiration",
        explanationFa:
          "کالوکیشن «expiration dates» (تاریخ‌های انقضا).",
      },
      {
        blankNumber: 3,
        correctWord: "waste",
        explanationFa:
          "تبدیل ضایعات احتمالی به سود: «turning potential waste into...».",
      },
      {
        blankNumber: 4,
        correctWord: "offerings",
        explanationFa:
          "عبارت «profitable menu offerings» (گزینه‌ها و پیشنهادهای سودآور منو).",
      },
    ],
    wordBankOptions: [
      "monitoring",
      "expiration",
      "waste",
      "offerings",
      "shortages",
      "departures",
      "appliances",
      "ceilings",
    ],
    scoringNotesFa:
      "کالوکیشن expiration dates و menu offerings بسیار پرتکرار هستند.",
  },

  // =========================================================================
  // 9. READING — REORDER PARAGRAPHS (4 Items)
  // =========================================================================
  {
    id: "pte-ro-1",
    moduleSlug: "reorder-paragraphs",
    skill: "reading",
    title: "Evolution of Contactless Transit Fare Systems",
    faTitle: "مرتب‌سازی مراحل گذار از بلیت کاغذی مترو به پرداخت بی‌تماس بانکی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 150,
    reorderItems: [
      {
        id: "ro1-s3",
        text: "To eliminate this inconvenience, transit authorities recently upgraded turnstiles with open-loop readers that accept ordinary contactless credit cards and smartphones directly.",
        correctPosition: 2,
      },
      {
        id: "ro1-s1",
        text: "For decades, urban commuters had to queue at station kiosks to purchase paper tokens or magnetic strip tickets before boarding subways and buses.",
        correctPosition: 0,
      },
      {
        id: "ro1-s4",
        text: "As a result of this seamless tap-and-go integration, boarding delays on busy bus routes have dropped by nearly forty percent.",
        correctPosition: 3,
      },
      {
        id: "ro1-s2",
        text: "Although reloadable plastic smart-cards improved boarding speed in the 2000s, occasional visitors still found it frustrating to buy a dedicated card for a single trip.",
        correctPosition: 1,
      },
    ],
    scoringNotesFa:
      "ترتیب منطقی زمانی (Chronological Order): ۱) وضعیت قدیمی دهه‌های گذشته (For decades, urban commuters had to buy paper tokens...) → ۲) ورود کارت‌های پلاستیکی در دهه ۲۰۰۰ و مشکل مسافران عبوری (Although reloadable plastic smart-cards...) → ۳) راه‌حل جدید برای رفع این مشکل (To eliminate this inconvenience...) → ۴) نتیجه نهایی (As a result of this seamless tap-and-go integration...).",
  },
  {
    id: "pte-ro-2",
    moduleSlug: "reorder-paragraphs",
    skill: "reading",
    title: "Zero-Trust Cybersecurity in Hybrid Enterprises",
    faTitle: "مرتب‌سازی منطقی پاراگراف درباره معماری امنیت سایبری Zero-Trust",
    levelBadge: "CLB 10",
    recordOrWorkSeconds: 150,
    reorderItems: [
      {
        id: "ro2-s2",
        text: "However, the rapid normalization of remote work and cloud software has dissolved those physical perimeters, exposing corporate networks to external phishing attacks.",
        correctPosition: 1,
      },
      {
        id: "ro2-s4",
        text: "Consequently, even if an attacker steals a single employee's password, lateral movement across sensitive company databases is immediately blocked.",
        correctPosition: 3,
      },
      {
        id: "ro2-s1",
        text: "Historically, corporate IT departments relied on a 'castle-and-moat' security model, assuming that any computer connected inside the office building could be trusted implicitly.",
        correctPosition: 0,
      },
      {
        id: "ro2-s3",
        text: "To counter these new vulnerabilities, security architects now implement 'Zero-Trust' frameworks that require continuous multi-factor verification for every user request.",
        correctPosition: 2,
      },
    ],
    scoringNotesFa:
      "زنجیره اتصال (Linkers): ۱) Historically... ('castle-and-moat' inside the office building) → ۲) However... dissolved those physical perimeters (اشاره به ساختمان دفتر در جمله اول) → ۳) To counter these new vulnerabilities... (اشاره به phishing attacks در جمله دوم) → ۴) Consequently... (نتیجه نهایی Zero-Trust).",
  },
  {
    id: "pte-ro-3",
    moduleSlug: "reorder-paragraphs",
    skill: "reading",
    title: "How Community Tool Libraries Reduce Household Consumption",
    faTitle: "نحوه کارکرد «کتابخانه‌های امانت ابزار» در محله‌های کانادا",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 150,
    reorderItems: [
      {
        id: "ro3-s3",
        text: "Instead of buying expensive equipment for a one-time repair, members pay a modest annual fee to borrow commercial-grade tools for up to seven days.",
        correctPosition: 2,
      },
      {
        id: "ro3-s1",
        text: "Across North American neighborhoods, the average household power drill is used for less than twenty minutes during its entire operational lifespan.",
        correctPosition: 0,
      },
      {
        id: "ro3-s2",
        text: "Recognizing the financial and environmental waste of such idle hardware, local non-profits have established community tool libraries modeled after public book lending.",
        correctPosition: 1,
      },
      {
        id: "ro3-s4",
        text: "Beyond saving residents hundreds of dollars, these shared hubs also host weekend woodworking classes that strengthen neighborhood social ties.",
        correctPosition: 3,
      },
    ],
    scoringNotesFa:
      "جمله اول یک فکت مستقل آماری است (the average household power drill is used for less than twenty minutes). جمله دوم با عبارت «such idle hardware» مستقیماً به دریل بلااستفاده در جمله اول اشاره می‌کند.",
  },
  {
    id: "pte-ro-4",
    moduleSlug: "reorder-paragraphs",
    skill: "reading",
    title: "Permeable Pavements & Urban Aquifer Recharge",
    faTitle: "نقش آسفالت متخلخل در تغذیه سفره‌های آب زیرزمینی شهری",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 150,
    reorderItems: [
      {
        id: "ro4-s4",
        text: "Once filtered through this gravel base, the clean rainwater replenishes natural groundwater aquifers rather than overwhelming municipal storm drains.",
        correctPosition: 3,
      },
      {
        id: "ro4-s2",
        text: "To reverse this waterproof barrier effect, municipal engineers have begun paving public parking lots with porous interlocking pavers.",
        correctPosition: 1,
      },
      {
        id: "ro4-s1",
        text: "Conventional asphalt roads seal the urban ground surface, forcing heavy summer rainwater to rush directly into concrete sewer pipes.",
        correctPosition: 0,
      },
      {
        id: "ro4-s3",
        text: "These specialized blocks contain small gaps filled with coarse aggregate stone that trap sediment and oil droplets as runoff trickles downward.",
        correctPosition: 2,
      },
    ],
    scoringNotesFa:
      "ردیابی ضمایر اشاره: ۱) Conventional asphalt roads seal the urban ground surface... → ۲) To reverse this waterproof barrier effect... porous interlocking pavers → ۳) These specialized blocks... coarse aggregate stone → ۴) Once filtered through this gravel base...",
  },

  // =========================================================================
  // 10. LISTENING — SUMMARIZE SPOKEN TEXT (4 Items: 20–30 words, 8 mins)
  // =========================================================================
  {
    id: "pte-sst-1",
    moduleSlug: "summarize-spoken-text",
    skill: "listening",
    title: "Automated Port Logistics in Vancouver",
    faTitle: "هوشمندسازی جرثقیل‌ها و لجستیک بندری در ونکوور",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 480,
    wordMin: 20,
    wordMax: 30,
    readAloudOrAudioText:
      "By integrating predictive artificial intelligence with automated electric cranes, the Port of Vancouver has reduced average container turnaround times by nearly twenty-two percent over the past eighteen months. Previously, unpredictable coastal weather and manual customs paperwork created severe bottlenecks along the rail corridor. Today, real-time optical sensors track each shipment from the cargo vessel directly onto inland freight trains, cutting both diesel emissions and delivery delays.",
    keyPoints: [
      "Port of Vancouver integrated predictive AI and automated electric cranes",
      "Container turnaround times dropped by 22% and rail bottlenecks were resolved",
      "Real-time sensors cut diesel emissions and shipping delays",
    ],
    modelAnswer:
      "The Port of Vancouver integrated predictive AI, automated electric cranes, and real-time sensors to cut container turnaround times by twenty-two percent while reducing rail bottlenecks and emissions.",
    scoringNotesFa:
      "در PTE Core تعداد کلمات Summarize Spoken Text باید دقیقاً بین ۲۰ تا ۳۰ کلمه باشد! نمونه بالا دقیقاً ۲۷ کلمه است.",
  },
  {
    id: "pte-sst-2",
    moduleSlug: "summarize-spoken-text",
    skill: "listening",
    title: "Four-Day Workweek Trial in Municipal Offices",
    faTitle: "نتایج آزمایشی هفته کاری چهارروزه در شهرداری‌ها",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 480,
    wordMin: 20,
    wordMax: 30,
    readAloudOrAudioText:
      "Last year, three mid-sized Canadian municipalities launched a twelve-month pilot program allowing administrative staff to work four nine-hour days per week with no reduction in pay. By staggering employee days off between Mondays and Fridays, city hall counters actually extended their public opening hours. At the end of the trial, human resource audits revealed an eighteen percent drop in sick leave and faster processing times for building permits.",
    keyPoints: [
      "Canadian municipalities tested a four-day workweek with full pay",
      "Staggered shifts extended public service hours",
      "Sick leave dropped by 18% and building permit processing improved",
    ],
    modelAnswer:
      "A municipal four-day workweek pilot maintained full pay, extended public counter hours through staggered shifts, reduced employee sick leave by eighteen percent, and sped up permit processing.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۲۷ کلمه (در بازه مجاز ۲۰ تا ۳۰ کلمه).",
  },
  {
    id: "pte-sst-3",
    moduleSlug: "summarize-spoken-text",
    skill: "listening",
    title: "Heat Pump Rebates for Older Canadian Homes",
    faTitle: "یارانه‌های دولتی برای نصب پمپ‌های حرارتی الکتریکی در منازل قدیمی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 480,
    wordMin: 20,
    wordMax: 30,
    readAloudOrAudioText:
      "Residential heating accounts for over sixty percent of household energy consumption in Canada. To help homeowners transition away from aging oil and gas furnaces, federal and provincial agencies now offer up to five thousand dollars in rebates for installing cold-climate electric heat pumps. Because modern heat pumps transfer ambient thermal energy rather than burning fuel, they lower winter utility bills by thirty percent and double as central air conditioners during summer.",
    keyPoints: [
      "Government rebates up to $5,000 help homeowners replace oil/gas furnaces with electric heat pumps",
      "Cold-climate heat pumps cut winter heating bills by 30% and provide summer cooling",
    ],
    modelAnswer:
      "Government rebates help Canadian homeowners replace fossil-fuel furnaces with cold-climate electric heat pumps, which reduce winter heating bills by thirty percent and provide summer air conditioning.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۲۶ کلمه. پوشش کامل علت (rebates) و دو فایده اصلی (30% lower bills + summer cooling).",
  },
  {
    id: "pte-sst-4",
    moduleSlug: "summarize-spoken-text",
    skill: "listening",
    title: "Urban Pollinator Corridors Along HighwayMedians",
    faTitle: "ایجاد دالان‌های گل‌های وحشی برای زنبورها در حاشیه بزرگراه‌ها",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 480,
    wordMin: 20,
    wordMax: 30,
    readAloudOrAudioText:
      "Instead of mowing grassy highway medians every two weeks, regional transport departments have begun seeding roadside strips with native wildflowers such as milkweed and purple coneflower. This simple shift has created continuous pollinator corridors for declining bumblebee and monarch butterfly populations. In addition to boosting local biodiversity, reducing frequent tractor mowing has saved municipalities forty percent on roadside maintenance fuel costs.",
    keyPoints: [
      "Transport departments planted native wildflowers along highway medians instead of mowing",
      "This created pollinator corridors for bees and butterflies while cutting fuel costs by 40%",
    ],
    modelAnswer:
      "Planting native wildflowers along highway medians instead of mowing frequently creates vital pollinator habitats for bees and butterflies while cutting municipal maintenance fuel costs by forty percent.",
    scoringNotesFa:
      "تعداد کلمات نمونه استاندارد: ۲۷ کلمه.",
  },

  // =========================================================================
  // 11. LISTENING — LISTENING: FILL IN THE BLANKS (4 Items: Inline Typing)
  // =========================================================================
  {
    id: "pte-lfib-1",
    moduleSlug: "listening-fill-blanks",
    skill: "listening",
    title: "Onboarding Guidelines for Remote IT Contractors",
    faTitle: "دستورالعمل‌های امنیتی برای پیمانکاران دورکار بخش فناوری اطلاعات",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 120,
    readAloudOrAudioText:
      "Welcome to the engineering division. Before accessing our internal cloud repositories, all external contractors must complete the mandatory cybersecurity training module. Once your supervisor approves your digital credentials, the helpdesk will ship an encrypted laptop directly to your residential address, along with a hardware token for authentication.",
    clozePassage:
      "Welcome to the engineering division. Before accessing our internal cloud {{1}}, all external contractors must complete the {{2}} cybersecurity training module. Once your supervisor approves your digital {{3}}, the helpdesk will ship an encrypted laptop directly to your {{4}} address, along with a hardware token for authentication.",
    listeningBlanks: [
      {
        blankNumber: 1,
        correctWord: "repositories",
        hintFa: "اسم جمع (مخازن داده ابری) — به املای -ies در انتهای کلمه دقت کنید",
      },
      {
        blankNumber: 2,
        correctWord: "mandatory",
        hintFa: "صفت به معنای «اجباری / الزامی»",
      },
      {
        blankNumber: 3,
        correctWord: "credentials",
        hintFa: "اسم جمع (مدارک و رمزهای دسترسی دیجیتال)",
      },
      {
        blankNumber: 4,
        correctWord: "residential",
        hintFa: "صفت به معنای «مسکونی» قبل از کلمه address",
      },
    ],
    scoringNotesFa:
      "به s جمع در repositories و credentials دقت ویژه داشته باشید.",
  },
  {
    id: "pte-lfib-2",
    moduleSlug: "listening-fill-blanks",
    skill: "listening",
    title: "Small Business Export Grants Announcement",
    faTitle: "اطلاعیه کمک‌هزینه صادرات برای کسب‌وکارهای کوچک و متوسط",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 120,
    readAloudOrAudioText:
      "The Ministry of Trade has announced a new reimbursement grant for small manufacturers seeking to expand into international markets. Eligible applicants can recover up to fifty percent of expenses related to foreign trade exhibitions, legal translation of commercial contracts, and international shipping insurance.",
    clozePassage:
      "The Ministry of Trade has announced a new {{1}} grant for small manufacturers seeking to expand into {{2}} markets. Eligible applicants can recover up to fifty percent of {{3}} related to foreign trade exhibitions, legal translation of {{4}} contracts, and international shipping insurance.",
    listeningBlanks: [
      {
        blankNumber: 1,
        correctWord: "reimbursement",
        hintFa: "اسم به معنای «بازپرداخت هزینه»",
      },
      {
        blankNumber: 2,
        correctWord: "international",
        hintFa: "صفت به معنای «بین‌المللی» قبل از markets",
      },
      {
        blankNumber: 3,
        correctWord: "expenses",
        hintFa: "اسم جمع به معنای «هزینه‌ها / مخارج»",
      },
      {
        blankNumber: 4,
        correctWord: "commercial",
        hintFa: "صفت به معنای «تجاری» قبل از contracts",
      },
    ],
    scoringNotesFa:
      "املای دقیق reimbursement و commercial را تمرین کنید.",
  },
  {
    id: "pte-lfib-3",
    moduleSlug: "listening-fill-blanks",
    skill: "listening",
    title: "Library Renovation & Temporary Book Return Drop-Box",
    faTitle: "بازسازی کتابخانه مرکزی و صندوق موقت تحویل کتاب",
    levelBadge: "CLB 8+",
    recordOrWorkSeconds: 120,
    readAloudOrAudioText:
      "Please note that the central reading hall will undergo acoustic ceiling renovations starting next Monday. During this three-week period, patrons may collect reserved books from the mobile kiosk in the courtyard, and overdue fines will be automatically waived for all returned materials.",
    clozePassage:
      "Please note that the central reading hall will undergo acoustic {{1}} renovations starting next Monday. During this three-week period, patrons may {{2}} reserved books from the mobile kiosk in the courtyard, and overdue {{3}} will be automatically {{4}} for all returned materials.",
    listeningBlanks: [
      {
        blankNumber: 1,
        correctWord: "ceiling",
        hintFa: "اسم به معنای «سقف» (قانون ei بعد از حرف c)",
      },
      {
        blankNumber: 2,
        correctWord: "collect",
        hintFa: "فعل ساده بعد از may به معنای «تحویل گرفتن»",
      },
      {
        blankNumber: 3,
        correctWord: "fines",
        hintFa: "اسم جمع به معنای «جریمه‌های دیرکرد»",
      },
      {
        blankNumber: 4,
        correctWord: "waived",
        hintFa: "اسم مفعول (بخشیده شدن جریمه) با املای w-a-i-v-e-d",
      },
    ],
    scoringNotesFa:
      "املای ceiling (با ei) و waived (بخشیدن جریمه، نه waved) از نکات امتحانی بسیار مهم هستند.",
  },
  {
    id: "pte-lfib-4",
    moduleSlug: "listening-fill-blanks",
    skill: "listening",
    title: "Workplace Ergonomics & Preventive Physiotherapy",
    faTitle: "ارگونومی محیط کار و پیشگیری از آسیب‌های اسکلتی-عضلانی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 120,
    readAloudOrAudioText:
      "Occupational therapists emphasize that adjusting monitor height to eye level prevents chronic neck stiffness among administrative personnel. In addition, taking brief five-minute stretching intervals every hour improves blood circulation and sustains mental alertness throughout demanding afternoon schedules.",
    clozePassage:
      "Occupational therapists emphasize that adjusting monitor height to eye level prevents {{1}} neck stiffness among administrative {{2}}. In addition, taking brief five-minute stretching intervals every hour improves blood {{3}} and sustains mental {{4}} throughout demanding afternoon schedules.",
    listeningBlanks: [
      {
        blankNumber: 1,
        correctWord: "chronic",
        hintFa: "صفت به معنای «مزمن» با املای ch-",
      },
      {
        blankNumber: 2,
        correctWord: "personnel",
        hintFa: "اسم به معنای «کارکنان / پرسنل» با دو n و یک l در انتها",
      },
      {
        blankNumber: 3,
        correctWord: "circulation",
        hintFa: "اسم به معنای «گردش خون»",
      },
      {
        blankNumber: 4,
        correctWord: "alertness",
        hintFa: "اسم به معنای «هوشیاری ذهنی»",
      },
    ],
    scoringNotesFa:
      "املای کلمه personnel (با دو n به معنای کارکنان، در تضاد با personal) یکی از پرتکرارترین تست‌های املای PTE است.",
  },

  // =========================================================================
  // 12. LISTENING — WRITE FROM DICTATION (5 Items: Word-by-Word Grading)
  // =========================================================================
  {
    id: "pte-wfd-1",
    moduleSlug: "write-from-dictation",
    skill: "listening",
    title: "Annual Safety Inspection Notification",
    faTitle: "اطلاعیه بازرسی ایمنی سالانه ساختمان",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "The annual fire alarm inspection will take place on Wednesday morning.",
    faPromptTranslation:
      "بازرسی سالانه سیستم اعلام حریق روز چهارشنبه صبح انجام خواهد شد.",
    scoringNotesFa:
      "۱۱ کلمه: حرف W بزرگ در Wednesday و املای صحیح inspection و annual.",
  },
  {
    id: "pte-wfd-2",
    moduleSlug: "write-from-dictation",
    skill: "listening",
    title: "Travel Expense Receipts Submission",
    faTitle: "ارسال رسیدهای هزینه سفر کاری به بخش حسابداری",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "Employees must attach original receipts when claiming reimbursement for travel expenses.",
    faPromptTranslation:
      "کارکنان هنگام درخواست بازپرداخت هزینه‌های سفر باید رسیدهای اصلی را پیوست کنند.",
    scoringNotesFa:
      "۱۱ کلمه کلیدی: دقت ویژه به حرف p سایلنت در receipts و املای reimbursement.",
  },
  {
    id: "pte-wfd-3",
    moduleSlug: "write-from-dictation",
    skill: "listening",
    title: "Affordable Housing Transit Development",
    faTitle: "ساخت مسکن مقرون‌به‌صرفه در نزدیکی ایستگاه‌های مترو",
    levelBadge: "CLB 10",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "Building affordable housing near transit stations reduces traffic congestion across the city.",
    faPromptTranslation:
      "ساخت مسکن مقرون‌به‌صرفه در نزدیکی ایستگاه‌های حمل‌ونقل عمومی، ترافیک را در سراسر شهر کاهش می‌دهد.",
    scoringNotesFa:
      "۱۲ کلمه: فاعل جمله Building affordable housing (مفرد) است، بنابراین فعل reduces با s سوم شخص می‌آید.",
  },
  {
    id: "pte-wfd-4",
    moduleSlug: "write-from-dictation",
    skill: "listening",
    title: "Customer Feedback Product Warranty",
    faTitle: "ثبت آنلاین ضمانت‌نامه محصول در وب‌سایت شرکت",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "Customers can register their product warranty online within thirty days of purchase.",
    faPromptTranslation:
      "مشتریان می‌توانند ضمانت‌نامه محصول خود را ظرف سی روز پس از خرید به صورت آنلاین ثبت کنند.",
    scoringNotesFa:
      "۱۲ کلمه: دقت به their (ضمیر ملکی) و warranty (با دو r).",
  },
  {
    id: "pte-wfd-5",
    moduleSlug: "write-from-dictation",
    skill: "listening",
    title: "Updated Conference Schedule Email",
    faTitle: "ارسال برنامه اصلاح‌شده کنفرانس به شرکت‌کنندگان",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "The revised conference schedule has been emailed to all registered participants.",
    faPromptTranslation:
      "برنامه اصلاح‌شده کنفرانس برای تمامی شرکت‌کنندگان ثبت‌نام‌شده ایمیل شده است.",
    scoringNotesFa:
      "۱۱ کلمه: ساختار مجهول زمان حال کامل (has been emailed) و پسوند -ed در revised و registered.",
  },

  // =========================================================================
  // 13. SPEAKING — ANSWER SHORT QUESTION (ASQ — 5 Items)
  // =========================================================================
  {
    id: "pte-asq-1",
    moduleSlug: "answer-short-question",
    skill: "speaking",
    title: "Specialist Who Prescribes Corrective Eyeglasses",
    faTitle: "متخصصی که نمره چشم را تعیین و عینک طبی تجویز می‌کند",
    levelBadge: "CLB 9",
    prepSeconds: 2,
    recordOrWorkSeconds: 10,
    promptText:
      "What do we call a healthcare specialist who examines eyes and prescribes corrective lenses or eyeglasses?",
    faPromptTranslation:
      "به متخصص مراقبت سلامت که چشم‌ها را معاینه و لنز یا عینک طبی تجویز می‌کند چه می‌گوییم؟",
    readAloudOrAudioText: "optometrist",
    modelAnswer: "Optometrist (or Optician / Ophthalmologist)",
    scoringNotesFa:
      "فقط گفتن کلمه Optometrist یا Optician برای کسب نمره کامل کافی است.",
  },
  {
    id: "pte-asq-2",
    moduleSlug: "answer-short-question",
    skill: "speaking",
    title: "Document Issued After Paying for Goods",
    faTitle: "برگه‌ای که فروشنده پس از پرداخت وجه کالا به خریدار می‌دهد",
    levelBadge: "CLB 8+",
    prepSeconds: 2,
    recordOrWorkSeconds: 10,
    promptText:
      "What printed or digital document does a cashier give you as proof that you have paid for an item?",
    faPromptTranslation:
      "صندوق‌دار چه سند چاپی یا دیجیتالی به عنوان مدرک پرداخت وجه کالا به شما می‌دهد؟",
    readAloudOrAudioText: "receipt",
    modelAnswer: "A receipt (or sales receipt)",
    scoringNotesFa:
      "کلمه کلیدی: Receipt (دقت کنید حرف p در تلفظ خوانده نمی‌شود: /rɪˈsiːt/).",
  },
  {
    id: "pte-asq-3",
    moduleSlug: "answer-short-question",
    skill: "speaking",
    title: "Ten-Year Period of Time",
    faTitle: "بازه زمانی ده‌ساله در زبان انگلیسی",
    levelBadge: "CLB 8",
    prepSeconds: 2,
    recordOrWorkSeconds: 10,
    promptText:
      "If a century represents one hundred years, what single word describes a period of ten years?",
    faPromptTranslation:
      "اگر واژه century به معنای صد سال باشد، چه کلمه‌ای یک دوره ده‌ساله را توصیف می‌کند؟",
    readAloudOrAudioText: "decade",
    modelAnswer: "A decade",
    scoringNotesFa:
      "کلمه کلیدی: Decade.",
  },
  {
    id: "pte-asq-4",
    moduleSlug: "answer-short-question",
    skill: "speaking",
    title: "Book Alphabetical Index at the Back",
    faTitle: "فهرست الفبایی موضوعات در انتهای کتاب‌های مرجع",
    levelBadge: "CLB 9",
    prepSeconds: 2,
    recordOrWorkSeconds: 10,
    promptText:
      "What is the alphabetical list of names, subjects, and page numbers printed at the very end of a reference book?",
    faPromptTranslation:
      "فهرست الفبایی نام‌ها، موضوعات و شماره صفحات در انتهای کتاب مرجع چه نام دارد؟",
    readAloudOrAudioText: "index",
    modelAnswer: "The index",
    scoringNotesFa:
      "تفاوت مهم امتحانی: فهرست ابتدای کتاب Table of Contents است و فهرست الفبایی انتهای کتاب Index نام دارد.",
  },
  {
    id: "pte-asq-5",
    moduleSlug: "answer-short-question",
    skill: "speaking",
    title: "Person Who Designs Buildings",
    faTitle: "فردی که نقشه ساختمان‌ها را طراحی می‌کند",
    levelBadge: "CLB 8+",
    prepSeconds: 2,
    recordOrWorkSeconds: 10,
    promptText:
      "What is the profession of a qualified person who designs buildings and supervises their construction?",
    faPromptTranslation:
      "شغل فرد متخصصی که ساختمان‌ها را طراحی و بر ساخت آن‌ها نظارت می‌کند چیست؟",
    readAloudOrAudioText: "architect",
    modelAnswer: "An architect",
    scoringNotesFa:
      "کلمه کلیدی: Architect (با تلفظ /ˈɑːrkɪtekt/).",
  },

  // =========================================================================
  // 14. READING — MULTIPLE CHOICE, MULTIPLE ANSWERS (MCM-R — 4 Items)
  // =========================================================================
  {
    id: "pte-mcmr-1",
    moduleSlug: "mcm-reading",
    skill: "reading",
    title: "Municipal E-Bike Rebate & Safety Helmet Mandate",
    faTitle: "شرایط دریافت یارانه خرید دوچرخه برقی از شهرداری",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 120,
    passageText:
      "Starting May 1, the City of Victoria will offer a $450 point-of-sale rebate to permanent residents who purchase a certified commuter electric bicycle from an approved local dealership. Second-hand bicycles bought through private online marketplaces are excluded from the program. To qualify, applicants must upload a utility bill confirming their municipal address and complete a twenty-minute online road-safety module. Furthermore, municipal bylaws require all e-bike riders, regardless of age, to wear a fastened CSA-approved helmet and use front and rear LED lights after sunset.",
    mcqQuestionPrompt:
      "According to the passage, which TWO conditions must an applicant meet to receive the $450 e-bike rebate?",
    mcqChoices: [
      {
        id: "mcm1-a",
        text: "Purchase the electric bicycle from an approved local dealership rather than a private seller.",
        isCorrect: true,
      },
      {
        id: "mcm1-b",
        text: "Provide a utility bill verifying permanent residence within the municipality and finish an online safety module.",
        isCorrect: true,
      },
      {
        id: "mcm1-c",
        text: "Trade in an old gasoline motorcycle at the city recycling depot.",
        isCorrect: false,
      },
      {
        id: "mcm1-d",
        text: "Hold a commercial truck driver's license for at least three years.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱ و ۲ دقیقاً منطبق با متن هستند: خرید از نمایندگی مجاز محلی (approved local dealership) و ارائه قبض خدماتی برای اثبات سکونت + گذراندن دوره ایمنی آنلاین.",
  },
  {
    id: "pte-mcmr-2",
    moduleSlug: "mcm-reading",
    skill: "reading",
    title: "Canadian Pharmacists' Expanded Prescribing Authority",
    faTitle: "افزایش اختیارات داروسازان کانادا برای تجویز داروهای بیماری‌های جزئی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 120,
    passageText:
      "To relieve overcrowding in hospital emergency rooms and walk-in clinics, several Canadian provinces now authorize licensed community pharmacists to assess and prescribe medication for up to nineteen minor ailments, including seasonal allergies, pink eye, and uncomplicated urinary tract infections. Patients simply present their provincial health card at the pharmacy counter for a free consultation. However, if a pharmacist detects red-flag symptoms such as a high fever or severe abdominal pain, they are legally required to refer the patient to a physician immediately.",
    mcqQuestionPrompt:
      "Which TWO statements accurately reflect the provincial pharmacy policy described in the text?",
    mcqChoices: [
      {
        id: "mcm2-a",
        text: "Licensed pharmacists can prescribe treatments for specific minor conditions such as seasonal allergies and pink eye.",
        isCorrect: true,
      },
      {
        id: "mcm2-b",
        text: "Pharmacists must refer patients exhibiting severe symptoms like high fever to a medical doctor.",
        isCorrect: true,
      },
      {
        id: "mcm2-c",
        text: "Patients must pay a mandatory $75 consultation fee even if they hold a provincial health card.",
        isCorrect: false,
      },
      {
        id: "mcm2-d",
        text: "Hospital emergency rooms have been permanently closed in rural provinces.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱ و ۲ صحیح هستند. گزینه ۳ غلط است زیرا متن صراحتاً می‌گوید مشاوره با کارت سلامت استانی رایگان (free consultation) است.",
  },
  {
    id: "pte-mcmr-3",
    moduleSlug: "mcm-reading",
    skill: "reading",
    title: "Green Roof Bylaws on Commercial Warehouses",
    faTitle: "الزام احداث بام سبز یا پنل خورشیدی بر روی سوله‌های تجاری",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 120,
    passageText:
      "Under the updated Metropolitan Environmental Code, newly constructed commercial warehouses with roof surfaces exceeding 2,000 square meters must cover at least sixty percent of their rooftop area with either drought-tolerant vegetation or photovoltaic solar arrays. Building owners who combine both sedum plants and elevated solar panels benefit from a ten percent reduction in municipal property taxes for five years, as the plants cool the roof surface and boost solar panel efficiency.",
    mcqQuestionPrompt:
      "What are TWO benefits or requirements mentioned for new commercial warehouses over 2,000 square meters?",
    mcqChoices: [
      {
        id: "mcm3-a",
        text: "At least 60% of the rooftop must feature vegetation, solar panels, or a combination of both.",
        isCorrect: true,
      },
      {
        id: "mcm3-b",
        text: "Combining green roof plants with solar arrays qualifies owners for a five-year property tax discount and improves panel efficiency.",
        isCorrect: true,
      },
      {
        id: "mcm3-c",
        text: "Warehouses smaller than 500 square meters are fined if they install solar panels.",
        isCorrect: false,
      },
      {
        id: "mcm3-d",
        text: "Owners must replace their rooftops every two years at their own expense.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱ و ۲ صحیح هستند: پوشش حداقل ۶۰ درصدی بام و تخفیف مالیاتی ۱۰ درصدی به مدت ۵ سال.",
  },
  {
    id: "pte-mcmr-4",
    moduleSlug: "mcm-reading",
    skill: "reading",
    title: "Workplace Childcare Co-ops in Industrial Parks",
    faTitle: "مهدکودک‌های مشارکتی در شهرک‌های صنعتی برای والدین شاغل",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 120,
    passageText:
      "Manufacturing firms located in suburban industrial parks often struggle to recruit working parents because standard daycare centers rarely align with early-morning factory shift schedules. By pooling resources to open an on-site cooperative childcare center operating from 6:00 AM to 7:00 PM, four aerospace suppliers in Mississauga cut staff absenteeism by thirty-five percent and reduced recruitment advertising costs within a single year.",
    mcqQuestionPrompt:
      "Which TWO outcomes resulted from opening the on-site cooperative childcare center?",
    mcqChoices: [
      {
        id: "mcm4-a",
        text: "Employee absenteeism dropped by thirty-five percent across the participating companies.",
        isCorrect: true,
      },
      {
        id: "mcm4-b",
        text: "Extended operating hours from 6:00 AM to 7:00 PM accommodated early factory shift schedules.",
        isCorrect: true,
      },
      {
        id: "mcm4-c",
        text: "The four aerospace suppliers relocated their factories to downtown Toronto.",
        isCorrect: false,
      },
      {
        id: "mcm4-d",
        text: "Factory shift workers were required to work exclusively on weekends.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱ و ۲ مستقیماً در متن ذکر شده‌اند (کاهش ۳۵ درصدی غیبت کارکنان و پوشش ساعت کاری ۶ صبح تا ۷ عصر).",
  },

  // =========================================================================
  // 15. READING — MULTIPLE CHOICE, SINGLE ANSWER (MCS-R — 4 Items)
  // =========================================================================
  {
    id: "pte-mcsr-1",
    moduleSlug: "mcs-reading",
    skill: "reading",
    title: "Why Acoustic Panels Matter in Open-Concept Restaurants",
    faTitle: "چرا پنل‌های جاذب صدا در رستوران‌های مدرن اهمیت دارند؟",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 75,
    passageText:
      "Minimalist interior design trends favoring exposed concrete ceilings, hardwood floors, and floor-to-ceiling glass have inadvertently turned many modern bistros into echo chambers. When ambient noise exceeds eighty decibels, diners struggle to hear conversation across the table and tend to leave immediately after finishing their main course rather than ordering dessert or coffee. Installing fabric-wrapped acoustic baffles on the ceiling absorbs reverberation without altering the restaurant's visual aesthetic, increasing average table dwell time and dessert sales.",
    mcqQuestionPrompt:
      "What is the author's main point regarding acoustic ceiling baffles in modern restaurants?",
    mcqChoices: [
      {
        id: "mcs1-a",
        text: "They force restaurants to replace hardwood floors with thick carpets.",
        isCorrect: false,
      },
      {
        id: "mcs1-b",
        text: "They reduce excessive echo while preserving the minimalist design, encouraging guests to stay longer and order more.",
        isCorrect: true,
      },
      {
        id: "mcs1-c",
        text: "They increase background noise above eighty decibels to create a lively club atmosphere.",
        isCorrect: false,
      },
      {
        id: "mcs1-d",
        text: "They are legally required in all Canadian coffee shops.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: پنل‌های آکوستیک بدون تغییر زیبایی ظاهری رستوران، اکو را جذب می‌کنند و باعث می‌شوند مشتریان بیشتر بمانند و دسر سفارش دهند.",
  },
  {
    id: "pte-mcsr-2",
    moduleSlug: "mcs-reading",
    skill: "reading",
    title: "Salt-Tolerant Street Trees in Northern Cities",
    faTitle: "انتخاب گونه‌های درختی مقاوم به نمک برف‌روبی در شهرهای سردسیر",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 75,
    passageText:
      "Although road salt is indispensable for preventing winter traffic accidents on icy Canadian boulevards, salty slush splashed onto roadside soil dehydrates tree roots and causes premature leaf browning in spring. Urban foresters have therefore shifted away from planting salt-sensitive sugar maples along major arterial roads, favoring resilient species such as honey locust and Ginkgo biloba that thrive despite high soil salinity.",
    mcqQuestionPrompt:
      "Why have urban foresters stopped planting sugar maples along busy arterial roads?",
    mcqChoices: [
      {
        id: "mcs2-a",
        text: "Sugar maples grow too tall and interfere with overhead tram wires.",
        isCorrect: false,
      },
      {
        id: "mcs2-b",
        text: "Their roots are damaged by winter road salt runoff, whereas species like honey locust tolerate salty soil.",
        isCorrect: true,
      },
      {
        id: "mcs2-c",
        text: "Municipalities have banned the use of road salt during winter storms.",
        isCorrect: false,
      },
      {
        id: "mcs2-d",
        text: "Ginkgo biloba trees produce maple syrup more efficiently.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: درخت افرای قندی (sugar maple) نسبت به شوری خاک ناشی از نمک‌پاشی زمستانی حساس است.",
  },
  {
    id: "pte-mcsr-3",
    moduleSlug: "mcs-reading",
    skill: "reading",
    title: "Modular Toolboxes & Aviation Maintenance Safety",
    faTitle: "جعبه‌ابزارهای فومی سایه‌دار در تعمیر و نگهداری هواپیما",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 75,
    passageText:
      "In commercial aviation maintenance, even a single misplaced wrench left inside an engine cowling can cause catastrophic equipment damage. Consequently, aircraft hangars enforce 'shadow-foam' toolbox protocols: every socket and screwdriver sits in a custom-cut neon-orange foam silhouette. Before signing off on an inspection, the lead engineer visually scans the tray—any visible orange gap immediately signals a missing tool before the aircraft is cleared for takeoff.",
    mcqQuestionPrompt:
      "What is the primary purpose of the neon-orange 'shadow-foam' inserts described in the passage?",
    mcqChoices: [
      {
        id: "mcs3-a",
        text: "To keep heavy wrenches warm during winter hangar operations.",
        isCorrect: false,
      },
      {
        id: "mcs3-b",
        text: "To allow engineers to spot any unreturned tool instantly before an aircraft is approved for flight.",
        isCorrect: true,
      },
      {
        id: "mcs3-c",
        text: "To reduce the weight of toolboxes carried aboard passenger flights.",
        isCorrect: false,
      },
      {
        id: "mcs3-d",
        text: "To train new pilots on how to repair jet engines in flight.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: فوم نارنجی باعث می‌شود در یک نگاه مشخص شود آیا ابزاری جا مانده است یا خیر.",
  },
  {
    id: "pte-mcsr-4",
    moduleSlug: "mcs-reading",
    skill: "reading",
    title: "Asynchronous Video Updates vs. Daily Status Meetings",
    faTitle: "جایگزینی جلسات روزانه طولانی با ویدئوهای کوتاه غیرهم‌زمان",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 75,
    passageText:
      "Software engineering teams distributed across Vancouver, Toronto, and Halifax often lose productive morning hours trying to schedule synchronous daily stand-up calls. By replacing live status meetings with ninety-second pre-recorded screen-share videos posted in a shared channel, developers can review teammates' progress at their own pace without interrupting deep coding blocks.",
    mcqQuestionPrompt:
      "What advantage of pre-recorded video updates does the passage highlight?",
    mcqChoices: [
      {
        id: "mcs4-a",
        text: "They eliminate the need for software developers to write code.",
        isCorrect: false,
      },
      {
        id: "mcs4-b",
        text: "They allow cross-time-zone teams to share progress without disrupting focused work schedules.",
        isCorrect: true,
      },
      {
        id: "mcs4-c",
        text: "They require all employees to relocate to the same time zone.",
        isCorrect: false,
      },
      {
        id: "mcs4-d",
        text: "They last over two hours every morning.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: تیم‌های مستقر در مناطق زمانی مختلف می‌توانند بدون قطع کردن تمرکز کاری همکاران، گزارش پیشرفت را ببینند.",
  },

  // =========================================================================
  // 16. LISTENING — MULTIPLE CHOICE, MULTIPLE ANSWERS (MCM-L)
  // =========================================================================
  {
    id: "pte-mcml-1",
    moduleSlug: "mcm-listening",
    skill: "listening",
    title: "Municipal Composting & Waste Diversion Update",
    faTitle: "تغییرات جدید برنامه بازیافت و کمپوست شهری",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 90,
    readAloudOrAudioText:
      "Starting next month, the municipal waste department will distribute locking green bins to all residential households in order to prevent wildlife from scattering organic waste. In addition, collection trucks will switch from bi-weekly to weekly pickup for organic bins throughout the summer months. Residents are reminded that plastic liner bags are no longer permitted inside the green bins; only certified compostable paper liners or loose food scraps will be accepted.",
    mcqQuestionPrompt:
      "According to the speaker, which of the following changes are being introduced to the municipal organic waste program? (Select more than one response.)",
    mcqChoices: [
      {
        id: "mcml1-a",
        text: "Households will receive animal-resistant locking green bins.",
        isCorrect: true,
      },
      {
        id: "mcml1-b",
        text: "Organic waste collection will occur every week during the summer.",
        isCorrect: true,
      },
      {
        id: "mcml1-c",
        text: "Residents must pay an extra monthly fee for glass recycling.",
        isCorrect: false,
      },
      {
        id: "mcml1-d",
        text: "Standard plastic bags are banned from being used inside the green bins.",
        isCorrect: true,
      },
      {
        id: "mcml1-e",
        text: "Pickup services will be suspended completely on statutory holidays.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱، ۲ و ۴ صحیح هستند: توزیع سطل‌های قفل‌دار ضدحیوانات، جمع‌آوری هفتگی در تابستان و ممنوعیت کیسه‌های پلاستیکی معمولی در سطل سبز.",
  },
  {
    id: "pte-mcml-2",
    moduleSlug: "mcm-listening",
    skill: "listening",
    title: "Workplace Ergonomics & Preventive Health Seminar",
    faTitle: "سمینار ارگونومی محیط کار و سلامت ستون فقرات",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 90,
    readAloudOrAudioText:
      "During today's occupational health briefing, our physiotherapist emphasized that simply purchasing an expensive ergonomic chair is not enough to prevent lower back strain. Office staff should position the top of their computer monitor at eye level and take a brief two-minute standing or stretching break every forty-five minutes. Furthermore, using an external keyboard when working on a laptop prevents neck flexion.",
    mcqQuestionPrompt:
      "Which recommendations did the physiotherapist make to prevent workplace musculoskeletal strain? (Select all that apply.)",
    mcqChoices: [
      {
        id: "mcml2-a",
        text: "Aligning the top edge of the monitor with eye level.",
        isCorrect: true,
      },
      {
        id: "mcml2-b",
        text: "Taking short standing or stretching breaks every 45 minutes.",
        isCorrect: true,
      },
      {
        id: "mcml2-c",
        text: "Working exclusively from a standing desk for eight hours straight.",
        isCorrect: false,
      },
      {
        id: "mcml2-d",
        text: "Connecting an external keyboard when using a laptop.",
        isCorrect: true,
      },
    ],
    scoringNotesFa:
      "گزینه‌های ۱، ۲ و ۴ صحیح هستند: تنظیم بالای مانیتور هم‌سطح چشم، استراحت کوتاه هر ۴۵ دقیقه و استفاده از کیبورد مجزا هنگام کار با لپ‌تاپ.",
  },

  // =========================================================================
  // 17. LISTENING — MULTIPLE CHOICE, SINGLE ANSWER (MCS-L)
  // =========================================================================
  {
    id: "pte-mcsl-1",
    moduleSlug: "mcs-listening",
    skill: "listening",
    title: "Regional Train Delay Announcement",
    faTitle: "اطلاعیه علت تاخیر قطار حومه شهری",
    levelBadge: "CLB 8",
    recordOrWorkSeconds: 60,
    readAloudOrAudioText:
      "Attention passengers on Platform 4: the 8:15 Lakeshore West express train is currently delayed by approximately twenty minutes. While overnight track maintenance was completed on schedule, a signal power outage near Oakville Station requires trains to reduce speed through that corridor. Shuttle buses are not needed as technicians are already restoring power.",
    mcqQuestionPrompt:
      "What is the immediate cause of the train delay mentioned in the announcement?",
    mcqChoices: [
      {
        id: "mcsl1-a",
        text: "Unfinished overnight railway track repairs.",
        isCorrect: false,
      },
      {
        id: "mcsl1-b",
        text: "An electrical signal failure near Oakville Station.",
        isCorrect: true,
      },
      {
        id: "mcsl1-c",
        text: "A shortage of replacement shuttle bus drivers.",
        isCorrect: false,
      },
      {
        id: "mcsl1-d",
        text: "Severe winter weather blocking Platform 4.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: تعمیرات شبانه به موقع تمام شده اما قطعی برق سیگنال نزدیک ایستگاه Oakville باعث کاهش سرعت قطارها شده است.",
  },
  {
    id: "pte-mcsl-2",
    moduleSlug: "mcs-listening",
    skill: "listening",
    title: "Small Business Inventory Software Upgrade",
    faTitle: "دلیل اصلی ارتقای نرم‌افزار انبارداری فروشگاه",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 60,
    readAloudOrAudioText:
      "We decided to migrate our pharmacy's inventory system to a cloud-based platform this quarter. Although the old desktop software was inexpensive to maintain, it only updated stock counts at midnight, which meant our sales staff frequently promised customers items that had already sold out earlier in the afternoon.",
    mcqQuestionPrompt:
      "Why did the pharmacy decide to replace its previous inventory software?",
    mcqChoices: [
      {
        id: "mcsl2-a",
        text: "The old software had become too expensive to license.",
        isCorrect: false,
      },
      {
        id: "mcsl2-b",
        text: "It failed to provide real-time stock updates during business hours.",
        isCorrect: true,
      },
      {
        id: "mcsl2-c",
        text: "Pharmacists wanted to stop selling over-the-counter products.",
        isCorrect: false,
      },
      {
        id: "mcsl2-d",
        text: "The cloud platform required zero staff training.",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۲ صحیح است: نرم‌افزار قبلی موجودی انبار را فقط نیمه‌شب به‌روز می‌کرد و در طول روز اطلاعات لحظه‌ای به کارکنان نمی‌داد.",
  },

  // =========================================================================
  // 18. LISTENING — SELECT MISSING WORD (SMW)
  // =========================================================================
  {
    id: "pte-smw-1",
    moduleSlug: "select-missing-word",
    skill: "listening",
    title: "Customer Subscription Renewal Policy",
    faTitle: "تکمیل جمله پایانی درباره سیاست تمدید اشتراک",
    levelBadge: "CLB 8",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "Many software companies offer a thirty-day free trial to attract new users, hoping they will continue paying once the promotional period ends. However, consumer protection regulations in several provinces now require businesses to send an explicit email reminder at least seven days before charging a customer's credit card, giving subscribers a fair opportunity to [BEEP]",
    mcqQuestionPrompt:
      "Listen to the recording. The last word or group of words has been replaced by a beep. Select the correct option to complete the recording.",
    mcqChoices: [
      {
        id: "smw1-a",
        text: "cancel their membership",
        isCorrect: true,
      },
      {
        id: "smw1-b",
        text: "pay a double penalty",
        isCorrect: false,
      },
      {
        id: "smw1-c",
        text: "delete their email account",
        isCorrect: false,
      },
      {
        id: "smw1-d",
        text: "hire a software engineer",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۱ (cancel their membership) صحیح است: ارسال ایمیل یادآوری ۷ روز قبل از کسر وجه به مشتری فرصت منصفانه‌ای برای لغو اشتراک می‌دهد.",
  },
  {
    id: "pte-smw-2",
    moduleSlug: "select-missing-word",
    skill: "listening",
    title: "Indoor Air Quality in Winter Offices",
    faTitle: "تکمیل جمله پایانی درباره تهویه هوای دفاتر کاری در زمستان",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 45,
    readAloudOrAudioText:
      "During harsh Canadian winters, commercial buildings are tightly sealed to conserve heat and minimize utility bills. While this insulation keeps indoor temperatures comfortable, insufficient fresh air circulation can cause carbon dioxide levels to rise by mid-afternoon, leaving employees feeling [BEEP]",
    mcqQuestionPrompt:
      "Listen to the recording. The last word or group of words has been replaced by a beep. Select the correct option to complete the recording.",
    mcqChoices: [
      {
        id: "smw2-a",
        text: "drowsy and unfocused",
        isCorrect: true,
      },
      {
        id: "smw2-b",
        text: "energized and alert",
        isCorrect: false,
      },
      {
        id: "smw2-c",
        text: "freezing cold outdoors",
        isCorrect: false,
      },
      {
        id: "smw2-d",
        text: "wealthy and promoted",
        isCorrect: false,
      },
    ],
    scoringNotesFa:
      "گزینه ۱ (drowsy and unfocused) صحیح است: افزایش دی‌اکسید کربن در بعدازظهر باعث خواب‌آلودگی و کاهش تمرکز کارکنان می‌شود.",
  },

  // =========================================================================
  // 19. LISTENING — HIGHLIGHT INCORRECT WORDS (HIW)
  // =========================================================================
  {
    id: "pte-hiw-1",
    moduleSlug: "highlight-incorrect-words",
    skill: "listening",
    title: "Community Library Digital Archive Expansion",
    faTitle: "تشخیص ۵ کلمه مغایر در متن دیجیتالی‌سازی کتابخانه عمومی",
    levelBadge: "CLB 9+",
    recordOrWorkSeconds: 75,
    readAloudOrAudioText:
      "Our municipal library system has launched an ambitious project to digitize historical newspapers and local photographs from the nineteenth century. Volunteers carefully scan fragile pages using high-resolution optical equipment so that students and historians can search the collection remotely without damaging the original paper documents.",
    passageText:
      "Our municipal library system has launched an optional project to digitize historical newspapers and local paintings from the nineteenth century. Volunteers carefully scan fragile pages using high-resolution medical equipment so that students and tourists can search the collection remotely without destroying the original paper documents.",
    hiwWrongWords: ["optional", "paintings", "medical", "tourists", "destroying"],
    scoringNotesFa:
      "۵ کلمه مغایر در متن مکتوب (که باید روی آن‌ها کلیک کنید): ۱. optional (در صوت: ambitious) ۲. paintings (در صوت: photographs) ۳. medical (در صوت: optical) ۴. tourists (در صوت: historians) ۵. destroying (در صوت: damaging).",
  },
  {
    id: "pte-hiw-2",
    moduleSlug: "highlight-incorrect-words",
    skill: "listening",
    title: "Workplace Fire Drill & Emergency Assembly Protocol",
    faTitle: "تشخیص ۵ کلمه مغایر در دستورالعمل مانور ایمنی ساختمان",
    levelBadge: "CLB 9",
    recordOrWorkSeconds: 75,
    readAloudOrAudioText:
      "Please be advised that building management will conduct a mandatory fire alarm inspection this Thursday afternoon at two o'clock. When the siren sounds, all employees must leave their workstations immediately, use the nearest emergency stairwell, and gather at the designated parking lot across the street until the safety warden grants permission to return.",
    passageText:
      "Please be advised that building management will conduct a voluntary fire alarm inspection this Thursday morning at two o'clock. When the siren sounds, all employees must lock their workstations immediately, use the nearest emergency elevator, and gather at the designated parking lot across the street until the safety director grants permission to return.",
    hiwWrongWords: ["voluntary", "morning", "lock", "elevator", "director"],
    scoringNotesFa:
      "۵ کلمه مغایر در متن مکتوب: ۱. voluntary (در صوت: mandatory) ۲. morning (در صوت: afternoon) ۳. lock (در صوت: leave) ۴. elevator (در صوت: stairwell) ۵. director (در صوت: warden).",
  },
];

// ===========================================================================
// HELPER FUNCTIONS (WITH APEUNI PREDICTION & TEMPLATE ENRICHMENT)
// ===========================================================================
const DI_STANDARD_TEMPLATE = [
  "1. Introduction: The provided [bar chart / line graph / layout map / process diagram] illustrates key information regarding [Chart Title].",
  "2. Highest / First Point: Looking at the details, the most prominent feature is [Category A], which stands at [Highest Value / Stage 1].",
  "3. Contrast / Second Point: In contrast, [Category B] recorded a notable shift from [Value 1] to [Value 2], while [Category C] remained at [Lowest Value].",
  "4. Conclusion: Overall, the diagram highlights a clear upward/seasonal trend in [Main Topic] over the observed period.",
];

const RTS_STANDARD_TEMPLATE = [
  "1. Greeting & Context: Hi [Name / Title], this is [My Name] calling regarding [the specific situation / appointment / report].",
  "2. Explaining the Issue: Unfortunately, [explain the unexpected problem or constraint clearly in one sentence].",
  "3. Actionable Solution / Request: Because of this, would it be possible to [state your polite request or alternative solution]?",
  "4. Polite Sign-off: Please let me know if that works for you, and thank you so much for your understanding!",
];

export function getPteModulesBySkill(skill: PteSkill): PteModuleMeta[] {
  return PTE_MODULES_META.filter((m) => m.skill === skill);
}

export function getPteModuleMeta(slug: string): PteModuleMeta {
  return (
    PTE_MODULES_META.find((m) => m.slug === slug) || PTE_MODULES_META[0]
  );
}

export function enrichPteQuestionItem(
  item: PteQuestionItem,
  indexInModule: number
): PteQuestionItem {
  const meta = getPteModuleMeta(item.moduleSlug);
  const codeNum = 101 + indexInModule;
  const appearances = [34, 28, 19, 23, 12, 31];
  const appCount =
    item.appearanceCount ?? appearances[indexInModule % appearances.length];

  return {
    ...item,
    questionCode: item.questionCode || `#${meta.abbr}-${codeNum}`,
    isCoreP: Boolean(item.isCoreP),
    isMonthlyNew: item.isMonthlyNew ?? (indexInModule === 0 || indexInModule === 2 || !!item.isAiGenerated),
    appearanceCount: appCount,
    templateLines:
      item.templateLines ||
      (item.moduleSlug === "describe-image"
        ? DI_STANDARD_TEMPLATE
        : item.moduleSlug === "respond-to-situation"
          ? RTS_STANDARD_TEMPLATE
          : undefined),
  };
}

export function getSeedPteItemsByModule(
  moduleSlug: PteModuleSlug
): PteQuestionItem[] {
  return PTE_CORE_QUESTIONS_BANK.filter(
    (q) => q.moduleSlug === moduleSlug
  ).map((item, idx) => enrichPteQuestionItem(item, idx));
}

export function getSeedPteCountByModule(moduleSlug: PteModuleSlug): number {
  return PTE_CORE_QUESTIONS_BANK.filter((q) => q.moduleSlug === moduleSlug)
    .length;
}


