/**
 * Comprehensive Exam Specifications & Structure Guide
 * Standardized data for CELPIP, PTE Core, TCF Canada, and TEF Canada.
 */

export type ExamKey = "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
export type ExamSpecId = ExamKey;

export interface TaskWeightSpec {
    name: string;
    nameFa?: string;
    weight: "critical" | "very-high" | "high" | "medium-high" | "medium" | "low" | string;
    weightLabelFa: string; // "بحرانی" | "بسیار بالا" | "بالا" | "متوسط به بالا" | "متوسط" | "کم"
    weightPercentage?: string; // e.g. "15%", "18%"
    skills: Array<"Speaking" | "Writing" | "Reading" | "Listening" | string>;
    itemCountOrTime?: string; // e.g. "۶-۷ آیتم", "۱۰ دقیقه", "۳-۴ جمله"
    description: string;
    hasNegativeMarking?: boolean;
    penalty?: string; // "دارای نمره منفی"
}

export interface ExamSectionSpec {
    name: string;
    duration: string;
    taskCount: string;
    description: string;
    questionTypes?: string[];
    keyTips?: string[];
    /** Short task summary (e.g. "6 tasks"). Mirrors `taskCount`. */
    tasks?: string;
    /** Short description. Mirrors `description`. */
    desc?: string;
    /** Detailed tasks breakdown with weight, integrated skills, penalty, and description */
    detailedTasks?: TaskWeightSpec[];
}

export interface ExamSpec {
    id: ExamKey;
    examName: string;
    totalDuration: string;
    durationMinutes?: number;
    totalSections: string | number;
    scoringLogic?: string;
    rolloverRule: string;
    benchmark: string;
    sections: ExamSectionSpec[];
    importantRules: string[];
    // Backwards compatibility properties
    title: string;
    shortName: string;
    organizingBody: string;
    timeRolloverRule: string;
    scoringScale: string;
    benchmarkTarget: string;
    brandTheme: {
        primary: string;
        border: string;
        badgeBg: string;
        badgeText: string;
        accentText: string;
        buttonClass: string;
    };
    criticalRules: string[];
    /** Simplified aliases (mirror totalDuration / scoringScale / importantRules). */
    totalTime?: string;
    scoring?: string;
    keyRules?: string[];
}

export type ExamSpecification = ExamSpec;

