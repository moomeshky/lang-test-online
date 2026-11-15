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
                duration: "47 – 55 minutes",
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
                    "Audio passages play strictly ONCE. Note-taking on official scratch paper is vital.",
                    "Questions only appear AFTER the audio finishes, so you must capture details while listening.",
                ],
            },
            {
                name: "Reading",
                taskCount: "4 Parts (38 Questions)",
                duration: "55 – 60 minutes",
                description: "Reading correspondence, diagrams, informative texts, and competing viewpoints with multiple choice and dropdown menus.",
                questionTypes: [
                    "Part 1: Reading Correspondence (11 questions)",
                    "Part 2: Reading to Apply a Diagram (8 questions)",
                    "Part 3: Reading for Information (9 questions with A-D + E: Not Given)",
                    "Part 4: Reading for Viewpoints (10 questions)",
                ],
                keyTips: [
                    "Skim the questions first before reading the entire long passage.",
                    "Pay close attention to 'Not Given' options in Part 3.",
                ],
            },
            {
                name: "Writing",
                taskCount: "2 Tasks",
                duration: "53 minutes",
                description: "Task 1 (Email: 27 min) and Task 2 (Survey Response: 26 min) with target word counts of 150–200 words each.",
                questionTypes: [
                    "Task 1: Writing an Email (27 min, 150–200 words)",
                    "Task 2: Responding to Survey Questions (26 min, 150–200 words)",
                ],
                keyTips: [
                    "Do not exceed 200 words or go below 150 words to avoid score penalties.",
                    "Copy-paste and browser spellchecker are permanently disabled.",
                ],
            },
            {
                name: "Speaking",
                taskCount: "8 Tasks",
                duration: "15 – 20 minutes",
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
                    "Recording starts automatically when preparation time ends; speak immediately after the beep.",
                    "Use continuous, fluent Canadian English phrasing with varied vocabulary.",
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
        scoringLogic: "سیستم Integrated Scoring (هر تسک همزمان به چند مهارت نمره میدهد)",
        scoringScale: "مقیاس ۱۰ تا ۹۰ پیرسون (معادل‌سازی مستقیم با CLB 4 تا CLB 10+)",
        benchmark: "Pearson Scale 10–90 (Target: 68–83 for CLB 7, 84–88+ for CLB 9)",
        benchmarkTarget: "هدف: ۶۸ تا ۸۳ برای CLB 7 | ۸۴ تا ۸۸+ برای CLB 9 (حداکثر امتیاز مهاجرتی CRS)",
        rolloverRule:
            "PARTIAL SECTION TIME BANKING: در بخش Speaking & Writing هر تسک تایمر مستقل دارد. در بخش Reading تایمر کل بخش (~۳۰ دقیقه) بین سوالات به اشتراک گذاشته می‌شود.",
        timeRolloverRule:
            "PARTIAL SECTION TIME BANKING: در بخش Speaking & Writing هر تسک تایمر مستقل دارد. در بخش Reading تایمر کل بخش (~۳۰ دقیقه) بین سوالات به اشتراک گذاشته می‌شود.",
        brandTheme: {
            primary: "bg-[#005A70]",
            border: "border-[#00819C]",
            badgeBg: "bg-teal-50 dark:bg-teal-950/60",
            badgeText: "text-teal-900 dark:text-teal-200",
            accentText: "text-[#005A70]",
            buttonClass: "bg-[#005A70] hover:bg-[#004354] text-white border-teal-700",
        },
        sections: [
            {
                name: "Part 1: Speaking & Writing (~50 Mins | Per-Question Timer)",
                duration: "~50 دقیقه",
                taskCount: "7 نوع تسک",
                description: "سنجش مکالمه و نگارش با تایمر مجزا برای هر تسک (Read Aloud, Repeat Sentence, Describe Image, Respond to Situation, Summarize Written Text, Write Email).",
                tasks: "۷ نوع تسک",
                desc: "سنجش همزمان Speaking و Writing با تایمرهای مستقل برای هر سوال",
                keyTips: [
                    "قانون ۳ ثانیه میکروفون: اگر تا ۳ ثانیه پس از شنیدن بوق صحبت نکنید، ضبط قفل می‌شود.",
                    "تسک‌های Read Aloud و Repeat Sentence سهم بسیار بالایی در نمره ریدینگ و لیسنینگ دارند.",
                    "تسک Summarize Written Text باید دقیقاً در یک جمله نوشته شده و با یک نقطه تمام شود.",
                    "تسک Write Email نیاز به رعایت دقیق چارچوب ایمیل اداری یا دوستانه در ۸۰ تا ۱۲۰ کلمه دارد.",
                ],
                detailedTasks: [
                    {
                        name: "Read Aloud",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "15%",
                        skills: ["Speaking", "Reading"],
                        itemCountOrTime: "۶-۷ آیتم",
                        description: "۶-۷ آیتم | روخوانی دقیق با مکث و لحن طبیعی",
                    },
                    {
                        name: "Repeat Sentence",
                        weight: "critical",
                        weightLabelFa: "بحرانی",
                        weightPercentage: "15%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۱۰-۱۲ آیتم",
                        description: "۱۰-۱۲ آیتم | تکرار عین جمله شنیده شده",
                    },
                    {
                        name: "Describe Image",
                        weight: "medium",
                        weightLabelFa: "متوسط",
                        weightPercentage: "5%",
                        skills: ["Speaking"],
                        itemCountOrTime: "۳-۴ آیتم",
                        description: "۳-۴ آیتم | تحلیل نمودار و شکل در ۴۰ ثانیه",
                    },
                    {
                        name: "Respond to a Situation",
                        weight: "medium-high",
                        weightLabelFa: "متوسط به بالا",
                        weightPercentage: "6%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۲-۴ آیتم",
                        description: "۲-۴ آیتم | پاسخ متناسب به یک چالش روزمره",
                    },
                    {
                        name: "Answer Short Question",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Speaking", "Listening"],
                        itemCountOrTime: "۵-۶ آیتم",
                        description: "۵-۶ آیتم | پاسخهای سریع یککلمهای",
                    },
                    {
                        name: "Summarize Written Text",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "8%",
                        skills: ["Writing", "Reading"],
                        itemCountOrTime: "۱-۲ متن (۱۰ دقیقه)",
                        description: "۱-۲ متن | خلاصه در یک جمله تکبندی (۱۰ دقیقه)",
                    },
                    {
                        name: "Write Email",
                        weight: "very-high",
                        weightLabelFa: "بسیار بالا",
                        weightPercentage: "10%",
                        skills: ["Writing"],
                        itemCountOrTime: "۱-۲ ایمیل (۹ دقیقه)",
                        description: "۱-۲ ایمیل | نوشتن ایمیل اداری یا دوستانه (۹ دقیقه)",
                    },
                ],
            },
            {
                name: "Part 2: Reading (~30 Mins | Shared Timer Across Section)",
                duration: "~30 دقیقه",
                taskCount: "5 نوع تسک",
                description: "بخش درک مطلب با یک تایمر اشتراکی ۳۰ دقیقه‌ای برای تمام سوالات بدون وقفه.",
                tasks: "۵ نوع تسک",
                desc: "تایمر اشتراکی برای کل بخش ریدینگ (مدیریت زمان به عهده داوطلب است)",
                keyTips: [
                    "تسک Reading & Writing FIB بالاترین وزن را دارد؛ حداقل ۲ دقیقه برای هر سوال آن زمان بگذارید.",
                    "هشدار نمره منفی در Multiple Choice (Multiple Answers): هرگز گزینه‌های نامطمئن را انتخاب نکنید.",
                ],
                detailedTasks: [
                    {
                        name: "Reading & Writing FIB",
                        weight: "critical",
                        weightLabelFa: "بحرانی",
                        weightPercentage: "14%",
                        skills: ["Reading", "Writing"],
                        itemCountOrTime: "۵-۶ آیتم",
                        description: "۵-۶ آیتم | کلوکیشن و گرامر در منوی کشویی",
                    },
                    {
                        name: "Multiple Choice, Multiple Answers",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Reading"],
                        itemCountOrTime: "۱-۲ سوال",
                        hasNegativeMarking: true,
                        penalty: "دارای نمره منفی",
                        description: "۱-۲ سوال | دارای نمره منفی",
                    },
                    {
                        name: "Re-order Paragraphs",
                        weight: "medium",
                        weightLabelFa: "متوسط",
                        weightPercentage: "4%",
                        skills: ["Reading"],
                        itemCountOrTime: "۲-۳ آیتم",
                        description: "۲-۳ آیتم | مرتبسازی منطقی متن",
                    },
                    {
                        name: "Reading FIB",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Reading"],
                        itemCountOrTime: "۴-۵ آیتم",
                        description: "۴-۵ آیتم | کشیدن و رها کردن کلمات در جای خالی",
                    },
                    {
                        name: "Multiple Choice, Single Answer",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Reading"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب یک گزینه صحیح",
                    },
                ],
            },
            {
                name: "Part 3: Listening (22–37 Mins | Mixed Timer)",
                duration: "۲۲ تا ۳۷ دقیقه",
                taskCount: "7 نوع تسک",
                description: "بخش شنیداری با تایمر مستقل ۸ دقیقه‌ای برای خلاصه صوتی (SST) و تایمر اشتراکی برای سایر تسک‌ها تا دیکته پایانی.",
                tasks: "۷ نوع تسک",
                desc: "تایمر ترکیبی: تایمر اختصاصی ۸ دقیقه برای SST و تایمر اشتراکی برای ۶ تسک بعدی",
                keyTips: [
                    "حتماً ۵ تا ۷ دقیقه زمان در تایمر اشتراکی برای تسک Write from Dictation در انتهای آزمون ذخیره کنید.",
                    "هشدار نمره منفی در Highlight Incorrect Words و Multiple Choice (Multiple Answers) (-۱ برای هر انتخاب غلط).",
                ],
                detailedTasks: [
                    {
                        name: "Summarize Spoken Text",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۱-۲ صوت (۸ دقیقه)",
                        description: "۱-۲ صوت | خلاصه‌نویسی صوتی در ۲۰-۳۰ کلمه (تایمر اختصاصی ۸ دقیقه در PTE Core)",
                    },
                    {
                        name: "Multiple Choice, Multiple Answers",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "2%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        hasNegativeMarking: true,
                        penalty: "دارای نمره منفی",
                        description: "۱-۲ سوال | انتخاب بیش از یک گزینه (دارای نمره منفی)",
                    },
                    {
                        name: "Fill in the Blanks",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "6%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۲-۳ متن صوتی",
                        description: "۲-۳ متن صوتی | تایپ فوری کلمات جاافتاده حین پخش",
                    },
                    {
                        name: "Multiple Choice, Single Answer",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب یک گزینه صحیح پس از شنیدن فایل صوتی",
                    },
                    {
                        name: "Select Missing Word",
                        weight: "low",
                        weightLabelFa: "کم",
                        weightPercentage: "1%",
                        skills: ["Listening"],
                        itemCountOrTime: "۱-۲ سوال",
                        description: "۱-۲ سوال | انتخاب کلمه یا عبارت جایگزین صدای بوق پایانی",
                    },
                    {
                        name: "Highlight Incorrect Words",
                        weight: "high",
                        weightLabelFa: "بالا",
                        weightPercentage: "7%",
                        skills: ["Listening", "Reading"],
                        itemCountOrTime: "۲-۳ متن",
                        hasNegativeMarking: true,
                        penalty: "دارای نمره منفی",
                        description: "۲-۳ متن | یافتن کلمات مغایر با فایل صوتی (دارای نمره منفی)",
                    },
                    {
                        name: "Write from Dictation",
                        weight: "critical",
                        weightLabelFa: "بحرانی (King Maker)",
                        weightPercentage: "18%",
                        skills: ["Listening", "Writing"],
                        itemCountOrTime: "۳-۴ جمله صوتی",
                        description: "۳-۴ جمله صوتی | تایپ املای کلمات با حداکثر دقت در دقایق پایانی",
                    },
                ],
            },
        ],
        importantRules: [
            "قانون ۳ ثانیه میکروفون: اگر تا ۳ ثانیه پس از صدای بوق سکوت کنید، میکروفون قفل می‌شود.",
            "Write from Dictation (۱۸٪ نمره آزمون) حیاتی‌ترین تسک کل PTE Core است و نمره هر دو مهارت Listening و Writing را تضمین می‌کند.",
            "هشدار نمره منفی: در Multiple Choice (Multiple Answers) و Highlight Incorrect Words به ازای هر انتخاب غلط، نمره منفی کسر می‌گردد.",
            "پخش یک‌باره صوت: تمامی فایل‌های صوتی آزمون فقط یک بار پخش می‌شوند و امکان بازپخش وجود ندارد.",
            "تسک Summarize Written Text باید دقیقاً در یک جمله تک‌بندی با یک نقطه پایانی نوشته شود.",
        ],
        criticalRules: [
            "قانون ۳ ثانیه میکروفون: اگر تا ۳ ثانیه پس از صدای بوق سکوت کنید، میکروفون قفل می‌شود.",
            "Write from Dictation (۱۸٪ نمره آزمون) حیاتی‌ترین تسک کل PTE Core است و نمره هر دو مهارت Listening و Writing را تضمین می‌کند.",
            "هشدار نمره منفی: در Multiple Choice (Multiple Answers) و Highlight Incorrect Words به ازای هر انتخاب غلط، نمره منفی کسر می‌گردد.",
            "پخش یک‌باره صوت: تمامی فایل‌های صوتی آزمون فقط یک بار پخش می‌شوند و امکان بازپخش وجود ندارد.",
            "تسک Summarize Written Text باید دقیقاً در یک جمله تک‌بندی با یک نقطه پایانی نوشته شود.",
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
                    "Une seule écoute autorisée : aucune possibilité de réécoute sonore.",
                    "Aucun point négatif : répondez à toutes les questions sans exception !",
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
                    "Gérez votre temps : ~1 min par question pour les 20 premières, ~2 min pour les questions complexes de fin.",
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
                    "Respectez scrupuleusement la fourchette de mots. Tout texte inférieur au minimum entraîne une sanction sévère.",
                    "Utilisez des connecteurs logiques variés et soignez la conjugaison des temps du passé.",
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
                    "En tâche 2, vous devez être actif et poser au moins 8 à 10 questions précises et variées.",
                    "En tâche 3, structurez votre argumentation avec introduction, arguments illustrés et conclusion.",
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
                    "PAS DE POINTS NÉGATIFS : Bonne réponse = +1 pt, Mauvaise réponse ou abstention = 0 pt. Répondez à toutes les 40 questions !",
                    "Chaque enregistrement n'est diffusé qu'une seule fois en mode examen officiel.",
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
                    "Aucun point négatif (+1 pt si juste, 0 pt si faux ou vide) : ne laissez jamais une question sans réponse !",
                    "Gérez vos 60 minutes : ~1 minute sur les questions courtes et ~2 minutes sur les longs articles de presse.",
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
                    "En Section A, utilisez les temps du passé (passé composé, imparfait, plus-que-parfait), la voix passive et le discours rapporté.",
                    "En Section B, structurez votre lettre : formule d'appel, reformulation de la thèse, 3 arguments illustrés d'exemples, conclusion et formule de politesse.",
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
                    "Respectez impérativement le registre : Vouvoiement (« Vous ») en Section A et Tutoiement (« Tu ») en Section B !",
                    "En Section B, rebondissez sur chaque objection de l'examinateur avec des contre-arguments variés et chaleureux.",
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
            { name: "شنیداری (Listening)", duration: "۴۷ دقیقه", tasks: "۶ بخش", desc: "مکالمات روزمره کانادایی؛ بخش ۵ شامل ویدیو است." },
            { name: "درک مطلب (Reading)", duration: "۵۵ دقیقه", tasks: "۴ بخش", desc: "متون اداری و جامعه؛ بخش ۳ دارای گزینه Not Given است." },
            { name: "نگارش (Writing)", duration: "۵۳ دقیقه", tasks: "۲ تسک", desc: "تسک ۱: ایمیل (۲۷ دقیقه)؛ تسک ۲: پاسخ به نظرسنجی (۲۶ دقیقه)." },
            { name: "گفتاری (Speaking)", duration: "۲۰ دقیقه", tasks: "۸ تسک", desc: "تایمر دومرحله‌ای: زمان آمادگی و سپس ضبط پاسخ." },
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