export const EXAM_SPECS: Record<ExamKey, ExamSpec> = {
    celpip: {
        id: "celpip",
        examName: "CELPIP General (Canadian English Language Proficiency Index Program)",
        title: "CELPIP General (Canadian English Language Proficiency Index Program)",
        shortName: "CELPIP",
        organizingBody: "Paragon Testing Enterprises / Prometric (IRCC Approved)",
        totalDuration: "Approx. 3 hours (single sitting, no separate speaking appointment)",
        totalSections: "4 Skills (Listening, Reading, Writing, Speaking)",
        rolloverRule:
            "NO TIME ROLLOVER: Each task operates with an independent, dedicated countdown timer. Finishing a task early DOES NOT roll over any spare seconds to subsequent tasks or sections. Remaining time is permanently forfeited once you click 'Next'.",
        timeRolloverRule:
            "NO TIME ROLLOVER: Each task operates with an independent, dedicated countdown timer. Finishing a task early DOES NOT roll over any spare seconds to subsequent tasks or sections. Remaining time is permanently forfeited once you click 'Next'.",
        benchmark: "CLB 4–12 (Target: CLB 7 minimum for Express Entry, CLB 9 for maximum CRS bonus)",
        scoringScale: "CLB Levels 3 to 12 (1:1 direct equivalence with Canadian Language Benchmarks)",
        benchmarkTarget: "Target: CLB 7 (minimum for Express Entry) | CLB 9 (maximum CRS skill transferability bonus)",
        brandTheme: {
            primary: "bg-[#1A365D]",
            border: "border-[#2B6CB0]",
            badgeBg: "bg-blue-50 dark:bg-blue-950/60",
            badgeText: "text-blue-900 dark:text-blue-200",
            accentText: "text-[#2B6CB0]",
            buttonClass: "bg-[#2B6CB0] hover:bg-[#1A365D] text-white border-blue-700",
        },
        sections: [
            {
                name: "Listening",
                taskCount: "6 Parts (38 Questions)",
                duration: "46–55 min",
                description: "Authentic Canadian audio conversations, problem-solving, news items, and a video-based discussion scenario.",
                questionTypes: [
                    "Part 1: Listening to Problem Solving (8 questions)",
                    "Part 2: Listening to Daily Life Conversation (5 questions)",
                    "Part 3: Listening for Information (6 questions)",
                    "Part 4: Listening to a News Item (5 questions)",
                    "Part 5: Listening to a Discussion / Video (8 questions)",
                    "Part 6: Listening to Viewpoints (6 questions)",
                ],
                keyTips: [
                    "فایل‌های صوتی فقط یک‌بار پخش می‌شوند؛ یادداشت‌برداری روی کاغذهای رسمی آزمون حیاتی است.",
                    "سوالات فقط پس از پایان فایل صوتی نمایش داده می‌شوند، بنابراین باید جزئیات را حین گوش دادن یادداشت کنید.",
                ],
            },
            {
                name: "Reading",
                taskCount: "4 Parts (38 Questions)",
                duration: "43–56 min",
                description: "Reading correspondence, diagrams, informative texts, and competing viewpoints with multiple choice and dropdown menus.",
                questionTypes: [
                    "Part 1: Reading Correspondence (11 questions)",
                    "Part 2: Reading to Apply a Diagram (8 questions)",
                    "Part 3: Reading for Information (9 questions with A-D + E: Not Given)",
                    "Part 4: Reading for Viewpoints (10 questions)",
                ],
                keyTips: [
                    "قبل از خواندن متن‌های طولانی، ابتدا سوالات را روزنامه‌وار (Skim) بخوانید.",
                    "در بخش ۳، به گزینه‌های 'Not Given' دقت ویژه‌ای داشته باشید.",
                ],
            },
            {
                name: "Writing",
                taskCount: "2 Tasks",
                duration: "53 min",
                description: "Task 1 (Email: 27 min) and Task 2 (Survey Response: 26 min) with target word counts of 150–200 words each.",
                questionTypes: [
                    "Task 1: Writing an Email (27 min, 150–200 words)",
                    "Task 2: Responding to Survey Questions (26 min, 150–200 words)",
                ],
                keyTips: [
                    "برای جلوگیری از کسر نمره، تعداد کلمات نباید کمتر از ۱۵۰ یا بیشتر از ۲۰۰ باشد.",
                    "قابلیت کپی-پیست و غلط‌یاب مرورگر در آزمون غیرفعال است.",
                ],
            },
            {
                name: "Speaking",
                taskCount: "8 Tasks",
                duration: "15 min",
                description: "Computer-recorded responses covering advice, storytelling, scene descriptions, opinions, and visual comparisons.",
                questionTypes: [
                    "Task 1: Giving Advice (30s prep / 90s rec)",
                    "Task 2: Talking about a Personal Experience (30s prep / 60s rec)",
                    "Task 3: Describing a Scene (30s prep / 60s rec)",
                    "Task 4: Making Predictions (30s prep / 60s rec)",
                    "Task 5: Comparing and Persuading (60s prep / 60s rec)",
                    "Task 6: Dealing with a Difficult Situation (60s prep / 60s rec)",
                    "Task 7: Expressing Opinions (30s prep / 90s rec)",
                    "Task 8: Describing an Unusual Situation (30s prep / 60s rec)",
                ],
                keyTips: [
                    "ضبط صدا بلافاصله پس از پایان زمان آماده‌سازی شروع می‌شود؛ به محض شنیدن صدای بوق صحبت کنید.",
                    "از عبارات روان و پیوسته به انگلیسی کانادایی با دایره واژگان متنوع استفاده کنید.",
                ],
            },
        ],
        importantRules: [
            "Time per task is strictly isolated; finishing early permanently forfeits unused time with NO rollover.",
            "All listening tracks play only ONCE with zero replay or rewind allowed.",
            "Browser spellchecker, copy-paste, and right-click are completely disabled in official testing.",
            "In speaking, silence lasting more than a few seconds will severely hurt your Content/Coherence score.",
            "There are unscored experimental questions included by Paragon for test calibration.",
        ],
        criticalRules: [
            "Time per task is strictly isolated; finishing early permanently forfeits unused time with NO rollover.",
            "All listening tracks play only ONCE with zero replay or rewind allowed.",
            "Browser spellchecker, copy-paste, and right-click are completely disabled in official testing.",
            "In speaking, silence lasting more than a few seconds will severely hurt your Content/Coherence score.",
            "There are unscored experimental questions included by Paragon for test calibration.",
        ],
        keyRules: [
            "Time per task is strictly isolated; finishing early permanently forfeits unused time with NO rollover.",
            "All listening tracks play only ONCE with zero replay or rewind allowed.",
            "Browser spellchecker, copy-paste, and right-click are completely disabled in official testing.",
            "In speaking, silence lasting more than a few seconds will severely hurt your Content/Coherence score.",
            "There are unscored experimental questions included by Paragon for test calibration.",
        ],
    },

    "pte-core": {
        id: "pte-core",
        examName: "PTE Core (Pearson Test of English Core)",
        title: "آزمون پیرسون کور (PTE Core) برای مهاجرت به کانادا",
        shortName: "PTE Core",
        organizingBody: "Pearson PLC (IRCC Approved for Canadian Immigration)",
        durationMinutes: 120,
        totalDuration: "120 دقیقه (۲ ساعت آزمون کامپیوتری)",
        totalSections: 3,
        scoringLogic: "سیستم Integrated Scoring (هر تسک همزمان به چند مهارت نمره می‌دهد؛ نمره کل ۱۰–۹۰ میانگین ساده چهار مهارت نیست)",
        scoringScale: "مقیاس ۱۰ تا ۹۰ پیرسون (معادل‌سازی رسمی ژانویه ۲۰۲۶ با CLB 3 تا CLB 10)",
        benchmark: "Pearson Scale 10–90 (CLB 7: L60/R60/S68/W69 | CLB 9: L82/R78/S84/W88)",
        benchmarkTarget: "هدف: CLB 7 (L60/R60/S68/W69) | CLB 9 (L82/R78/S84/W88) | CLB 10 (L89/R88/S89/W90)",
        rolloverRule:
            "PARTIAL SECTION TIME BANKING: در Part 1 (Speaking & Writing) هر تسک تایمر مستقل دارد. در Part 2 (Reading: ۲۷ تا ۳۷ دقیقه) تایمر کل بخش اشتراکی است. در Part 3 (Listening: ۲۲ تا ۳۷ دقیقه) تسک SST تایمر مستقل ۸ دقیقه‌ای و ۶ تسک بعدی تایمر اشتراکی دارند.",
        timeRolloverRule:
            "PARTIAL SECTION TIME BANKING: در Part 1 (Speaking & Writing) هر تسک تایمر مستقل دارد. در Part 2 (Reading: ۲۷ تا ۳۷ دقیقه) تایمر کل بخش اشتراکی است. در Part 3 (Listening: ۲۲ تا ۳۷ دقیقه) تسک SST تایمر مستقل ۸ دقیقه‌ای و ۶ تسک بعدی تایمر اشتراکی دارند.",
        brandTheme: {
            primary: "bg-indigo-600",
            border: "border-indigo-500",
            badgeBg: "bg-indigo-50 dark:bg-indigo-950/60",
            badgeText: "text-indigo-900 dark:text-indigo-200",
            accentText: "text-indigo-600",
            buttonClass: "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700",
        },
        sections: [
            {
                name: "Part 1: Speaking & Writing (~50 Mins | Per-Question Timer • No Essay)",
                duration: "~50 دقیقه",
                taskCount: "7 نوع تسک",
                description: "سنجش مکالمه و نگارش با تایمر مستقل برای هر تسک (RA, RS, DI, RTS, ASQ, SWT, WE). در PTE Core تسک Write Essay وجود ندارد و به‌جای آن Write Email ارزیابی می‌شود.",
                tasks: "۷ نوع تسک",
                desc: "سنجش همزمان Speaking و Writing با تایمرهای مستقل برای هر سوال (بدون Essay)",
                keyTips: [
                    "قانون سکوت ۳ ثانیه: در تمام ۵ تسک Speaking، اگر بیش از ۳ ثانیه سکوت کنید میکروفون خودکار قطع و Completed می‌شود.",
                    "بوق شروع: در RA، DI و RTS بوق شروع پخش می‌شود، اما در Repeat Sentence و Answer Short Question بوق وجود ندارد.",
                    "تسک Summarize Written Text در PTE Core باید بین ۲۵ تا ۵۰ کلمه (۱ یا چند جمله کامل با حرف بزرگ و نقطه) نوشته شود.",
                    "تسک Write Email هدف ۸۰ تا ۱۲۰ کلمه (Form 2: ۵۰–۱۲۰ کلمه) دارد و اگر Content=0 یا Form=0 شود، کل نمره صفر می‌شود.",
                ],
                detailedTasks: [
                    {
                        name: "Read Aloud",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "15%",
                        skills: ["Speaking", "Reading"],
                        itemCountOrTime: "۶-۷ آیتم • ۳۰–۴۰s",
                        description: "بوق شروع دارد • روخوانی دقیق و روان (توقف خودکار پس از ۳ ثانیه سکوت)",
                    },
                    {
                        name: "Repeat Sentence",
                        weight: "critical",
                        weightLabelFa: "بحرانی",
                        weightPercentage: "15%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۱۰-۱۲ آیتم • ۴۰s max",
                        description: "بدون بوق شروع • پخش تک‌بار • حداکثر ۴۰ ثانیه ضبط (توقف خودکار پس از ۳ ثانیه سکوت)",
                    },
                    {
                        name: "Describe Image",
                        weight: "medium",
                        weightLabelFa: "متوسط",
                        weightPercentage: "5%",
                        skills: ["Speaking"],
                        itemCountOrTime: "۳-۴ آیتم • ۲۵s/۴۰s",
                        description: "بوق شروع دارد • ۲۵ ثانیه آماده‌سازی + ۴۰ ثانیه توصیف تصویر (قانون سکوت ۳ ثانیه)",
                    },
                    {
                        name: "Respond to a Situation",
                        weight: "medium-high",
                        weightLabelFa: "متوسط به بالا",
                        weightPercentage: "6%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۲-۴ آیتم • ۲۰s/۴۰s",
                        description: "بوق شروع دارد • ۲۰ ثانیه آماده‌سازی + ۴۰ ثانیه پاسخ به موقعیت روزمره (قانون سکوت ۳ ثانیه)",
                    },
                    {
                        name: "Answer Short Question",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۵-۶ آیتم • ۱۰s",
                        description: "بدون بوق شروع • پاسخ کوتاه در ۱۰ ثانیه (قانون سکوت ۳ ثانیه)",
                    },
                    {
                        name: "Summarize Written Text",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "8%",
                        skills: ["Writing", "Reading"],
                        itemCountOrTime: "۱-۲ متن (۱۰ دقیقه)",
                        description: "خلاصه ۲۵ تا ۵۰ کلمه‌ای در ۱ یا چند جمله کامل (Form 1: ۵–۲۴ یا ۵۱–۶۰ کلمه)",
                    },
                    {
                        name: "Write Email",
                        weight: "very-high",
                        weightLabelFa: "بسیار بالا",
                        weightPercentage: "10%",
                        skills: ["Writing"],
                        itemCountOrTime: "۱-۲ ایمیل (۹ دقیقه)",
                        description: "بدون Essay در PTE Core • هدف ۸۰–۱۲۰ کلمه (Form 2: ۵۰–۱۲۰) • Content=0 یا Form=0 کل نمره را صفر می‌کند",
                    },
                ],
            },
            {
                name: "Part 2: Reading (27–37 Mins | Shared Timer Across Section)",
                duration: "۲۷ تا ۳۷ دقیقه",
                taskCount: "5 نوع تسک",
                description: "بخش درک مطلب با یک تایمر اشتراکی ۲۷ تا ۳۷ دقیقه‌ای برای تمام سوالات بدون تایمر تکی.",
                tasks: "۵ نوع تسک",
                desc: "تایمر اشتراکی ۲۷ تا ۳۷ دقیقه‌ای برای کل بخش ریدینگ",
                keyTips: [
                    "تسک Reading & Writing FIB بالاترین وزن را دارد؛ حدود ۲ دقیقه برای هر سوال آن زمان بگذارید.",
                    "نمره منفی (+1/-1، حداقل ۰) در ریدینگ فقط در Multiple Choice (Multiple Answers) اعمال می‌شود.",
                    "در Re-order Paragraphs به ازای هر جفت پاراگراف متوالی درست (+1 Pair) امتیاز می‌گیرید.",
                ],
                detailedTasks: [
                    {
                        name: "Reading & Writing FIB",
                        weight: "critical",
                        weightLabelFa: "بحرانی",
                        weightPercentage: "14%",
                        skills: ["Reading", "Writing"],
                        itemCountOrTime: "۵-۶ آیتم",
                        description: "۵-۶ آیتم | منوی کشویی ۴گزینه‌ای در متن (+1/blank، بدون نمره منفی)",
                    },
                    {
                        name: "Multiple Choice, Multiple Answers",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Reading"],
                        itemCountOrTime: "۱-۲ سوال",
                        hasNegativeMarking: true,
                        penalty: "نمره منفی (+1/-1)",
                        description: "۱-۲ سوال | انتخاب چندپاسخی (+1/-1، حداقل ۰)",
                    },
                    {
                        name: "Re-order Paragraphs",
                        weight: "medium",
                        weightLabelFa: "متوسط",
                        weightPercentage: "4%",
                        skills: ["Reading"],
                        itemCountOrTime: "۲-۳ آیتم",
                        description: "۲-۳ آیتم | مرتب‌سازی پاراگراف‌ها (+1 به ازای هر جفت متوالی درست)",
                    },
                    {
                        name: "Reading FIB",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Reading"],
                        itemCountOrTime: "۴-۵ آیتم",
                        description: "۴-۵ آیتم | کشیدن و رها کردن کلمات از بانک کلمات (+1/blank، بدون نمره منفی)",
                    },
                    {
                        name: "Multiple Choice, Single Answer",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Reading"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب یک گزینه صحیح (+1/0، بدون نمره منفی)",
                    },
                ],
            },
            {
                name: "Part 3: Listening (22–37 Mins | Mixed Timer)",
                duration: "۲۲ تا ۳۷ دقیقه",
                taskCount: "7 نوع تسک",
                description: "بخش شنیداری با تایمر مستقل ۸ دقیقه‌ای برای خلاصه صوتی (SST) و تایمر اشتراکی برای ۶ تسک بعدی تا دیکته پایانی.",
                tasks: "۷ نوع تسک",
                desc: "تایمر ترکیبی: تایمر اختصاصی ۸ دقیقه برای SST و تایمر اشتراکی برای ۶ تسک بعدی",
                keyTips: [
                    "حتماً ۵ تا ۷ دقیقه زمان در تایمر اشتراکی برای تسک Write from Dictation در انتهای آزمون ذخیره کنید.",
                    "نمره منفی (+1/-1، حداقل ۰) فقط در MCM-L و Highlight Incorrect Words اعمال می‌شود.",
                    "در SST اگر Content=0 یا Form=0 شود، کل نمره آن تسک صفر می‌شود (بازه طلایی ۲۰–۳۰ کلمه).",
                ],
                detailedTasks: [
                    {
                        name: "Summarize Spoken Text",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۱-۲ صوت (۸ دقیقه)",
                        description: "تایمر مستقل ۸ دقیقه • ۲۰–۳۰ کلمه (Form 1: ۵–۱۹ یا ۳۱–۴۰) • Content=0 یا Form=0 کل نمره را صفر می‌کند",
                    },
                    {
                        name: "Multiple Choice, Multiple Answers",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        hasNegativeMarking: true,
                        penalty: "نمره منفی (+1/-1)",
                        description: "۱-۲ سوال | انتخاب چندپاسخی (+1/-1، حداقل ۰)",
                    },
                    {
                        name: "Fill in the Blanks",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "6%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۲-۳ متن صوتی",
                        description: "۲-۳ متن صوتی | تایپ فوری کلمات جاافتاده حین پخش (+1/word، بدون نمره منفی)",
                    },
                    {
                        name: "Multiple Choice, Single Answer",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب یک گزینه صحیح (+1/0، بدون نمره منفی)",
                    },
                    {
                        name: "Select Missing Word",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب گزینه جایگزین صدای بوق پایانی (+1/0، بدون نمره منفی)",
                    },
                    {
                        name: "Highlight Incorrect Words",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Listening", "Reading"],
                        itemCountOrTime: "۲-۳ متن",
                        hasNegativeMarking: true,
                        penalty: "نمره منفی (+1/-1)",
                        description: "۲-۳ متن | کلیک روی کلمات مغایر با صوت (+1/-1، حداقل ۰)",
                    },
                    {
                        name: "Write from Dictation",
                        weight: "critical",
                        weightLabelFa: "بحرانی (King Maker)",
                        weightPercentage: "18%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۳-۴ جمله صوتی",
                        description: "۳-۴ جمله صوتی | تایپ املای دقیق جمله (+1/word، بدون نمره منفی)",
                    },
                ],
            },
        ],
        importantRules: [
            "قانون ۳ ثانیه میکروفون: در تمام ۵ تسک Speaking اگر بیش از ۳ ثانیه سکوت کنید، میکروفون خودکار بسته و Completed می‌شود.",
            "در PTE Core هیچ تسک Write Essay وجود ندارد و به‌جای آن Write Email (۹ دقیقه، ۸۰–۱۲۰ کلمه) ارزیابی می‌شود.",
            "نمره منفی (+1/-1، حداقل ۰) فقط در سه تسک MCM-R، MCM-L و Highlight Incorrect Words اعمال می‌شود.",
            "قانون Zero-Score Gating: در Write Email و Summarize Spoken Text اگر Content=0 یا Form=0 شود، کل نمره آن تسک صفر می‌شود.",
            "تسک Summarize Written Text باید بین ۲۵ تا ۵۰ کلمه در ۱ یا چند جمله کامل نوشته شود.",
            "تمامی فایل‌های صوتی فقط یک‌بار پخش می‌شوند و نمره کل ۱۰–۹۰ میانگین ساده چهار مهارت نیست.",
        ],
        criticalRules: [
            "قانون ۳ ثانیه میکروفون: در تمام ۵ تسک Speaking اگر بیش از ۳ ثانیه سکوت کنید، میکروفون خودکار بسته و Completed می‌شود.",
            "در PTE Core هیچ تسک Write Essay وجود ندارد و به‌جای آن Write Email (۹ دقیقه، ۸۰–۱۲۰ کلمه) ارزیابی می‌شود.",
            "نمره منفی (+1/-1، حداقل ۰) فقط در سه تسک MCM-R، MCM-L و Highlight Incorrect Words اعمال می‌شود.",
            "قانون Zero-Score Gating: در Write Email و Summarize Spoken Text اگر Content=0 یا Form=0 شود، کل نمره آن تسک صفر می‌شود.",
            "تسک Summarize Written Text باید بین ۲۵ تا ۵۰ کلمه در ۱ یا چند جمله کامل نوشته شود.",
            "تمامی فایل‌های صوتی فقط یک‌بار پخش می‌شوند و نمره کل ۱۰–۹۰ میانگین ساده چهار مهارت نیست.",
        ],
        keyRules: [
            "قانون ۳ ثانیه میکروفون: در تمام ۵ تسک Speaking اگر بیش از ۳ ثانیه سکوت کنید، میکروفون خودکار بسته و Completed می‌شود.",
            "در PTE Core هیچ تسک Write Essay وجود ندارد و به‌جای آن Write Email (۹ دقیقه، ۸۰–۱۲۰ کلمه) ارزیابی می‌شود.",
            "نمره منفی (+1/-1، حداقل ۰) فقط در سه تسک MCM-R، MCM-L و Highlight Incorrect Words اعمال می‌شود.",
            "قانون Zero-Score Gating: در Write Email و Summarize Spoken Text اگر Content=0 یا Form=0 شود، کل نمره آن تسک صفر می‌شود.",
            "تسک Summarize Written Text باید بین ۲۵ تا ۵۰ کلمه در ۱ یا چند جمله کامل نوشته شود.",
            "تمامی فایل‌های صوتی فقط یک‌بار پخش می‌شوند و نمره کل ۱۰–۹۰ میانگین ساده چهار مهارت نیست.",
        ],
    },

    "tcf-canada": {
        id: "tcf-canada",
        examName: "TCF Canada (Test de connaissance du français pour le Canada)",
        title: "TCF Canada (Test de connaissance du français pour le Canada)",
        shortName: "TCF Canada",
        organizingBody: "France Éducation international (Ministère de l'Éducation nationale, France)",
        totalDuration: "2 hours 47 minutes",
        totalSections: "4 Épreuves obligatoires (CO, CE, EE, EO)",
        rolloverRule:
            "NO TIME ROLLOVER: Compréhension Orale (35 min) and Compréhension Écrite (60 min) operate under strict session-controlled timing. Expression Écrite (60 min) is timed for all 3 tasks combined. Expression Orale (12 min) is timed in direct examiner interaction. No time rolls over.",
        timeRolloverRule:
            "NO TIME ROLLOVER: Compréhension Orale (35 min) and Compréhension Écrite (60 min) operate under strict session-controlled timing. Expression Écrite (60 min) is timed for all 3 tasks combined. Expression Orale (12 min) is timed in direct examiner interaction. No time rolls over.",
        benchmark: "NCLC 4–12 (Target: NCLC 7 / B2 minimum for Express Entry, NCLC 9 / C1 for CRS bonus)",
        scoringScale: "Niveaux NCLC 4 à 10+ / Échelle FEI de 100 à 699 points",
        benchmarkTarget: "Target: NCLC 7 (Niveau B2) pour Entrée Express | NCLC 9 (Niveau C1) pour bonus CRS maximal",
        brandTheme: {
            primary: "bg-[#1B365D]",
            border: "border-[#C5A059]",
            badgeBg: "bg-blue-50 dark:bg-blue-950/60",
            badgeText: "text-blue-900 dark:text-blue-200",
            accentText: "text-[#C5A059]",
            buttonClass: "bg-[#1B365D] hover:bg-[#0D233A] text-white border-[#C5A059]",
        },
        sections: [
            {
                name: "Compréhension Orale (CO)",
                taskCount: "39 Questions QCM",
                duration: "35 minutes",
                description: "Écoute de documents audio authentiques du quotidien, de la radio et de conférences (Niveaux A1 à C2).",
                questionTypes: [
                    "Niveau A1/A2 : Situations et messages de la vie courante",
                    "Niveau B1/B2 : Discussions, émissions radiophoniques et débats publics",
                    "Niveau C1/C2 : Conférences, exposés scientifiques et discours complexes",
                ],
                keyTips: [
                    "فقط یک‌بار امکان شنیدن فایل صوتی وجود دارد و امکان پخش مجدد نیست.",
                    "نمره منفی وجود ندارد؛ به تمام سوالات بدون استثنا پاسخ دهید!",
                ],
            },
            {
                name: "Compréhension Écrite (CE)",
                taskCount: "39 Questions QCM",
                duration: "60 minutes",
                description: "Lecture de notes de service, courriers administratifs, articles de presse et textes d'analyse littéraire.",
                questionTypes: [
                    "Niveau A1/A2 : Annonces, menus, courriels et horaires",
                    "Niveau B1/B2 : Articles journalistiques et rapports d'activité",
                    "Niveau C1/C2 : Textes d'opinion, synthèses et analyses critiques",
                ],
                keyTips: [
                    "زمان خود را مدیریت کنید: حدود ۱ دقیقه برای ۲۰ سوال اول و حدود ۲ دقیقه برای سوالات پیچیده پایانی.",
                ],
            },
            {
                name: "Expression Écrite (EE)",
                taskCount: "3 Tâches obligatoires",
                duration: "60 minutes",
                description: "Rédaction continue selon 3 consignes progressives : message court, récit d'expérience, et comparaison de deux points de vue.",
                questionTypes: [
                    "Tâche 1 : Message court / invitation (60 à 120 mots)",
                    "Tâche 2 : Article ou récit d'expérience personnelle (120 à 150 mots)",
                    "Tâche 3 : Deux opinions contradictoires + prise de position (120 à 180 mots)",
                ],
                keyTips: [
                    "محدوده کلمات را با دقت رعایت کنید. نوشتن کمتر از حد مجاز جریمه سنگینی دارد.",
                    "از رابط‌های منطقی متنوع استفاده کنید و به صرف درست زمان‌های گذشته توجه ویژه داشته باشید.",
                ],
            },
            {
                name: "Expression Orale (EO)",
                taskCount: "3 Tâches consécutives",
                duration: "12 minutes",
                description: "Entretien dirigé en 3 parties face à un examinateur certifié FEI ou devant microphone.",
                questionTypes: [
                    "Tâche 1 : Entretien sans préparation (2 minutes)",
                    "Tâche 2 : Exercice en interaction / poser des questions (5 min 30 s dont 2 min prép)",
                    "Tâche 3 : Expression d'un point de vue argumenté (4 min 30 s dont 1 min 30 prép)",
                ],
                keyTips: [
                    "در تسک ۲، باید فعال باشید و حداقل ۸ تا ۱۰ سوال دقیق و متنوع بپرسید.",
                    "در تسک ۳، استدلال خود را با مقدمه، دلایل همراه با مثال و نتیجه‌گیری ساختاردهی کنید.",
                ],
            },
        ],
        importantRules: [
            "PAS DE POINTS NÉGATIFS : Au TCF Canada, une mauvaise réponse ne retire aucun point. Ne laissez jamais de case vide !",
            "Écoute strictement unique pour l'épreuve de Compréhension Orale.",
            "En Expression Écrite, le nombre de mots est vérifié mécaniquement. Tout écart sous le minimum entraîne un déclassement de niveau.",
            "L'épreuve est évaluée en double correction indépendante au siège de France Éducation international à Sèvres.",
        ],
        criticalRules: [
            "PAS DE POINTS NÉGATIFS : Au TCF Canada, une mauvaise réponse ne retire aucun point. Ne laissez jamais de case vide !",
            "Écoute strictement unique pour l'épreuve de Compréhension Orale.",
            "En Expression Écrite, le nombre de mots est vérifié mécaniquement. Tout écart sous le minimum entraîne un déclassement de niveau.",
            "L'épreuve est évaluée en double correction indépendante au siège de France Éducation international à Sèvres.",
        ],
    },

    "tef-canada": {
        id: "tef-canada",
        examName: "TEF Canada (Test d'évaluation de français pour le Canada)",
        title: "TEF Canada (Test d'évaluation de français pour le Canada)",
        shortName: "TEF Canada",
        organizingBody: "Chambre de commerce et d'industrie de région Paris Île-de-France (CCI Paris Île-de-France)",
        totalDuration: "2 hours 55 minutes",
        totalSections: "4 Épreuves obligatoires (CO, CE, EE, EO)",
        rolloverRule:
            "STRICT SECTION ISOLATION: Chaque épreuve (CO: 40 min, CE: 60 min, EE: 60 min, EO: 15 min) est cloisonnée. Le temps non consommé dans une section est définitivement perdu et ne peut pas être reporté.",
        timeRolloverRule:
            "STRICT SECTION ISOLATION: Chaque épreuve (CO: 40 min, CE: 60 min, EE: 60 min, EO: 15 min) est cloisonnée. Le temps non consommé dans une section est définitivement perdu et ne peut pas être reporté.",
        benchmark: "NCLC 4–10+ / Barème CCI Paris 0–699 (Target: NCLC 7 / B2 pour Entrée Express)",
        scoringScale: "Niveaux NCLC 4 à 10+ / Barème officiel CCI Paris Île-de-France sur 699 points (sans point négatif)",
        benchmarkTarget: "Target: NCLC 7 (Niveau B2) pour Entrée Express | NCLC 9 pour bonus CRS maximal",
        brandTheme: {
            primary: "bg-[#0F2042]",
            border: "border-[#D32F2F]",
            badgeBg: "bg-red-50 dark:bg-red-950/60",
            badgeText: "text-red-900 dark:text-red-200",
            accentText: "text-[#D32F2F]",
            buttonClass: "bg-[#0F2042] hover:bg-[#1A2E56] text-white border-red-600",
        },
        sections: [
            {
                name: "Compréhension Orale (CO)",
                taskCount: "40 Questions QCM",
                duration: "40 minutes",
                description: "40 questions à choix multiple (4 choix A–D, 1 seule écoute) sur des documents sonores authentiques : dialogues illustrés, annonces publiques, répondeurs, sondages (micro-trottoirs), chroniques radio et interviews.",
                questionTypes: [
                    "Conversations de la vie quotidienne associées à des images (dialogues illustrés)",
                    "Annonces publiques, messages sur répondeur téléphonique et informations pratiques",
                    "Micro-trottoirs (sondages d'opinion), chroniques radiophoniques et interviews d'actualité",
                    "Reportages longs et reconnaissance fine de phrases courtes à débit rapide",
                ],
                keyTips: [
                    "نمره منفی وجود ندارد: پاسخ درست = +1 امتیاز، پاسخ نادرست یا خالی = 0 امتیاز. به هر ۴۰ سوال پاسخ دهید!",
                    "در آزمون رسمی، هر فایل صوتی فقط یک بار پخش می‌شود.",
                ],
            },
            {
                name: "Compréhension Écrite (CE)",
                taskCount: "40 Questions QCM",
                duration: "60 minutes",
                description: "40 questions à choix multiple (4 choix A–D) réparties en 5 catégories officielles : documents du quotidien, phrases et textes lacunaires, lecture rapide de textes/graphiques, documents administratifs/professionnels et articles de presse.",
                questionTypes: [
                    "Documents de la vie quotidienne (7 QCM) : petites annonces, courriels, avis, menus, horaires",
                    "Phrases lacunaires & Textes à trous (10 QCM) : précision lexicale, connecteurs et structure en contexte",
                    "Lecture rapide de textes et graphiques (5 QCM) : repérage rapide dans 4 courts textes ou tableaux statistiques",
                    "Documents administratifs et professionnels (10 QCM) : notes de service, courriers d'affaires, règlements",
                    "Articles de presse (8 QCM) : compréhension approfondie d'articles journalistiques et d'éditoriaux",
                ],
                keyTips: [
                    "نمره منفی وجود ندارد (+1 برای درست، 0 برای غلط یا خالی): هرگز هیچ سوالی را بی‌پاسخ نگذارید!",
                    "زمان ۶۰ دقیقه‌ای را مدیریت کنید: حدود ۱ دقیقه برای سوالات کوتاه و حدود ۲ دقیقه برای مقالات مطبوعاتی طولانی.",
                ],
            },
            {
                name: "Expression Écrite (EE)",
                taskCount: "2 Sections obligatoires",
                duration: "60 minutes",
                description: "Section A (~25 min) : Rédiger la suite d'un fait divers au passé (80 mots min). Section B (~35 min) : Rédiger une lettre argumentative au courrier des lecteurs (200 mots min).",
                questionTypes: [
                    "Section A : La suite d'un fait divers journalistique (~25 min recommandées • 80 mots minimum)",
                    "Section B : Argumentation / Lettre ouverte au rédacteur en chef (~35 min recommandées • 200 mots minimum)",
                ],
                keyTips: [
                    "در بخش A، از زمان‌های گذشته (passé composé, imparfait, plus-que-parfait)، مجهول و نقل‌قول استفاده کنید.",
                    "در بخش B، نامه خود را ساختاردهی کنید: فرمول خطاب، بازنویسی موضوع، ۳ دلیل همراه با مثال، نتیجه‌گیری و عبارت احترام‌آمیز.",
                ],
            },
            {
                name: "Expression Orale (EO)",
                taskCount: "2 Sections face à l'examinateur",
                duration: "15 minutes",
                description: "Deux mises en situation en face-à-face avec un examinateur certifié CCI Paris Île-de-France (1 minute de préparation avant chaque section).",
                questionTypes: [
                    "Section A : Obtenir des renseignements sur une annonce — Formel / Vouvoiement (1 min prép + 5 min • poser ~10 questions)",
                    "Section B : Présenter une annonce et convaincre un ami hésitant — Informel / Tutoiement (1 min prép + 10 min • argumenter et réfuter)",
                ],
                keyTips: [
                    "حتماً لحن را رعایت کنید: استفاده از «Vouvoiement» (شما) در بخش A و «Tutoiement» (تو) در بخش B!",
                    "در بخش B، به هر ایراد ممتحن با استدلال‌های متقابل متنوع و صمیمانه پاسخ دهید.",
                ],
            },
        ],
        importantRules: [
            "PAS DE POINTS NÉGATIFS : Au TEF Canada, une réponse fausse ou vide vaut 0 point (aucune pénalité). Répondez systématiquement aux 40 QCM de CO et aux 40 QCM de CE !",
            "Écoute strictement unique pour tous les documents sonores de Compréhension Orale (40 questions en 40 minutes).",
            "En Expression Écrite (60 min au total), respectez les seuils de 80 mots minimum (Section A — Fait divers) et 200 mots minimum (Section B — Argumentation).",
            "En Expression Orale (15 min), vous disposez d'exactement 1 minute de préparation avant la Section A (5 min, vouvoiement) et 1 minute avant la Section B (10 min, tutoiement).",
        ],
        criticalRules: [
            "PAS DE POINTS NÉGATIFS : Au TEF Canada, une réponse fausse ou vide vaut 0 point (aucune pénalité). Répondez systématiquement aux 40 QCM de CO et aux 40 QCM de CE !",
            "Écoute strictement unique pour tous les documents sonores de Compréhension Orale (40 questions en 40 minutes).",
            "En Expression Écrite (60 min au total), respectez les seuils de 80 mots minimum (Section A — Fait divers) et 200 mots minimum (Section B — Argumentation).",
            "En Expression Orale (15 min), vous disposez d'exactement 1 minute de préparation avant la Section A (5 min, vouvoiement) et 1 minute avant la Section B (10 min, tutoiement).",
        ],
    },
};

/* ----------------------------------------------------------------------------
 * Canonical summary data (simplified schema). Applied on top of the detailed
 * entries above so that both the rich modal fields (questionTypes, keyTips,
 * brandTheme...) and the simplified fields (totalTime, scoring, keyRules,
 * sections[].tasks / desc) stay in sync with a single source of truth.
 * -------------------------------------------------------------------------- */
interface ExamSummary {
    title: string;
    totalTime: string;
    totalSections: string;
    rolloverRule: string;
    scoring: string;
    sections: { name: string; duration: string; tasks: string; desc: string }[];
    keyRules: string[];
}

const EXAM_SUMMARIES: Record<ExamKey, ExamSummary> = {
    celpip: {
        title: "آزمون سلپیپ جنرال (CELPIP General)",
        totalTime: "حدود ۳ ساعت (پیوسته)",
        totalSections: "۴ مهارت اصلی (شنیداری، درک مطلب، نگارش، گفتاری)",
        rolloverRule: "خیر؛ زمان ذخیره نمی‌شود. با زدن دکمه مرحله بعد (Next)، زمان باقی‌مانده می‌سوزد.",
        scoring: "معیار CLB از سطح ۴ تا ۱۲ (معیار رسمی اقامت دائم کانادا)",
        sections: [
            { name: "شنیداری (Listening)", duration: "۴۶–۵۵ دقیقه", tasks: "۶ بخش", desc: "مکالمات روزمره کانادایی؛ بخش ۵ شامل ویدیو است." },
            { name: "درک مطلب (Reading)", duration: "۴۳–۵۶ دقیقه", tasks: "۴ بخش", desc: "متون اداری و جامعه؛ بخش ۳ دارای گزینه Not Given است." },
            { name: "نگارش (Writing)", duration: "۵۳ دقیقه", tasks: "۲ تسک", desc: "تسک ۱: ایمیل (۲۷ دقیقه)؛ تسک ۲: پاسخ به نظرسنجی (۲۶ دقیقه)." },
            { name: "گفتاری (Speaking)", duration: "۱۵ دقیقه", tasks: "۸ تسک", desc: "تایمر دومرحله‌ای: زمان آمادگی و سپس ضبط پاسخ." },
        ],
        keyRules: [
            "هر دو املای بریتانیایی/کانادایی و آمریکایی پذیرفته می‌شود.",
            "فایل‌های بخش شنیداری فقط یک بار پخش می‌شوند و امکان توقف یا بازپخش ندارند.",
            "در محیط آزمون، غلط‌یاب املایی و اصلاح خودکار غیرفعال است.",
        ],
    },
    "pte-core": {
        title: "آزمون پیرسون کور (PTE Core) برای مهاجرت به کانادا",
        totalTime: "۱۲۰ دقیقه (۲ ساعت)",
        totalSections: "۳ بخش پیوسته",
        rolloverRule: "بخشی بله، بخشی خیر. در Speaking & Writing هر تسک تایمر مستقل دارد. در Reading و Listening تایمر مشترک است.",
        scoring: "سیستم Integrated Scoring (هر تسک همزمان به چند مهارت نمره می‌دهد)",
        sections: [
            { name: "Part 1: Speaking & Writing (~50 Mins | Per-Question Timer)", duration: "~50 دقیقه", tasks: "۷ نوع تسک", desc: "سنجش همزمان مکالمه و نگارش با تایمرهای مستقل برای هر سوال." },
            { name: "Part 2: Reading (~30 Mins | Shared Timer Across Section)", duration: "~30 دقیقه", tasks: "۵ نوع تسک", desc: "تایمر اشتراکی ۳۰ دقیقه‌ای برای تمام سوالات ریدینگ." },
            { name: "Part 3: Listening (~30 Mins | Mixed Timer)", duration: "~30 دقیقه", tasks: "۵ نوع تسک", desc: "تایمر ترکیبی: تایمر اختصاصی برای SST و تایمر اشتراکی تا دیکته نویسی." },
        ],
        keyRules: [
            "تسک‌های دارای نمره منفی: Multiple Choice (چند پاسخی) و Highlight Incorrect Words به ازای هر انتخاب غلط، نمره منفی دارند.",
            "سیستم Integrated Scoring: اکثر تسک‌ها نمره دو مهارت را همزمان تعیین می‌کنند (مانند Write from Dictation و Read Aloud).",
            "قانون ۳ ثانیه میکروفون: اگر تا ۳ ثانیه پس از صدای بوق سکوت کنید، میکروفون قفل می‌شود.",
            "مدیریت زمان اشتراکی در ریدینگ و لیسنینگ حیاتی است؛ حتماً ۵ تا ۷ دقیقه برای Write from Dictation ذخیره کنید.",
        ],
    },
    "tcf-canada": {
        title: "آزمون تی‌سی‌اف کانادا (TCF Canada)",
        totalTime: "۲ ساعت و ۴۵ دقیقه",
        totalSections: "۴ مهارت مجزا",
        rolloverRule: "خیر؛ زمان هر بخش کاملاً مستقل و ثابت است.",
        scoring: "معیار NCLC از سطح ۱ تا ۱۲",
        sections: [
            { name: "درک شنیداری (Compréhension orale)", duration: "۳۵ دقیقه", tasks: "۳۹ سوال", desc: "۳۹ سوال چهارگزینه‌ای." },
            { name: "درک مطلب (Compréhension écrite)", duration: "۶۰ دقیقه", tasks: "۳۹ سوال", desc: "۳۹ سوال درک متن." },
            { name: "نگارش کتبی (Expression écrite)", duration: "۶۰ دقیقه", tasks: "۳ تسک", desc: "پیام کوتاه (۶۰-۱۲۰ کلمه)، نامه (۱۲۰-۱۵۰ کلمه)، مقایسه دیدگاه‌ها (۱۲۰-۱۸۰ کلمه)." },
            { name: "بیان شفاهی (Expression orale)", duration: "۱۲ دقیقه", tasks: "۳ تسک", desc: "مصاحبه تعاملی هدایت‌شده و دفاع از نظر." },
        ],
        keyRules: [
            "آزمون فاقد نمره منفی است؛ هیچ سوالی را بی‌پاسخ نگذارید.",
            "صوت‌های بخش شنیداری تکرار یا بازپخش ندارند.",
        ],
    },
    "tef-canada": {
        title: "آزمون تف کانادا (TEF Canada — CCI Paris Île-de-France)",
        totalTime: "۲ ساعت و ۵۵ دقیقه",
        totalSections: "۴ مهارت مجزا (CO, CE, EE, EO)",
        rolloverRule: "خیر؛ زمان هر مهارت کاملاً مستقل و قفل‌شده است و به بخش بعد منتقل نمی‌شود.",
        scoring: "مقیاس ۰ تا ۶۹۹ امتیاز CCI Paris (معادل‌سازی رسمی با NCLC 1 تا NCLC 10+ — بدون نمره منفی)",
        sections: [
            { name: "درک شنیداری (Compréhension orale)", duration: "۴۰ دقیقه", tasks: "۴۰ سوال QCM", desc: "۴۰ سوال چهارگزینه‌ای با پخش تک‌بار صوت (بدون نمره منفی: +1 صحیح / 0 غلط یا خالی)." },
            { name: "درک مطلب (Compréhension écrite)", duration: "۶۰ دقیقه", tasks: "۴۰ سوال QCM", desc: "۴۰ سوال چهارگزینه‌ای در ۵ دسته رسمی (اسناد روزمره، جملات/متون ناقص، خوانش سریع و جدول، اسناد اداری و مقالات مطبوعاتی)." },
            { name: "نگارش کتبی (Expression écrite)", duration: "۶۰ دقیقه", tasks: "۲ بخش الزامی", desc: "بخش A: ادامه خبر روزنامه‌ای در گذشته (Fait divers • ۲۵ دقیقه • حداقل ۸۰ کلمه)؛ بخش B: نامه استدلالی به سردبیر (Argumentation • ۳۵ دقیقه • حداقل ۲۰۰ کلمه)." },
            { name: "بیان شفاهی (Expression orale)", duration: "۱۵ دقیقه", tasks: "۲ بخش تعاملی", desc: "بخش A: پرسیدن حدود ۱۰ سوال رسمی با ضمیر Vous درباره یک آگهی (۱ دقیقه آمادگی + ۵ دقیقه)؛ بخش B: متقاعد کردن دوست مردد با ضمیر Tu (۱ دقیقه آمادگی + ۱۰ دقیقه)." },
        ],
        keyRules: [
            "بدون نمره منفی (Pas de points négatifs): پاسخ صحیح ۱+ امتیاز و پاسخ غلط یا سفید ۰ امتیاز دارد؛ حتماً به تمام ۴۰ سوال شنیداری و ۴۰ سوال خواندن پاسخ دهید!",
            "فایل‌های صوتی بخش شنیداری (CO) در آزمون رسمی فقط یک بار پخش می‌شوند.",
            "در بخش نگارش (EE)، رعایت حداقل ۸۰ کلمه برای بخش A (خبر کوتاه) و حداقل ۲۰۰ کلمه برای بخش B (مقاله/نامه استدلالی) الزامی است.",
            "در بخش مکالمه (EO)، رعایت لحن رسمی (Vouvoiement - Vous) در بخش A و لحن دوستانه (Tutoiement - Tu) در بخش B معیار مستقیم نمره‌دهی است.",
        ],
    },
};

(Object.keys(EXAM_SUMMARIES) as ExamKey[]).forEach((key) => {
    const summary = EXAM_SUMMARIES[key];
    const spec = EXAM_SPECS[key];

    spec.title = spec.title || summary.title;
    spec.totalTime = summary.totalTime;
    spec.totalDuration = spec.totalDuration || summary.totalTime;
    spec.totalSections = spec.totalSections || summary.totalSections;
    spec.rolloverRule = summary.rolloverRule;
    spec.timeRolloverRule = summary.rolloverRule;
    spec.scoring = spec.scoringLogic || summary.scoring;
    spec.scoringScale = spec.scoringScale || summary.scoring;
    spec.keyRules = summary.keyRules;
    spec.importantRules = summary.keyRules;
    spec.criticalRules = summary.keyRules;

    spec.sections = spec.sections.map((section, i) => {
        const s = summary.sections[i];
        if (!s) return section;
        return {
            ...section,
            name: section.name || s.name,
            duration: section.duration || s.duration,
            taskCount: section.taskCount || s.tasks,
            tasks: section.taskCount || s.tasks,
            description: section.description || s.desc,
            desc: section.description || s.desc,
            detailedTasks: section.detailedTasks,
        };
    });
});

export const EXAM_SPECIFICATIONS = EXAM_SPECS;
