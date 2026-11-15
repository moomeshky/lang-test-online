import type { ExamType } from "@/components/PlatformContext";

export type ComprehensionSkill = "reading" | "listening" | "grammar";

export interface QuizQuestionItem {
  id: string;
  questionType: "mcq" | "gap_fill";
  prompt: string;
  faPromptHint?: string;
  options: [string, string, string, string]; // A, B, C, D
  correctIdx: number;
  explanationEnOrFr: string;
  explanationFa: string;
  grammarRuleTag?: string;
}

export interface ComprehensionSubjectSet {
  id: string;
  skill: ComprehensionSkill;
  taskId: string;
  exam: ExamType;
  taskBadge: string;
  taskTitle: string;
  faTaskTitle: string;
  subjectTitle: string;
  faSubjectTitle: string;
  recommendedMinutes: number;
  levelBadge: string;
  // For Reading: passage paragraphs & optional visual schedule/table
  passageTitle?: string;
  passageParagraphs?: string[];
  diagramTable?: {
    title: string;
    headers: string[];
    rows: string[][];
  };
  // For Listening: audio script & speaker turns
  audioScript?: string;
  audioDurationSeconds?: number;
  audioSpeakers?: string;
  // Multi-question array (4 to 5 questions per set)
  questions: QuizQuestionItem[];
}

export const COMPREHENSION_SETS_BANK: ComprehensionSubjectSet[] = [
  // =========================================================================
  // 1. READING (CE) — CELPIP, PTE Core, TCF, TEF
  // =========================================================================
  {
    id: "celpip-read-t1-s1",
    skill: "reading",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP Reading • Part 1",
    taskTitle: "Part 1: Reading Correspondence",
    faTaskTitle: "بخش ۱: درک مطلب نامه‌ها و ایمیل‌های روزمره و تکمیل پاسخ",
    subjectTitle: "Community Garden Plot Application & Rules",
    faSubjectTitle: "درخواست باغچه محلی و قوانین انجمن فضای سبز",
    recommendedMinutes: 11,
    levelBadge: "CLB 9+",
    passageTitle: "Email from Oakridge Community Garden Committee",
    passageParagraphs: [
      "Dear Ms. Vance,",
      "Thank you for submitting your application for a raised garden bed at the Oakridge Community Allotment for the upcoming spring-to-autumn season. Because demand surged by nearly 40% this year, plots were allocated through a priority lottery favoring returning volunteers and residents living within a two-kilometer radius.",
      "We are pleased to inform you that you have been assigned Plot #14B in the sunlit south quadrant. Please note that the annual $65 maintenance fee covers organic compost delivery and shared tool shed access, but individual plot holders must install their own drip-irrigation timers if they plan to travel for more than five consecutive days.",
      "To finalize your registration, please attend the mandatory orientation session on Saturday, April 12 at 9:30 AM, or designate a household member to attend on your behalf. Failure to check in by 10:00 AM will result in your plot being reassigned to the next applicant on our waitlist.",
      "Warm regards,\nMarcus Bellamy, Coordinator",
    ],
    questions: [
      {
        id: "cr1-q1",
        questionType: "mcq",
        prompt:
          "Why was Ms. Vance successful in securing a garden plot this season?",
        options: [
          "She paid double the standard annual maintenance fee in advance.",
          "She qualified through a priority lottery for local residents and volunteers.",
          "She agreed to manage the shared tool shed for the committee.",
          "Demand for garden beds dropped significantly compared to last year.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Paragraph 1 states that plots were allocated through a priority lottery favoring returning volunteers and nearby residents.",
        explanationFa:
          "در پاراگراف اول ذکر شده که به دلیل افزایش ۴۰ درصدی تقاضا، قطعات زمین از طریق قرعه‌کشی اولویت‌دار به داوطلبان قبلی و ساکنان شعاع دو کیلومتری اختصاص یافته است.",
      },
      {
        id: "cr1-q2",
        questionType: "mcq",
        prompt:
          "What is NOT included in the $65 annual maintenance fee?",
        options: [
          "Access to shared gardening equipment in the tool shed.",
          "Deliveries of organic compost to the allotment.",
          "Automated drip-irrigation timers for personal plots.",
          "A reserved raised bed in the south quadrant.",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Paragraph 2 explicitly notes that individual plot holders must install their own drip-irrigation timers.",
        explanationFa:
          "پاراگراف دوم به صراحت می‌گوید هزینه ۶۵ دلاری شامل کود ارگانیک و انبار ابزار مشترک است، اما تایمر آبیاری قطره‌ای بر عهده خود متقاضی است.",
      },
      {
        id: "cr1-q3",
        questionType: "mcq",
        prompt:
          "What happens if neither Ms. Vance nor a representative arrives by 10:00 AM on April 12?",
        options: [
          "She will be charged a $25 late registration penalty.",
          "Her plot will be transferred to someone on the waiting list.",
          "She will be moved to a shaded plot in the north quadrant.",
          "Her orientation will be rescheduled to the following weekend.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Paragraph 3 warns that failure to check in by 10:00 AM results in the plot being reassigned to the next waitlisted applicant.",
        explanationFa:
          "طبق پاراگراف سوم، عدم حضور تا ساعت ۱۰ صبح منجر به واگذاری زمین به نفر بعدی در لیست انتظار خواهد شد.",
      },
      {
        id: "cr1-q4",
        questionType: "gap_fill",
        prompt:
          "Reply Email Gap-Fill: 'Hi Marcus, I am thrilled to receive Plot #14B! Since I have a dental appointment on April 12, my husband will ________ the orientation session in my place.'",
        options: ["postpone", "attend", "cancel", "supervise"],
        correctIdx: 1,
        explanationEnOrFr:
          "The original letter allows applicants to 'designate a household member to attend on your behalf'.",
        explanationFa:
          "در متن ایمیل اجازه داده شده یکی از اعضای خانواده به نیابت از متقاضی در جلسه توجیهی شرکت کند (attend).",
      },
    ],
  },
  {
    id: "celpip-read-t2-s1",
    skill: "reading",
    taskId: "2",
    exam: "CELPIP",
    taskBadge: "CELPIP Reading • Part 2",
    taskTitle: "Part 2: Reading to Apply a Diagram",
    faTaskTitle: "بخش ۲: تحلیل جدول، گراف و برنامه زمانی و تطبیق با ایمیل",
    subjectTitle: "Metro Tech Summit Workshop Schedule & Pass Tiers",
    faSubjectTitle: "برنامه کارگاه‌های کنفرانس فناوری و انتخاب بلیت مناسب",
    recommendedMinutes: 9,
    levelBadge: "CLB 9+",
    passageTitle: "Workshop Selection Guide",
    passageParagraphs: [
      "Read the conference schedule table below and answer the questions for an attendee who has a $250 company reimbursement limit and must leave by 3:30 PM to catch a flight.",
    ],
    diagramTable: {
      title: "Metro Tech Summit — Friday Workshop Tracks",
      headers: ["Track Name", "Time Slot", "Pass Price", "Prerequisites & Perks"],
      rows: [
        [
          "A. Cloud Security Lab",
          "9:00 AM – 12:30 PM",
          "$220",
          "Includes lunch voucher; requires Linux experience",
        ],
        [
          "B. AI Product Design",
          "10:00 AM – 2:30 PM",
          "$240",
          "Beginner friendly; includes digital certificate",
        ],
        [
          "C. FinTech Blockchain",
          "1:00 PM – 5:00 PM",
          "$195",
          "Intermediate level; networking reception at 5 PM",
        ],
        [
          "D. Executive VIP All-Access",
          "9:00 AM – 6:00 PM",
          "$390",
          "Access to all rooms + VIP lounge",
        ],
      ],
    },
    questions: [
      {
        id: "cr2-q1",
        questionType: "mcq",
        prompt:
          "Which workshop track is best suited for a UX designer with no coding or Linux background who needs to leave for the airport at 3:30 PM and stay under $250?",
        options: [
          "Track A: Cloud Security Lab",
          "Track B: AI Product Design",
          "Track C: FinTech Blockchain",
          "Track D: Executive VIP All-Access",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Track B costs $240 (under $250), finishes at 2:30 PM (before 3:30 PM), and is beginner friendly with no Linux prerequisite.",
        explanationFa:
          "کارگاه B با قیمت ۲۴۰ دلار زیر سقف ۲۵۰ دلار است، ساعت ۲:۳۰ بعدازظهر تمام می‌شود (قبل از ۳:۳۰) و نیاز به پیش‌زمینه لینوکس ندارد.",
      },
      {
        id: "cr2-q2",
        questionType: "mcq",
        prompt:
          "Why is Track C unsuitable for this attendee despite being the most affordable option?",
        options: [
          "It costs more than the $250 company budget.",
          "It requires advanced Linux certification.",
          "It runs until 5:00 PM, conflicting with the 3:30 PM departure.",
          "It is only open to Executive VIP pass holders.",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Track C runs from 1:00 PM to 5:00 PM, which is too late for someone leaving at 3:30 PM.",
        explanationFa:
          "اگرچه کارگاه C ارزان‌ترین گزینه (۱۹۵ دلار) است، اما تا ساعت ۵ عصر ادامه دارد و با پرواز ساعت ۳:۳۰ تداخل دارد.",
      },
      {
        id: "cr2-q3",
        questionType: "gap_fill",
        prompt:
          "Complete the email note: 'Although Track A finishes early at 12:30 PM and includes a ________, I cannot register for it because I lack Linux experience.'",
        options: [
          "digital certificate",
          "lunch voucher",
          "VIP lounge pass",
          "networking reception",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "In the table, Track A's perks column states 'Includes lunch voucher; requires Linux experience'.",
        explanationFa:
          "طبق ستون چهارم جدول برای ردیف A، این کارگاه شامل ژتون ناهار (lunch voucher) است.",
      },
    ],
  },
  {
    id: "celpip-read-t3-s1",
    skill: "reading",
    taskId: "3",
    exam: "CELPIP",
    taskBadge: "CELPIP Reading • Part 3",
    taskTitle: "Part 3: Reading for Information",
    faTaskTitle: "بخش ۳: یافتن اطلاعات در متن ۴ پاراگرافی (A, B, C, D, Not Given)",
    subjectTitle: "Urban Rooftop Beekeeping & Pollinator Corridors",
    faSubjectTitle: "زنبورداری بر فراز بام‌های شهری و دالان‌های گرده‌افشانی در کانادا",
    recommendedMinutes: 10,
    levelBadge: "CLB 9–11",
    passageTitle: "How Canadian Cities Are Welcoming Honeybees Back",
    passageParagraphs: [
      "Paragraph A: Over the past decade, municipal bylaws in cities such as Toronto, Vancouver, and Montreal have been revised to permit regulated rooftop beekeeping on commercial buildings and hotels. Proponents argue that urban environments often provide a surprisingly diverse diet for honeybees, thanks to ornamental botanical gardens, tree-lined boulevards, and strict municipal bans on cosmetic lawn pesticides.",
      "Paragraph B: Despite the popularity of corporate rooftop hives, ecologists caution that introducing thousands of domesticated European honeybees into dense neighborhoods can inadvertently threaten native wild pollinators, such as bumblebees and mason bees. When floral resources become scarce during late-summer droughts, high-density honeybee colonies outcompete solitary native species for nectar and pollen.",
      "Paragraph C: To balance commercial apiculture with biodiversity conservation, several urban planning departments now require rooftop apiary operators to register hive coordinates and maintain a minimum distance of 500 meters between installations. Additionally, building owners who host hives are encouraged to plant native drought-resistant wildflowers on adjacent terraces.",
      "Paragraph D: Meanwhile, culinary schools and luxury hotels have embraced hyper-local rooftop honey as a signature sustainability initiative. Guests frequently tour glass-walled observation hives before sampling seasonal honey pairings at restaurant tasting menus, generating revenue that funds community pollinator workshops.",
    ],
    questions: [
      {
        id: "cr3-q1",
        questionType: "mcq",
        prompt:
          "In which paragraph is it mentioned that domesticated honeybees can create food shortages for wild native bee species during dry periods?",
        options: [
          "Paragraph A",
          "Paragraph B",
          "Paragraph C",
          "Paragraph D (or Not Given)",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Paragraph B states that during late-summer droughts, high-density honeybee colonies outcompete solitary native species for nectar and pollen.",
        explanationFa:
          "پاراگراف B توضیح می‌دهد که در خشکسالی‌های اواخر تابستان، کلونی‌های پرتراکم زنبور عسل اهلی در رقابت بر سر شهد و گرده، گونه‌های بومی و وحشی را کنار می‌زنند.",
      },
      {
        id: "cr3-q2",
        questionType: "mcq",
        prompt:
          "Which paragraph explains why city flora can actually be healthier and safer for bees than some rural agricultural areas?",
        options: [
          "Paragraph A",
          "Paragraph B",
          "Paragraph C",
          "Paragraph D",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "Paragraph A notes that cities offer diverse botanical gardens and strict municipal bans on cosmetic lawn pesticides.",
        explanationFa:
          "پاراگراف A اشاره می‌کند که تنوع گیاهان شهری و ممنوعیت استفاده از سموم و آفت‌کش‌های چمن در شهرها، محیط سالم‌تری برای زنبورها فراهم کرده است.",
      },
      {
        id: "cr3-q3",
        questionType: "mcq",
        prompt:
          "Which paragraph describes spatial regulations designed to prevent overcrowding of rooftop hives?",
        options: [
          "Paragraph A",
          "Paragraph B",
          "Paragraph C",
          "Paragraph D",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Paragraph C mentions that operators must register hive coordinates and keep a minimum 500-meter distance between installations.",
        explanationFa:
          "پاراگراف C به الزام ثبت مختصات کندوها و رعایت فاصله حداقل ۵۰۰ متری بین سایت‌های زنبورداری اشاره می‌کند.",
      },
      {
        id: "cr3-q4",
        questionType: "mcq",
        prompt:
          "How do hospitality businesses utilize their rooftop hives to support public education?",
        options: [
          "By selling imported beekeeping suits to international tourists (Not Given).",
          "By hosting observation hive tours and using restaurant proceeds to fund pollinator workshops (Paragraph D).",
          "By paying municipal fines when hives are closer than 500 meters (Paragraph C).",
          "By replacing all European honeybees with mason bees (Paragraph B).",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Paragraph D states that hotels offer observation tours and honey tastings that generate revenue to fund community pollinator workshops.",
        explanationFa:
          "طبق پاراگراف D، هتل‌ها تورهای بازدید از کندوهای شیشه‌ای برگزار می‌کنند و درآمد حاصل را صرف کارگاه‌های آموزشی گرده‌افشانی می‌کنند.",
      },
    ],
  },
  {
    id: "celpip-read-t4-s1",
    skill: "reading",
    taskId: "4",
    exam: "CELPIP",
    taskBadge: "CELPIP Reading • Part 4",
    taskTitle: "Part 4: Reading for Viewpoints",
    faTaskTitle: "بخش ۴: تحلیل دیدگاه‌های متضاد و سوالات استنباطی سطح بالا",
    subjectTitle: "Congestion Pricing Zones in Canadian Metropolitan Cores",
    faSubjectTitle: "طرح اخذ عوارض ترافیکی در هسته مرکزی کلان‌شهرهای کانادا",
    recommendedMinutes: 13,
    levelBadge: "CLB 10–12",
    passageTitle: "Editorial Debate: Should Downtown Drivers Pay a Daily Peak-Hour Toll?",
    passageParagraphs: [
      "As gridlock worsens across major Canadian metropolitan areas, urban transport economist Dr. Elena Rostova advocates introducing a $12 peak-hour congestion charge for private vehicles entering downtown financial districts between 7:00 AM and 6:00 PM. Citing successful implementations in Stockholm and London, Dr. Rostova contends that road space is a scarce public utility. By pricing peak-hour access and funneling 100% of net revenues into high-frequency bus rapid transit (BRT), cities can cut commute times by 20% while curbing tailpipe emissions.",
      "Conversely, Small Business Coalition director Trevor Haldane warns that importing European toll models into sprawling North American cities is deeply inequitable. Unlike inner-ring residents who enjoy direct subway access, suburban shift workers, delivery contractors, and working parents often have no viable transit alternative. Haldane argues that a flat $12 daily fee functions as a regressive tax on outer-suburb commuters and will deter weekend and afternoon shoppers from patronizing independent downtown retailers still recovering from remote-work shifts.",
      "Dr. Rostova acknowledges equity concerns but maintains that targeted exemptions for commercial delivery vans, low-income households, and mobility-impaired drivers can neutralize unfair burdens without diluting the environmental benefits of congestion pricing.",
    ],
    questions: [
      {
        id: "cr4-q1",
        questionType: "mcq",
        prompt:
          "What is the core rationale behind Dr. Rostova's support for a $12 downtown congestion charge?",
        options: [
          "To eliminate all commercial delivery vans from city streets permanently.",
          "To treat road capacity as a managed resource and fund faster public transit with the toll revenue.",
          "To encourage downtown retailers to relocate to suburban shopping malls.",
          "To replace existing subway lines with private toll highways.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Dr. Rostova views road space as a scarce utility and proposes funneling 100% of toll revenues into high-frequency bus rapid transit.",
        explanationFa:
          "دکتر روستووا فضای خیابان را یک منبع عمومی کمیاب می‌داند و معتقد است کل درآمد عوارض باید صرف توسعه خطوط اتوبوس تندرو (BRT) شود.",
      },
      {
        id: "cr4-q2",
        questionType: "mcq",
        prompt:
          "Why does Trevor Haldane characterize the proposed $12 fee as 'regressive'?",
        options: [
          "Because luxury vehicles would pay a higher percentage than compact cars.",
          "Because suburban workers who lack reliable public transit options would bear a disproportionate financial burden.",
          "Because the fee would only apply on public holidays.",
          "Because Stockholm and London abolished their congestion zones.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Haldane argues that suburban shift workers and parents often lack viable transit alternatives, making a flat fee an unfair burden.",
        explanationFa:
          "هالدین استدلال می‌کند که کارگران شیفتی و ساکنان حومه شهر گزینه حمل‌ونقل عمومی مناسبی ندارند و عوارض مقطوع ۱۲ دلاری فشار مالی ناعادلانه‌ای بر آن‌ها تحمیل می‌کند.",
      },
      {
        id: "cr4-q3",
        questionType: "mcq",
        prompt:
          "How does Dr. Rostova respond to criticisms regarding fairness for vulnerable groups?",
        options: [
          "She suggests delaying the toll until 2040.",
          "She proposes specific exemptions for low-income drivers, delivery vans, and people with disabilities.",
          "She recommends making public transit twice as expensive.",
          "She agrees that congestion pricing cannot work in North America.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "In Paragraph 3, Dr. Rostova proposes targeted exemptions for commercial vans, low-income households, and mobility-impaired drivers.",
        explanationFa:
          "در پاراگراف سوم، دکتر روستووا معافیت‌های هدفمند برای وانت‌های توزیع کالا، خانوارهای کم‌درآمد و افراد دارای معلولیت حرکتی را راه‌حل رفع بی‌عدالتی می‌داند.",
      },
      {
        id: "cr4-q4",
        questionType: "gap_fill",
        prompt:
          "Reader Comment Gap-Fill: 'While both experts raise valid points, implementing congestion tolls before expanding suburban train lines puts the cart before the horse; commuters need reliable transit ________ before they are penalized for driving.'",
        options: ["penalties", "alternatives", "exemptions", "revenues"],
        correctIdx: 1,
        explanationEnOrFr:
          "The comment echoes the need for viable transit 'alternatives' before penalizing suburban drivers.",
        explanationFa:
          "واژه «alternatives» (گزینه‌های جایگزین حمل‌ونقل) کاملاً با منطق جمله درباره نیاز مسافران حومه شهر پیش از جریمه شدن همخوانی دارد.",
      },
    ],
  },
  {
    id: "pte-read-t2-s1",
    skill: "reading",
    taskId: "2",
    exam: "PTE Core",
    taskBadge: "PTE Core • Reorder & Multiple Choice",
    taskTitle: "Reorder Paragraphs & Multiple Choice Analysis",
    faTaskTitle: "مرتب‌سازی پاراگراف‌ها و درک انسجام متون کاری در PTE Core",
    subjectTitle: "Remote Work Cybersecurity & Zero-Trust Architecture",
    faSubjectTitle: "امنیت سایبری در دورکاری و معماری شبکه Zero-Trust",
    recommendedMinutes: 9,
    levelBadge: "CLB 9+",
    passageTitle: "Why Traditional Corporate Firewalls Are No Longer Enough",
    passageParagraphs: [
      "[Sentence 1] Historically, enterprise IT departments relied on a 'castle-and-moat' security model, assuming that any device connected inside the physical office network could be trusted implicitly.",
      "[Sentence 2] However, the rapid normalization of hybrid work and cloud-based software has dissolved traditional network perimeters, exposing organizations to sophisticated phishing attacks.",
      "[Sentence 3] To counter these vulnerabilities, cybersecurity architects now champion 'Zero-Trust' frameworks, which require continuous multi-factor verification regardless of a user's location.",
      "[Sentence 4] As a result, even if an external attacker compromises a single employee's credentials, lateral movement across sensitive corporate databases is immediately blocked.",
    ],
    questions: [
      {
        id: "pr2-q1",
        questionType: "mcq",
        prompt:
          "Why does Sentence 2 logically follow Sentence 1 in this paragraph structure?",
        options: [
          "It introduces a contrasting shift ('However') showing how hybrid work broke the old 'castle-and-moat' model.",
          "It provides a historical example from the 1980s.",
          "It concludes the entire passage with a final result.",
          "It defines multi-factor authentication in detail.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "Sentence 1 establishes the historical baseline ('Historically...'), and Sentence 2 introduces the modern disruption ('However, the rapid normalization of hybrid work...').",
        explanationFa:
          "جمله اول وضعیت سنتی گذشته را شرح می‌دهد و جمله دوم با قید تضاد «However» توضیح می‌دهد که چرا دورکاری مدل قدیمی را ناکارآمد کرده است.",
      },
      {
        id: "pr2-q2",
        questionType: "mcq",
        prompt:
          "What is the primary operational benefit of a 'Zero-Trust' framework according to the passage?",
        options: [
          "It allows employees inside the office to bypass password checks.",
          "It prevents attackers from moving laterally across databases even if one password is stolen.",
          "It eliminates the need for cloud-based software.",
          "It replaces IT departments with automated hardware.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Sentence 4 explains that continuous verification blocks lateral movement across sensitive databases even if credentials are compromised.",
        explanationFa:
          "طبق جمله چهارم، حتی اگر رمز یک کارمند لو برود، معماری Zero-Trust جلوی نفوذ و حرکت جانبی هکر در پایگاه‌های داده حساس را می‌گیرد.",
      },
    ],
  },
  {
    id: "tcf-read-t3-s1",
    skill: "reading",
    taskId: "3",
    exam: "TCF",
    taskBadge: "TCF Canada • CE Partie 3 (C1/C2)",
    taskTitle: "Essais Critiques & Textes Académiques (Questions 30–39)",
    faTaskTitle: "درک مطلب متون تحلیلی، انتقادی و آکادمیک سطح پیشرفته (NCLC 9-10)",
    subjectTitle: "L'obsolescence programmée et le droit à la réparabilité",
    faSubjectTitle: "فرسودگی برنامه‌ریزی‌شده کالاها و قانون حق تعمیرپذیری",
    recommendedMinutes: 20,
    levelBadge: "NCLC 9–10",
    passageTitle: "Vers une économie de la durabilité matérielle",
    passageParagraphs: [
      "Face à la prolifération des déchets électroniques, le législateur canadien s'attaque désormais aux pratiques d'obsolescence programmée qui raccourcissent artificiellement la durée de vie des appareils domestiques. L'instauration d'un « indice de réparabilité » obligatoire vise à éclairer le choix du consommateur au moment de l'achat.",
      "Néanmoins, les associations de défense des consommateurs soulignent que la simple transparence informative demeure insuffisante tant que les fabricants restreignent l'accès aux pièces détachées et aux manuels de diagnostic pour les réparateurs indépendants.",
    ],
    questions: [
      {
        id: "tr3-q1",
        questionType: "mcq",
        prompt:
          "Quelle est la limite principale de l'indice de réparabilité selon les associations de consommateurs ?",
        options: [
          "Les consommateurs refusent de lire les étiquettes en magasin.",
          "L'information seule ne suffit pas si les pièces de rechange restent inaccessibles aux réparateurs indépendants.",
          "Les appareils électroniques tombent rarement en panne.",
          "L'indice augmente le prix des téléphones de 50 %.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le second paragraphe précise que la transparence informative est insuffisante tant que l'accès aux pièces détachées est restreint.",
        explanationFa:
          "پاراگراف دوم تاکید می‌کند که صرفِ اطلاع‌رسانی کافی نیست، مادامی که تولیدکنندگان دسترسی تعمیرکاران مستقل به قطعات یدکی را محدود می‌کنند.",
      },
      {
        id: "tr3-q2",
        questionType: "gap_fill",
        prompt:
          "Précision lexicale : Dans le texte, « raccourcir artificiellement la durée de vie » signifie :",
        options: [
          "Prolonger indéfiniment la garantie",
          "Réduire délibérément la longévité d'un produit",
          "Améliorer la performance énergétique",
          "Rembourser intégralement l'acheteur",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "'Raccourcir artificiellement la durée de vie' équivaut à réduire délibérément la longévité d'un appareil.",
        explanationFa:
          "عبارت «raccourcir artificiellement la durée de vie» به معنای کوتاه کردن عمدی و مصنوعی طول عمر مفید یک دستگاه است.",
      },
    ],
  },
  {
    id: "tef-read-t2-s1",
    skill: "reading",
    taskId: "2",
    exam: "TEF",
    taskBadge: "TEF Canada • Section C & D — Logique & Textes à trous",
    taskTitle: "Cohérence Textuelle & Connecteurs Argumentatifs",
    faTaskTitle: "تکمیل متون ناقص و تشخیص انسجام منطقی جملات در TEF",
    subjectTitle: "La numérisation des archives patrimoniales",
    faSubjectTitle: "دیجیتالی‌سازی آرشیوهای تاریخی و میراث فرهنگی",
    recommendedMinutes: 10,
    levelBadge: "NCLC 9",
    passageTitle: "Préserver la mémoire collective à l'ère numérique",
    passageParagraphs: [
      "La numérisation à grande échelle des manuscrits anciens permet non seulement de démocratiser l'accès au savoir pour les chercheurs du monde entier, [Blank 1] elle protège également les originaux fragiles contre les manipulations répétées.",
      "[Blank 2], les archivistes rappellent que les supports numériques ne sont pas éternels : l'évolution rapide des formats informatiques impose une migration constante des données pour éviter leur illisibilité future.",
    ],
    questions: [
      {
        id: "ter2-q1",
        questionType: "gap_fill",
        prompt:
          "Choisissez le connecteur qui complète [Blank 1] : « ...permet non seulement de démocratiser l'accès au savoir, ________ elle protège également les originaux fragiles. »",
        options: ["mais encore", "bien que", "de crainte que", "à moins que"],
        correctIdx: 0,
        explanationEnOrFr:
          "La structure corrélative classique est « non seulement ... mais encore / mais aussi ».",
        explanationFa:
          "ساختار هم‌پایه در زبان فرانسه «non seulement ... mais encore / mais aussi» (نه تنها... بلکه همچنین...) است.",
      },
      {
        id: "ter2-q2",
        questionType: "gap_fill",
        prompt:
          "Choisissez le connecteur logique pour [Blank 2] introduisant la réserve des archivistes :",
        options: ["En revanche / Toutefois", "Par conséquent", "En effet", "Ainsi"],
        correctIdx: 0,
        explanationEnOrFr:
          "Le second paragraphe introduit une nuance ou une limite par rapport aux avantages cités plus haut ('Toutefois / En revanche').",
        explanationFa:
          "پاراگراف دوم یک محدودیت و هشدار را در تقابل با مزایای پاراگراف اول مطرح می‌کند، بنابراین «En revanche / Toutefois» (با این حال / در مقابل) صحیح است.",
      },
    ],
  },
  {
    id: "pte-read-t1-s1",
    skill: "reading",
    taskId: "1",
    exam: "PTE Core",
    taskBadge: "PTE Core • Reading & Writing Fill in the Blanks",
    taskTitle: "Reading & Writing: Fill in the Blanks (Cloze)",
    faTaskTitle: "پر کردن جاهای خالی متن بر اساس تناسب معنایی و هم‌نشینی واژگان (Collocations)",
    subjectTitle: "Circular Economy & Sustainable Packaging in Retail",
    faSubjectTitle: "اقتصاد چرخشی و بسته‌بندی پایدار در صنعت خرده‌فروشی",
    recommendedMinutes: 8,
    levelBadge: "CLB 9+",
    passageTitle: "The Shift Toward Biodegradable Supply Chains",
    passageParagraphs: [
      "Over the past five years, major Canadian grocery chains have faced mounting pressure from environmentally conscious consumers to [Blank 1] single-use plastics. While biodegradable alternatives derived from seaweed and agricultural byproducts offer a promising solution, supply chain analysts warn that scaling production remains [Blank 2] prohibitive for small vendors.",
      "Consequently, industry regulators have introduced phased tax incentives designed to [Blank 3] the adoption of reusable containers across regional distribution centers.",
    ],
    questions: [
      {
        id: "pr1-q1",
        questionType: "gap_fill",
        prompt:
          "Select the best word for [Blank 1]: '...mounting pressure from environmentally conscious consumers to ________ single-use plastics.'",
        options: ["eliminate", "cultivate", "exaggerate", "fluctuate"],
        correctIdx: 0,
        explanationEnOrFr:
          "'Eliminate single-use plastics' is the exact collocation matching consumer pressure on sustainability.",
        explanationFa:
          "فعل «eliminate» (حذف کردن / کنار گذاشتن) هم‌نشین دقیق و طبیعی برای پلاستیک‌های یک‌بارمصرف است.",
      },
      {
        id: "pr1-q2",
        questionType: "gap_fill",
        prompt:
          "Select the best adverb for [Blank 2]: '...scaling production remains ________ prohibitive for small vendors.'",
        options: ["financially", "casually", "reluctantly", "randomly"],
        correctIdx: 0,
        explanationEnOrFr:
          "'Financially prohibitive' is a high-scoring C1 collocation meaning too expensive to afford.",
        explanationFa:
          "عبارت «financially prohibitive» یک هم‌نشینی سطح بالا به معنای «از نظر مالی بازدارنده و بسیار پرهزینه» است.",
      },
      {
        id: "pr1-q3",
        questionType: "gap_fill",
        prompt:
          "Select the best verb for [Blank 3]: '...phased tax incentives designed to ________ the adoption of reusable containers.'",
        options: ["accelerate", "deteriorate", "hesitate", "confiscate"],
        correctIdx: 0,
        explanationEnOrFr:
          "Tax incentives are introduced to 'accelerate' (speed up) the adoption of green practices.",
        explanationFa:
          "مشوق‌های مالیاتی با هدف «accelerate» (سرعت بخشیدن به) پذیرش ظروف چندبارمصرف ارائه می‌شوند.",
      },
    ],
  },
  {
    id: "tcf-read-t1-s1",
    skill: "reading",
    taskId: "1",
    exam: "TCF",
    taskBadge: "TCF Canada • CE Partie 1 (A1/A2)",
    taskTitle: "Messages Courts, Avis & Annonces (Questions 1–10)",
    faTaskTitle: "درک مطلب پیام‌های کوتاه، اطلاعیه‌های شهری و ایمیل‌های روزمره (NCLC 4-6)",
    subjectTitle: "Avis municipal : Fermeture temporaire de la bibliothèque",
    faSubjectTitle: "اطلاعیه شهرداری درباره تعطیلی موقت کتابخانه و خدمات جایگزین",
    recommendedMinutes: 15,
    levelBadge: "NCLC 5–6 (A2)",
    passageTitle: "Avis aux abonnés de la bibliothèque municipale Saint-Henri",
    passageParagraphs: [
      "En raison de travaux de rénovation du système de chauffage, la bibliothèque Saint-Henri sera fermée au public du lundi 12 au vendredi 23 novembre inclusivement. La réouverture aura lieu le samedi 24 novembre à 9 h.",
      "Durant cette période, la boîte de retour extérieure restera accessible 24 h / 24. Pour emprunter des ouvrages ou utiliser les ordinateurs, veuillez vous rendre à la bibliothèque du Plateau sur présentation de votre carte d'abonné.",
    ],
    questions: [
      {
        id: "tr1-q1",
        questionType: "mcq",
        prompt: "Pourquoi la bibliothèque Saint-Henri est-elle fermée ?",
        options: [
          "Pour installer de nouveaux ordinateurs.",
          "En raison de la réparation du chauffage.",
          "À cause d'un manque de personnel.",
          "Pour un déménagement définitif.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "L'avis précise : « En raison de travaux de rénovation du système de chauffage ».",
        explanationFa:
          "در خط اول اطلاعیه ذکر شده که تعطیلی به دلیل تعمیرات سیستم گرمایشی («rénovation du système de chauffage») است.",
      },
      {
        id: "tr1-q2",
        questionType: "mcq",
        prompt: "Que peuvent faire les abonnés pendant la fermeture de la bibliothèque Saint-Henri ?",
        options: [
          "Rendre leurs livres dans la boîte extérieure ou aller à la bibliothèque du Plateau.",
          "Demander une livraison gratuite de livres à domicile.",
          "Entrer dans la bibliothèque uniquement le matin.",
          "Obtenir un remboursement de leur carte d'abonné.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "La boîte de retour extérieure reste ouverte 24 h / 24 et les abonnés peuvent aller à la bibliothèque du Plateau.",
        explanationFa:
          "صندوق بازگشت کتاب در بیرون ساختمان ۲۴ ساعته باز است و اعضا می‌توانند برای امانت گرفتن کتاب به کتابخانه Plateau مراجعه کنند.",
      },
    ],
  },
  {
    id: "tcf-read-t2-s1",
    skill: "reading",
    taskId: "2",
    exam: "TCF",
    taskBadge: "TCF Canada • CE Partie 2 (B1/B2)",
    taskTitle: "Articles de Presse & Textes Argumentatifs (Questions 11–29)",
    faTaskTitle: "درک مطلب مقالات مطبوعاتی و متون تحلیلی سطح NCLC 7-8",
    subjectTitle: "La semaine de quatre jours dans la fonction publique",
    faSubjectTitle: "بررسی آزمایشی هفته کاری چهارروزه در ادارات دولتی",
    recommendedMinutes: 25,
    levelBadge: "NCLC 7–8 (B2)",
    passageTitle: "Vers un réaménagement durable du temps de travail ?",
    passageParagraphs: [
      "Depuis l'automne dernier, plusieurs municipalités québécoises expérimentent la semaine de travail comprimée en quatre jours sans réduction salariale. L'objectif affiché par les ressources humaines est double : endiguer la pénurie de main-d'œuvre qualifiée et réduire le taux d'absentéisme lié à l'épuisement professionnel.",
      "Les premiers bilans intermédiaires révèlent une hausse notable de la satisfaction des agents municipaux ainsi qu'une baisse de 18 % des congés de maladie. Toutefois, certains syndicats demeurent vigilants : ils redoutent que la condensation de trente-cinq heures sur quatre journées n'alourdisse excessivement la charge mentale quotidienne des employés ayant des obligations familiales.",
    ],
    questions: [
      {
        id: "tr2-q1",
        questionType: "mcq",
        prompt:
          "Quel est l'un des objectifs principaux visés par les municipalités qui testent la semaine de quatre jours ?",
        options: [
          "Diminuer la masse salariale globale de 18 %.",
          "Attirer et retenir des travailleurs qualifiés tout en réduisant l'épuisement.",
          "Remplacer les employés municipaux par des outils automatisés.",
          "Supprimer définitivement les congés annuels payés.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le premier paragraphe indique que la mesure vise à 'endiguer la pénurie de main-d'œuvre qualifiée et réduire le taux d'absentéisme'.",
        explanationFa:
          "پاراگراف اول بیان می‌کند که هدف، مهار کمبود نیروی کار متخصص و کاهش غیبت‌های ناشی از فرسودگی شغلی است.",
      },
      {
        id: "tr2-q2",
        questionType: "mcq",
        prompt:
          "Quelle réserve les syndicats formulent-ils à l'égard de ce dispositif ?",
        options: [
          "Ils craignent que des journées plus longues ne fatiguent davantage certains salariés.",
          "Ils estiment que les citoyens refusent que les mairies soient ouvertes quatre jours.",
          "Ils déplorent une augmentation de 18 % des arrêts maladie.",
          "Ils souhaitent que les salaires soient réduits proportionnellement.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "Les syndicats redoutent que la condensation des heures sur quatre jours n'alourdisse la charge mentale quotidienne.",
        explanationFa:
          "اتحادیه‌ها نگران‌اند که فشرده‌سازی ۳۵ ساعت کاری در ۴ روز، فشار ذهنی روزانه را برای کارمندانی که مسئولیت خانوادگی دارند بیش از حد سنگین کند.",
      },
      {
        id: "tr2-q3",
        questionType: "gap_fill",
        prompt:
          "Vocabulaire en contexte : Dans le texte, l'expression « endiguer la pénurie » signifie :",
        options: [
          "Aggraver volontairement le manque",
          "Freiner ou contenir le manque",
          "Ignorer totalement la crise",
          "Célébrer l'abondance",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le verbe 'endiguer' signifie contenir, freiner ou arrêter la progression d'un phénomène négatif.",
        explanationFa:
          "فعل سطح بالای «endiguer» در زبان فرانسه به معنای مهار کردن، سد کردن یا جلوگیری از گسترش یک کمبود (pénurie) است.",
      },
    ],
  },
  {
    id: "tef-read-t1-s1",
    skill: "reading",
    taskId: "1",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Écrite — Section 1 (A2/B1)",
    taskTitle: "Documents quotidiens & Lecture rapide de graphiques",
    faTaskTitle: "درک مطلب اسناد روزمره، اطلاعیه‌ها و خوانش سریع جدول‌ها",
    subjectTitle: "Avis municipal : Collecte des encombrants et écocentre",
    faSubjectTitle: "اطلاعیه شهرداری درباره جمع‌آوری وسایل حجیم و مرکز بازیافت",
    recommendedMinutes: 10,
    levelBadge: "NCLC 6–7",
    passageTitle: "Ville de Laval — Consignes pour la collecte spéciale du printemps",
    passageParagraphs: [
      "La collecte printanière des biens ménagers volumineux aura lieu le premier mercredi de chaque mois entre mai et octobre. Les résidents doivent déposer leurs meubles usagés et matelas en bordure de rue après 19 h la veille du ramassage.",
      "ATTENTION : Les appareils réfrigérants (réfrigérateurs, climatiseurs) ainsi que les résidus domestiques dangereux (peintures, batteries, huiles) sont strictement refusés lors de cette tournée. Ces articles doivent être apportés directement à l'écocentre municipal sur présentation d'une preuve de résidence (gratuit jusqu'à 3 visites par an).",
    ],
    questions: [
      {
        id: "ter1-q1",
        questionType: "mcq",
        prompt:
          "Quand les citoyens sont-ils autorisés à sortir leurs vieux meubles sur le trottoir ?",
        options: [
          "Dès le dimanche matin précédant la collecte.",
          "À partir de 19 h le mardi soir précédant le premier mercredi du mois.",
          "Tous les mercredis de l'année avant midi.",
          "Uniquement pendant la saison hivernale.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "L'avis précise que la collecte a lieu le premier mercredi du mois (mai-octobre) et que les objets doivent être déposés après 19 h la veille (donc mardi soir).",
        explanationFa:
          "طبق اطلاعیه، جمع‌آوری اولین چهارشنبه هر ماه انجام می‌شود و وسایل باید بعد از ساعت ۱۹ شب قبل (سه‌شنبه شب) کنار خیابان قرار گیرند.",
      },
      {
        id: "ter1-q2",
        questionType: "mcq",
        prompt:
          "Que doit faire un résident qui souhaite se débarrasser d'un vieux climatiseur ?",
        options: [
          "Le laisser sur le trottoir avec les matelas.",
          "L'apporter lui-même à l'écocentre municipal avec un justificatif de domicile.",
          "Payer une taxe obligatoire dès la première visite à la mairie.",
          "L'envoyer par colis postal au service de voirie.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Les appareils réfrigérants sont refusés à la collecte de rue et doivent être déposés à l'écocentre avec une preuve de résidence.",
        explanationFa:
          "وسایل سرمایشی در جمع‌آوری خیابانی پذیرفته نمی‌شوند و شهروندان باید آن‌ها را همراه با مدرک سکونت به مرکز بازیافت (écocentre) تحویل دهند.",
      },
    ],
  },
  {
    id: "tef-read-t2-s1",
    skill: "reading",
    taskId: "2",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Écrite — Section 2 (B1/B2)",
    taskTitle: "Phrases & Textes lacunaires (Lexique en contexte)",
    faTaskTitle: "تکمیل جملات و متون ناقص واژگانی و ساختاری",
    subjectTitle: "La consigne des contenants en verre au Canada",
    faSubjectTitle: "طرح بازیافت و ودیعه بطری‌های شیشه‌ای در کانادا",
    recommendedMinutes: 12,
    levelBadge: "NCLC 7–8",
    passageTitle: "Pourquoi le verre mérite une seconde vie",
    passageParagraphs: [
      "Alors que la majorité des canettes d'aluminium sont aujourd'hui recyclées avec succès, le sort des bouteilles en verre demeure préoccupant. Lorsqu'elles sont jetées pêle-mêle dans les bacs de récupération domestiques, elles se brisent et contaminent les fibres de papier et de carton.",
      "Pour remédier à cette aberration écologique, plusieurs provinces élargissent désormais le système de consigne payante à l'ensemble des contenants de boisson en verre, incitant ainsi les consommateurs à les rapporter intacts en magasin.",
    ],
    questions: [
      {
        id: "ter2-q1",
        questionType: "mcq",
        prompt:
          "Quel problème survient lorsque le verre est déposé dans les bacs de recyclage domestiques ?",
        options: [
          "Il fond sous l'effet de la chaleur dans les camions.",
          "Les éclats de verre détériorent la qualité du papier et du carton récupérés.",
          "Les municipalités refusent de collecter les canettes en aluminium.",
          "Il coûte plus cher à produire que le plastique.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le texte précise que les bouteilles se brisent et contaminent les fibres de papier et de carton.",
        explanationFa:
          "متن توضیح می‌دهد که بطری‌های شیشه‌ای در سطل‌های بازیافت خانگی می‌شکنند و الیاف کاغذ و مقوا را آلوده و غیرقابل استفاده می‌کنند.",
      },
      {
        id: "ter2-q2",
        questionType: "mcq",
        prompt:
          "Quelle mesure les provinces adoptent-elles pour encourager le retour des bouteilles intactes ?",
        options: [
          "L'interdiction totale des bouteilles en verre dans les supermarchés.",
          "Une amende de 100 dollars pour chaque bouteille brisée.",
          "L'extension du système de consigne remboursable en magasin.",
          "La distribution gratuite de bacs spéciaux en acier.",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Elles élargissent le système de consigne payante à l'ensemble des contenants en verre.",
        explanationFa:
          "استان‌ها سیستم ودیعه (consigne) را گسترش داده‌اند تا مصرف‌کنندگان با بازگرداندن بطری‌های سالم به فروشگاه، مبلغ ودیعه را پس بگیرند.",
      },
    ],
  },
  {
    id: "tef-read-t3-s1",
    skill: "reading",
    taskId: "3",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Écrite — Section 3 (B2/C1)",
    taskTitle: "Documents administratifs, professionnels & Articles de presse",
    faTaskTitle: "درک مطلب متون اداری، حرفه‌ای و مقالات تحلیلی مطبوعات",
    subjectTitle: "L'essor de l'intelligence artificielle dans le diagnostic médical",
    faSubjectTitle: "نقش هوش مصنوعی در تشخیص پزشکی و چالش‌های اخلاقی آن",
    recommendedMinutes: 15,
    levelBadge: "NCLC 9–10",
    passageTitle: "L'algorithme au chevet du patient : promesses et garde-fous",
    passageParagraphs: [
      "Depuis quelques années, les logiciels d'imagerie médicale assistés par l'intelligence artificielle détectent certaines anomalies radiologiques avec une acuité qui rivalise avec celle des spécialistes les plus chevronnés. Dans les régions éloignées du Canada où sévit une pénurie chronique de radiologues, ces outils permettent de réduire drastiquement les délais de dépistage précoce.",
      "Toutefois, les ordres professionnels rappellent avec fermeté que la machine ne saurait se substituer au jugement clinique humain. Outre les questions de confidentialité des données biomédicales, la responsabilité légale en cas d'erreur diagnostique incombe toujours au praticien traitant, lequel doit impérativement valider chaque recommandation algorithmique.",
    ],
    questions: [
      {
        id: "ter3-q1",
        questionType: "mcq",
        prompt:
          "Quel avantage majeur l'intelligence artificielle offre-t-elle aux régions éloignées du Canada ?",
        options: [
          "Elle remplace définitivement tous les médecins généralistes.",
          "Elle accélère le dépistage précoce malgré le manque de radiologues spécialisés.",
          "Elle élimine le besoin d'appareils de radiologie dans les hôpitaux.",
          "Elle garantit une gratuité totale des médicaments sur ordonnance.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le premier paragraphe souligne que dans les régions éloignées souffrant d'une pénurie de radiologues, ces outils réduisent drastiquement les délais de dépistage.",
        explanationFa:
          "پاراگراف اول تاکید می‌کند که در مناطق دورافتاده کانادا که با کمبود رادیولوژیست روبه‌رو هستند، این ابزارها زمان غربالگری زودهنگام را به شدت کاهش می‌دهند.",
      },
      {
        id: "ter3-q2",
        questionType: "mcq",
        prompt:
          "Quelle est la position des ordres professionnels face à ces outils technologiques ?",
        options: [
          "Le médecin demeure juridiquement responsable et doit vérifier chaque analyse produite par l'algorithme.",
          "Les fabricants de logiciels portent l'entière responsabilité médicale en cas d'erreur.",
          "Les hôpitaux doivent interdire l'imagerie assistée par ordinateur.",
          "Les patients doivent signer une décharge renonçant à tout recours légal.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "Le texte indique que la responsabilité légale incombe toujours au praticien traitant, qui doit valider chaque recommandation.",
        explanationFa:
          "طبق پاراگراف دوم، مسئولیت قانونی همچنان بر عهده پزشک معالج است و او باید شخصاً هر پیشنهاد الگوریتم را تایید کند.",
      },
    ],
  },

  // =========================================================================
  // 2. LISTENING (CO) — CELPIP, PTE Core, TCF, TEF
  // =========================================================================
  {
    id: "celpip-list-t1-s1",
    skill: "listening",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 1",
    taskTitle: "Part 1: Listening to Problem Solving",
    faTaskTitle: "بخش ۱: درک شنیداری حل مسئله در مکالمات روزمره کانادا",
    subjectTitle: "Resolving a Conference Room Booking Conflict",
    faSubjectTitle: "حل تداخل رزرو اتاق کنفرانس در ساختمان اداری",
    recommendedMinutes: 8,
    levelBadge: "CLB 9+",
    audioDurationSeconds: 52,
    audioSpeakers: "Facility Coordinator (Female) & Project Lead (Male)",
    audioScript:
      "Coordinator: Good morning! How can I help you today? Project Lead: Hi, I booked Conference Room B on the third floor for our client presentation at two o'clock, but when I walked by just now, the IT department was setting up servers inside. Coordinator: Oh, let me check the system... I see what happened. Room B's projector malfunctioned this morning, so maintenance flagged it for repair, and IT is replacing the network hub. Project Lead: That's a problem because we have twelve external clients arriving in forty minutes and we need dual screens. Coordinator: Don't worry, the Executive Boardroom on the fifth floor has dual 80-inch displays and seating for sixteen. It's usually reserved for directors, but since this was a system error, I'll upgrade your booking at no extra charge and have reception direct your guests straight to the fifth-floor elevators.",
    questions: [
      {
        id: "cl1-q1",
        questionType: "mcq",
        prompt:
          "Why is Conference Room B currently unavailable for the presentation?",
        options: [
          "The Project Lead forgot to confirm the reservation online.",
          "Another client group booked the room earlier in the week.",
          "Its projector broke down and IT is upgrading the network equipment.",
          "The third floor is closed for a fire drill.",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "The coordinator explains that Room B's projector malfunctioned this morning and IT is replacing the network hub.",
        explanationFa:
          "مسئول هماهنگی توضیح می‌دهد که ویدئوپروژکتور اتاق B صبح امروز خراب شده و بخش IT در حال تعویض هاب شبکه است.",
      },
      {
        id: "cl1-q2",
        questionType: "mcq",
        prompt:
          "How does the Facility Coordinator resolve the issue?",
        options: [
          "She moves the meeting to the fifth-floor Executive Boardroom at no extra cost.",
          "She offers a 50% refund and postpones the meeting to tomorrow.",
          "She brings a portable projector into the third-floor cafeteria.",
          "She asks the IT department to leave Room B immediately.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "She upgrades the booking to the 5th-floor Executive Boardroom with dual displays at no extra charge.",
        explanationFa:
          "او رزرو را بدون هزینه اضافی به اتاق جلسات ویژه مدیران در طبقه پنجم (دارای دو نمایشگر بزرگ و ظرفیت ۱۶ نفر) ارتقا می‌دهد.",
      },
      {
        id: "cl1-q3",
        questionType: "gap_fill",
        prompt:
          "Listening Detail: The coordinator promises to have the front desk reception direct the twelve visiting clients straight to the ________.",
        options: [
          "third-floor staircase",
          "fifth-floor elevators",
          "underground parking garage",
          "main lobby coffee bar",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "At the end of the audio, she says 'have reception direct your guests straight to the fifth-floor elevators.'",
        explanationFa:
          "در جمله پایانی فایل صوتی گفته می‌شود که پذیرش، مهمانان را مستقیماً به سمت آسانسورهای طبقه پنجم راهنمایی خواهد کرد.",
      },
    ],
  },
  {
    id: "celpip-list-t2-s1",
    skill: "listening",
    taskId: "2",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 2",
    taskTitle: "Part 2: Listening to a Daily Life Conversation",
    faTaskTitle: "بخش ۲: مکالمه روزمره بین دو دوست یا همکار در کانادا",
    subjectTitle: "Planning a Weekend Camping Trip to Algonquin Park",
    faSubjectTitle: "برنامه‌ریزی سفر کمپینگ آخر هفته به پارک ملی آلگونکوئین",
    recommendedMinutes: 5,
    levelBadge: "CLB 9",
    audioDurationSeconds: 50,
    audioSpeakers: "Two Friends — Liam & Nadia",
    audioScript:
      "Nadia: Hey Liam, are we still on for our camping trip to Algonquin Park this Friday? Liam: Definitely! I picked up the four-person waterproof tent from my brother's garage yesterday, but when I inspected the poles, one of the fiberglass joints was cracked. Nadia: Oh no! Should we rent a tent from the outdoor outfitters near the highway? Liam: Actually, I called them this morning and their weekend rentals are completely booked out because of the long weekend. However, they sell a universal aluminum repair sleeve for twelve dollars, and I already fixed the pole—it's sturdier than before. Nadia: That's a relief! By the way, the park rangers posted a fire ban due to dry weather, so we won't be able to cook over an open campfire. I'll pack my dual-burner propane stove and two extra fuel canisters instead.",
    questions: [
      {
        id: "cl2-q1",
        questionType: "mcq",
        prompt: "What problem did Liam discover when checking the camping gear?",
        options: [
          "His brother had already lent the tent to someone else.",
          "One of the tent pole joints had a crack in it.",
          "The tent fabric was torn and no longer waterproof.",
          "The Algonquin campsite reservation was accidentally canceled.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Liam mentions that when he inspected the poles of his brother's tent, one of the fiberglass joints was cracked.",
        explanationFa:
          "لیام می‌گوید وقتی چادر چهارنفره را از گاراژ برادرش تحویل گرفت، متوجه شد یکی از مفاصل فایبرگلاس میله چادر ترک خورده است.",
      },
      {
        id: "cl2-q2",
        questionType: "mcq",
        prompt: "Why didn't Liam rent a replacement tent from the outdoor store?",
        options: [
          "The rental deposit was far too expensive.",
          "The store was closed for renovations.",
          "All rental tents were already reserved for the long weekend.",
          "Nadia bought a brand-new tent online.",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Liam explains that weekend rentals were completely booked out because of the long weekend, so he bought a $12 aluminum repair sleeve instead.",
        explanationFa:
          "تمام چادرهای اجاره‌ای فروشگاه به خاطر تعطیلات آخر هفته (long weekend) از قبل رزرو شده بودند، بنابراین او یک قطعه تعمیر آلومینیومی ۱۲ دلاری خرید.",
      },
      {
        id: "cl2-q3",
        questionType: "mcq",
        prompt: "Why is Nadia bringing a propane stove on the trip?",
        options: [
          "Because firewood at the park is sold out.",
          "Because park authorities issued a fire ban due to dry conditions.",
          "Because Liam does not know how to light a campfire.",
          "Because heavy rain is forecast for the entire weekend.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Nadia states that park rangers posted a fire ban due to dry weather, prohibiting open campfires.",
        explanationFa:
          "نادیا اشاره می‌کند که محیط‌بانان پارک به دلیل خشکی هوا، روشن کردن آتش روباز (open campfire) را ممنوع اعلام کرده‌اند.",
      },
    ],
  },
  {
    id: "celpip-list-t3-s1",
    skill: "listening",
    taskId: "3",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 3",
    taskTitle: "Part 3: Listening for Information",
    faTaskTitle: "بخش ۳: مصاحبه و کسب اطلاعات تخصصی",
    subjectTitle: "Municipal Home Energy Retrofit Rebate Program",
    faSubjectTitle: "برنامه کمک‌هزینه شهرداری برای بهینه‌سازی مصرف انرژی منازل",
    recommendedMinutes: 6,
    levelBadge: "CLB 9+",
    audioDurationSeconds: 58,
    audioSpeakers: "Radio Host & Municipal Energy Advisor (Dr. Aris Thorne)",
    audioScript:
      "Host: Welcome back. Today we're speaking with Dr. Aris Thorne about the city's Green Home Retrofit Grant. Dr. Thorne, how can homeowners qualify for up to five thousand dollars in rebates? Dr. Thorne: Thanks, Sarah. The most critical rule is that homeowners must schedule a certified pre-upgrade energy audit BEFORE starting any renovations. If you replace your windows or install a cold-climate heat pump prior to the initial inspection, those expenses become ineligible. Host: Good to know! And how long do residents have to complete the upgrades? Dr. Thorne: Once the initial audit is logged, applicants have twelve months to finish the work and book a follow-up verification visit. Also, while attic insulation and heat pumps qualify, aesthetic changes like new siding or roof shingles are excluded.",
    questions: [
      {
        id: "cl3-q1",
        questionType: "mcq",
        prompt: "What must homeowners do FIRST to ensure their renovations qualify for the grant?",
        options: [
          "Submit contractor receipts within 30 days of purchase.",
          "Complete a certified energy audit before beginning any upgrade work.",
          "Replace their roof shingles and exterior siding.",
          "Apply for a bank loan through the municipal office.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Dr. Thorne stresses that homeowners must schedule a certified pre-upgrade energy audit BEFORE starting any renovations.",
        explanationFa:
          "دکتر تورن تاکید می‌کند که مالکان باید حتماً پیش از شروع هرگونه بازسازی، ممیزی اولیه انرژی (pre-upgrade energy audit) را انجام دهند.",
      },
      {
        id: "cl3-q2",
        questionType: "mcq",
        prompt: "How much time do applicants have to complete their home upgrades after the first inspection?",
        options: [
          "Three months",
          "Six months",
          "Twelve months",
          "Twenty-four months",
        ],
        correctIdx: 2,
        explanationEnOrFr:
          "Applicants have twelve months after the initial audit is logged to finish the work and book a follow-up visit.",
        explanationFa:
          "متقاضیان پس از ثبت بازرسی اولیه، ۱۲ ماه (یک سال) فرصت دارند تا تعمیرات را به پایان برسانند.",
      },
      {
        id: "cl3-q3",
        questionType: "mcq",
        prompt: "Which of the following home improvements is NOT covered by the rebate program?",
        options: [
          "Installing a cold-climate heat pump",
          "Upgrading attic insulation",
          "Replacing old drafty windows after the initial audit",
          "Installing new roof shingles for appearance",
        ],
        correctIdx: 3,
        explanationEnOrFr:
          "Dr. Thorne explicitly states that aesthetic changes like siding or roof shingles are excluded.",
        explanationFa:
          "تغییرات ظاهری مانند تعویض شینگل سقف (roof shingles) یا نمای ساختمان مشمول کمک‌هزینه نمی‌شوند.",
      },
    ],
  },
  {
    id: "celpip-list-t4-s1",
    skill: "listening",
    taskId: "4",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 4",
    taskTitle: "Part 4: Listening to a News Item",
    faTaskTitle: "بخش ۴: گزارش خبری رادیویی درباره رویدادهای کانادا",
    subjectTitle: "Autonomous Snowplow Trial at Ottawa International Airport",
    faSubjectTitle: "آزمایش برف‌روب‌های خودران در فرودگاه بین‌المللی اتاوا",
    recommendedMinutes: 5,
    levelBadge: "CLB 9+",
    audioDurationSeconds: 50,
    audioSpeakers: "News Anchor (Broadcast Monologue)",
    audioScript:
      "In local aviation news, Ottawa International Airport unveiled a fleet of four radar-guided autonomous snowplows this morning ahead of the winter travel season. Equipped with millimeter-wave radar and high-precision GPS, the driverless vehicles can clear a three-kilometer runway in under fifteen minutes, even during whiteout blizzard conditions when visibility drops to zero. Airport operations director Claire Boucher noted that the project is not intended to reduce human staffing; instead, veteran maintenance operators will supervise the convoy from a heated control tower while focusing on complex de-icing tasks around passenger gates. If the six-month winter trial succeeds, transport authorities plan to expand the technology to regional highways next autumn.",
    questions: [
      {
        id: "cl4-q1",
        questionType: "mcq",
        prompt: "What is the main advantage of the new radar-guided snowplows at Ottawa Airport?",
        options: [
          "They eliminate the need for aircraft de-icing fluid.",
          "They can clear runways rapidly even in zero-visibility snowstorms.",
          "They operate without using any fuel or electricity.",
          "They allow passenger flights to land without air traffic control.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "The broadcast notes that the plows use radar and GPS to clear a 3-km runway in under 15 minutes even during zero-visibility whiteouts.",
        explanationFa:
          "گزارش خبری توضیح می‌دهد که این برف‌روب‌ها با کمک رادار و GPS می‌توانند حتی در کولاک شدید با دید صفر، باند ۳ کیلومتری را در کمتر از ۱۵ دقیقه پاک‌سازی کنند.",
      },
      {
        id: "cl4-q2",
        questionType: "mcq",
        prompt: "How will the introduction of autonomous plows affect current airport maintenance staff?",
        options: [
          "Half of the operators will be transferred to other airports.",
          "Staff will oversee the plows remotely and concentrate on gate de-icing.",
          "Operators will still have to sit inside each autonomous snowplow.",
          "Maintenance shifts will be cut by fifteen minutes.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Claire Boucher stated that human staff will not be reduced; operators will supervise the convoy from a heated tower and focus on gate de-icing.",
        explanationFa:
          "مدیر عملیات فرودگاه تاکید کرد که هیچ تعدیل نیرویی در کار نیست و اپراتورها از برج کنترل گرم بر کاروان برف‌روب‌ها نظارت کرده و روی یخ‌زدایی گیت‌ها تمرکز می‌کنند.",
      },
      {
        id: "cl4-q3",
        questionType: "gap_fill",
        prompt: "If the six-month airport trial is successful, officials hope to deploy the autonomous plows on ________ next autumn.",
        options: [
          "downtown sidewalks",
          "regional highways",
          "railway bridges",
          "private driveways",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "The news item concludes that authorities plan to expand the technology to regional highways next autumn.",
        explanationFa:
          "در پایان خبر اعلام شد که در صورت موفقیت دوره آزمایشی ۶ ماهه، این فناوری پاییز آینده در بزرگراه‌های منطقه‌ای (regional highways) به کار گرفته می‌شود.",
      },
    ],
  },
  {
    id: "celpip-list-t5-s1",
    skill: "listening",
    taskId: "5",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 5",
    taskTitle: "Part 5: Listening to a Discussion",
    faTaskTitle: "بخش ۵: جلسه کاری سه نفره و تحلیل دیدگاه همکاران",
    subjectTitle: "Redesigning the Company Onboarding Program for New Hires",
    faSubjectTitle: "بازطراحی برنامه آموزش بدو استخدام در جلسه مدیران",
    recommendedMinutes: 8,
    levelBadge: "CLB 10",
    audioDurationSeconds: 65,
    audioSpeakers: "Three Colleagues — Marcus (HR), Elena (Engineering), & Devon (Finance)",
    audioScript:
      "Marcus: Thanks for joining, Elena and Devon. Our quarterly survey shows that new hires feel overwhelmed during their first week because we cram twelve hours of compliance videos into the first two days. I propose spreading the training over four weeks and pairing each newcomer with a peer mentor. Elena: I strongly support the peer mentor idea, Marcus. In Engineering, junior developers learn twice as fast when they shadow a senior teammate. However, stretching compliance modules over a whole month is risky—new engineers need security clearance before they can touch client code on day three. Devon: Elena has a point about security clearance, and from a budget standpoint, pulling senior engineers away from billable projects for mentoring costs money. What if we keep cybersecurity mandatory on day one, move non-urgent HR modules to week three, and cap peer mentoring at three hours per week? Marcus: That strikes a great balance. Let's draft that schedule.",
    questions: [
      {
        id: "cl5-q1",
        questionType: "mcq",
        prompt: "What problem with the current onboarding process does Marcus highlight?",
        options: [
          "New employees are leaving the company within their first month.",
          "New hires are overloaded with twelve hours of compliance videos in their first two days.",
          "The HR department lacks the software to play training videos.",
          "Senior managers refuse to attend orientation sessions.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Marcus notes that new hires feel overwhelmed because 12 hours of compliance videos are crammed into the first two days.",
        explanationFa:
          "مارکوس می‌گوید نیروهای جدید در هفته اول کلافه می‌شوند چون ۱۲ ساعت ویدئوی آموزشی قوانین در دو روز اول فشرده شده است.",
      },
      {
        id: "cl5-q2",
        questionType: "mcq",
        prompt: "Why does Elena object to spreading all compliance training over four weeks?",
        options: [
          "She believes peer mentors should teach compliance instead of HR.",
          "Engineers must complete security training before accessing client code on day three.",
          "She thinks four weeks is still too short for junior developers.",
          "The engineering team is moving to a new office next month.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Elena explains that new engineers require security clearance before they can touch client code on day three.",
        explanationFa:
          "النا موافق منتورینگ است اما هشدار می‌دهد که مهندسان جدید برای دسترسی به کدهای مشتری در روز سوم، حتماً باید آموزش امنیتی را گذرانده باشند.",
      },
      {
        id: "cl5-q3",
        questionType: "mcq",
        prompt: "What compromise does Devon propose that everyone agrees on?",
        options: [
          "Canceling peer mentoring altogether to save billable hours.",
          "Completing cybersecurity on day one, shifting general HR videos to week three, and limiting mentoring to 3 hours a week.",
          "Hiring an external agency to run a two-day bootcamp.",
          "Requiring new hires to watch all videos before their first day of work.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Devon suggests keeping cybersecurity on day one, moving non-urgent HR modules to week three, and capping mentoring at 3 hours/week.",
        explanationFa:
          "دوون پیشنهاد می‌دهد آموزش امنیت سایبری در روز اول بماند، ماژول‌های غیرفوری HR به هفته سوم منتقل شود و زمان منتورینگ به ۳ ساعت در هفته محدود گردد.",
      },
    ],
  },
  {
    id: "celpip-list-t6-s1",
    skill: "listening",
    taskId: "6",
    exam: "CELPIP",
    taskBadge: "CELPIP Listening • Part 6",
    taskTitle: "Part 6: Listening for Viewpoints",
    faTaskTitle: "بخش ۶: تحلیل دیدگاه‌های متضاد در یک گزارش تحلیلی",
    subjectTitle: "The Debate Over Right-to-Disconnect Legislation in Canada",
    faSubjectTitle: "بررسی دیدگاه‌های موافق و مخالف قانون «حق قطع ارتباط پس از ساعت کاری»",
    recommendedMinutes: 8,
    levelBadge: "CLB 10–12",
    audioDurationSeconds: 70,
    audioSpeakers: "Workplace Policy Commentator (Analytical Report)",
    audioScript:
      "As smartphone connectivity blurs the boundary between home and office, provincial lawmakers across Canada are debating 'Right-to-Disconnect' legislation, which would penalize employers who routinely expect staff to answer emails after regular working hours. Labour sociologist Dr. Hannah Lin argues that statutory protections are overdue, pointing to longitudinal studies linking constant after-hours availability with chronic burnout and elevated turnover in the financial and healthcare sectors. Conversely, Chamber of Commerce analyst Victor Sterling contends that rigid legislative bans ignore the realities of modern global teams. When a Vancouver software firm collaborates with clients in Tokyo and London, asynchronous evening communication is unavoidable; Sterling warns that strict curfews could erode flexibility for working parents who prefer splitting their workday around school pick-ups. An emerging middle ground, championed by arbitration experts, requires companies with over twenty-five employees to publish transparent internal after-hours policies without imposing blanket statutory fines.",
    questions: [
      {
        id: "cl6-q1",
        questionType: "mcq",
        prompt: "According to Dr. Hannah Lin, why is Right-to-Disconnect legislation necessary?",
        options: [
          "To reduce corporate internet expenses for small businesses.",
          "To combat chronic employee burnout and high staff turnover caused by constant after-hours messaging.",
          "To prevent employees from working remotely from other provinces.",
          "To force international clients in Tokyo and London to change their working hours.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Dr. Lin cites studies linking constant after-hours availability with chronic burnout and high turnover.",
        explanationFa:
          "دکتر لین با استناد به پژوهش‌های بلندمدت، در دسترس بودن دائمی پس از ساعت کاری را عامل اصلی فرسودگی شغلی مزمن و ترک کار می‌داند.",
      },
      {
        id: "cl6-q2",
        questionType: "mcq",
        prompt: "Why does Victor Sterling oppose strict legal bans on evening work emails?",
        options: [
          "He believes employees should work eighty hours a week.",
          "He argues that global time-zone collaboration and flexible schedules for working parents require asynchronous communication.",
          "He claims that smartphones are rarely used in the software industry.",
          "He wants the law to apply only to companies with fewer than ten employees.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Sterling points out that teams working across time zones and parents who split their workday rely on flexible hours.",
        explanationFa:
          "استرلینگ استدلال می‌کند که شرکت‌های دارای مشتریان بین‌المللی (اختلاف ساعت جهانی) و والدینی که ساعت کاری منعطف دارند، از قوانین خشک متضرر می‌شوند.",
      },
      {
        id: "cl6-q3",
        questionType: "mcq",
        prompt: "What compromise solution is proposed by arbitration experts at the end of the report?",
        options: [
          "Banning all work emails between 6:00 PM and 8:00 AM nationwide.",
          "Requiring mid-to-large employers to establish clear internal after-hours guidelines rather than facing automatic government fines.",
          "Taxing every email sent after midnight.",
          "Replacing email with telephone calls after hours.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Arbitration experts favour requiring companies with 25+ staff to publish transparent internal policies without blanket statutory fines.",
        explanationFa:
          "کارشناسان داوری پیشنهاد می‌کنند شرکت‌های بالای ۲۵ نفر ملزم به تدوین آیین‌نامه داخلی شفاف شوند، بدون اینکه جریمه‌های دولتی یکسان اعمال گردد.",
      },
    ],
  },
  {
    id: "pte-list-t1-s1",
    skill: "listening",
    taskId: "1",
    exam: "PTE Core",
    taskBadge: "PTE Core • Listening Fill in the Blanks & Summary",
    taskTitle: "Listening: Fill in the Blanks & Highlight Correct Summary",
    faTaskTitle: "پر کردن کلمات کلیدی فایل صوتی و تشخیص خلاصه دقیق",
    subjectTitle: "Automated Maritime Port Logistics in Vancouver",
    faSubjectTitle: "هوشمندسازی لجستیک بندری در ونکوور",
    recommendedMinutes: 7,
    levelBadge: "CLB 9",
    audioDurationSeconds: 42,
    audioSpeakers: "Port Operations Director (Lecture Monologue)",
    audioScript:
      "By integrating predictive artificial intelligence with automated electric cranes, the Port of Vancouver has reduced average container turnaround times by nearly twenty-two percent over the past eighteen months. Previously, unpredictable weather patterns and manual customs paperwork created severe bottlenecks along the rail corridor. Today, real-time sensors track each shipment from the vessel directly to inland freight trains.",
    questions: [
      {
        id: "pl1-q1",
        questionType: "gap_fill",
        prompt:
          "Transcript Gap-Fill: 'Previously, unpredictable weather patterns and manual customs paperwork created severe ________ along the rail corridor.'",
        options: ["bottlenecks", "celebrations", "architectures", "subscriptions"],
        correctIdx: 0,
        explanationEnOrFr:
          "The speaker states 'created severe bottlenecks along the rail corridor'.",
        explanationFa:
          "کلمه کلیدی گفته شده در فایل صوتی «bottlenecks» (گلوگاه‌ها / ترافیک و راه‌بندان شدید در زنجیره تامین) است.",
      },
      {
        id: "pl1-q2",
        questionType: "mcq",
        prompt:
          "Which statement best summarizes the main point of the recording?",
        options: [
          "The Port of Vancouver has closed its rail corridor due to severe winter storms.",
          "Predictive AI and automated cranes have significantly sped up container processing and eliminated customs bottlenecks.",
          "Manual customs paperwork has proven more reliable than real-time shipment sensors.",
          "Container turnaround times increased by 22% because of crane maintenance.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "The recording highlights how predictive AI and automated cranes cut turnaround times by 22% and resolved rail corridor bottlenecks.",
        explanationFa:
          "خلاصه دقیق فایل صوتی گزینه B است: ترکیب هوش مصنوعی پیش‌بینی‌کننده و جرثقیل‌های خودکار زمان جابه‌جایی کانتینرها را ۲۲٪ کاهش داده است.",
      },
    ],
  },
  {
    id: "tcf-list-t1-s1",
    skill: "listening",
    taskId: "1",
    exam: "TCF",
    taskBadge: "TCF Canada • CO Partie 1 (A1/A2)",
    taskTitle: "Situations de la Vie Quotidienne & Annonces (Questions 1–10)",
    faTaskTitle: "درک شنیداری موقعیت‌های روزمره، پیام‌های تلفنی و اطلاعیه‌های کوتاه (NCLC 4-6)",
    subjectTitle: "Message vocal d'un cabinet dentaire",
    faSubjectTitle: "پیام صوتی مطب دندان‌پزشکی برای تغییر ساعت وقت ویزیت",
    recommendedMinutes: 10,
    levelBadge: "NCLC 5–6 (A2)",
    audioDurationSeconds: 35,
    audioSpeakers: "Secrétaire médicale (Clinique Dentaire du Parc)",
    audioScript:
      "Bonjour monsieur Tremblay, ici la clinique dentaire du Parc. Nous vous appelons au sujet de votre rendez-vous avec le docteur Lavoie prévu ce jeudi à quatorze heures trente. En raison d'une urgence médicale, nous devons décaler votre consultation à seize heures quinze le même jour. Merci de nous rappeler au 514-555-0192 avant midi pour confirmer votre présence.",
    questions: [
      {
        id: "tl1-q1",
        questionType: "mcq",
        prompt: "Pourquoi la secrétaire appelle-t-elle monsieur Tremblay ?",
        options: [
          "Pour annuler définitivement son dossier médical.",
          "Pour reporter son rendez-vous un peu plus tard le même jour.",
          "Pour lui demander de payer une facture en retard.",
          "Pour lui proposer un rendez-vous la semaine suivante.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "La secrétaire indique : « nous devons décaler votre consultation à seize heures quinze le même jour ».",
        explanationFa:
          "منشی توضیح می‌دهد که به دلیل یک مورد اورژانسی، ساعت ویزیت از ۱۴:۳۰ به ۱۶:۱۵ همان روز پنجشنبه منتقل شده است.",
      },
      {
        id: "tl1-q2",
        questionType: "mcq",
        prompt: "Que doit faire monsieur Tremblay après avoir écouté ce message ?",
        options: [
          "Se présenter directement à la clinique à 14 h 30.",
          "Rappeler la clinique avant midi pour confirmer le nouvel horaire.",
          "Envoyer une radiographie par la poste.",
          "Changer de dentiste.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Il est demandé : « Merci de nous rappeler au 514-555-0192 avant midi pour confirmer votre présence. »",
        explanationFa:
          "در پایان پیام از آقای ترامبلی خواسته شده قبل از ساعت ۱۲ ظهر با کلینیک تماس بگیرد و حضور خود را تایید کند.",
      },
    ],
  },
  {
    id: "tcf-list-t2-s1",
    skill: "listening",
    taskId: "2",
    exam: "TCF",
    taskBadge: "TCF Canada • CO Partie 2 (B1/B2)",
    taskTitle: "Chronique Radio & Entretien Professionnel (Questions 11–29)",
    faTaskTitle: "درک شنیداری برنامه رادیویی و مصاحبه‌های تخصصی (NCLC 7-8)",
    subjectTitle: "La reconversion professionnelle vers les métiers verts",
    faSubjectTitle: "تغییر مسیر شغلی به سمت مشاغل سبز و زیست‌محیطی",
    recommendedMinutes: 15,
    levelBadge: "NCLC 8 (B2)",
    audioDurationSeconds: 50,
    audioSpeakers: "Journaliste Radio & Conseillère en Emploi",
    audioScript:
      "Journaliste : De plus en plus de cadres quittent la finance ou le marketing pour se tourner vers la transition écologique. Est-ce un simple effet de mode ? Conseillère : Absolument pas. Au Québec, les demandes de formation en efficacité énergétique du bâtiment ont bondi de soixante pour cent en deux ans. Toutefois, réussir une telle reconversion exige une préparation financière rigoureuse, car la reprise d'études techniques dure souvent entre huit et quatorze mois avant le premier contrat.",
    questions: [
      {
        id: "tl2-q1",
        questionType: "mcq",
        prompt:
          "Que constate la conseillère en emploi au sujet des formations en efficacité énergétique ?",
        options: [
          "Elles attirent 60 % moins de candidats qu'il y a deux ans.",
          "Elles connaissent un engouement majeur avec une hausse de 60 % des inscriptions.",
          "Elles sont désormais réservées aux ingénieurs fraîchement diplômés.",
          "Elles durent moins de deux semaines.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "La conseillère affirme que les demandes de formation ont bondi de 60 % en deux ans.",
        explanationFa:
          "مشاور شغلی می‌گوید تقاضا برای دوره‌های بهینه‌سازی انرژی ساختمان در دو سال گذشته ۶۰ درصد جهش داشته است («ont bondi de 60 %»).",
      },
      {
        id: "tl2-q2",
        questionType: "mcq",
        prompt:
          "Quelle mise en garde la spécialiste adresse-t-elle aux candidats à la reconversion ?",
        options: [
          "Les entreprises refusent d'embaucher d'anciens cadres du marketing.",
          "Il faut anticiper financièrement une période de formation de 8 à 14 mois.",
          "Les métiers verts sont moins bien rémunérés que prévu.",
          "Les cours ne sont offerts qu'à temps partiel le soir.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Elle souligne qu'une préparation financière rigoureuse est nécessaire car la formation dure entre 8 et 14 mois.",
        explanationFa:
          "او هشدار می‌دهد که تغییر شغل نیازمند برنامه‌ریزی مالی دقیق است زیرا دوره بازآموزی فنی بین ۸ تا ۱۴ ماه طول می‌کشد.",
      },
    ],
  },
  {
    id: "tcf-list-t3-s1",
    skill: "listening",
    taskId: "3",
    exam: "TCF",
    taskBadge: "TCF Canada • CO Partie 3 (C1/C2)",
    taskTitle: "Conférences & Débats Complexes (Questions 30–39)",
    faTaskTitle: "درک شنیداری سخنرانی‌های دانشگاهی، مناظرات تخصصی و تحلیل‌های انتزاعی (NCLC 9-10)",
    subjectTitle: "L'urbanisme biophilique et les îlots de chaleur urbains",
    faSubjectTitle: "شهرسازی بیوفیلیک و مقابله با جزایر گرمایی در کلان‌شهرها",
    recommendedMinutes: 10,
    levelBadge: "NCLC 9–10 (C1/C2)",
    audioDurationSeconds: 55,
    audioSpeakers: "Professeur en aménagement urbain (Conférence universitaire)",
    audioScript:
      "Contrairement aux approches cosmétiques qui se limitent à planter quelques arbres isolés le long des artères commerciales, l'urbanisme biophilique véritable implique une refonte structurelle du tissu bâti. En perméabilisant les sols asphaltés et en imposant des corridors végétalisés continus, les métropoles parviennent non seulement à abaisser la température ambiante de quatre degrés lors des canicules, mais aussi à restaurer le cycle hydrologique naturel sans saturer les réseaux d'égouts pluviaux.",
    questions: [
      {
        id: "tl3-q1",
        questionType: "mcq",
        prompt:
          "Que reproche le conférencier aux mesures de verdissement traditionnelles ?",
        options: [
          "Elles coûtent trop cher aux propriétaires d'immeubles.",
          "Elles restent superficielles lorsqu'elles se bornent à planter des arbres isolés sans transformer l'infrastructure.",
          "Elles réduisent excessivement la température en hiver.",
          "Elles attirent trop d'insectes dans les zones commerciales.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Le professeur qualifie ces mesures d'« approches cosmétiques qui se limitent à planter quelques arbres isolés ».",
        explanationFa:
          "استاد دانشگاه اقدامات سنتی را «سطحی و نمایشی» (approches cosmétiques) می‌داند که صرفاً به کاشت چند درخت پراکنده بسنده می‌کنند.",
      },
      {
        id: "tl3-q2",
        questionType: "mcq",
        prompt:
          "Outre la baisse de température lors des canicules, quel autre bénéfice majeur apporte la perméabilisation des sols ?",
        options: [
          "Elle accélère la circulation automobile aux heures de pointe.",
          "Elle rétablit l'infiltration naturelle de l'eau et évite la surcharge des égouts pluviaux.",
          "Elle élimine totalement le besoin d'entretien des parcs municipaux.",
          "Elle permet de construire des gratte-ciels plus hauts.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Elle permet de « restaurer le cycle hydrologique naturel sans saturer les réseaux d'égouts pluviaux ».",
        explanationFa:
          "نفوذپذیر کردن سطح زمین باعث احیای چرخه طبیعی آب و جلوگیری از سرریز شدن شبکه فاضلاب بارانی شهری می‌شود.",
      },
    ],
  },
  {
    id: "tef-list-t1-s1",
    skill: "listening",
    taskId: "1",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Orale — Section 1 (A2/B1)",
    taskTitle: "Dialogues illustrés, Messages vocaux & Annonces publiques",
    faTaskTitle: "درک شنیداری مکالمات روزمره، پیام‌های تلفنی و اطلاعیه‌های عمومی",
    subjectTitle: "Nouveau tarif réduit pour le covoiturage métropolitain",
    faSubjectTitle: "تخفیف عوارض بزرگراه برای خودروهای اشتراکی",
    recommendedMinutes: 8,
    levelBadge: "NCLC 6–7",
    audioDurationSeconds: 40,
    audioSpeakers: "Annonce du Ministère des Transports",
    audioScript:
      "Attention à tous les automobilistes empruntant le pont à péage de l'autoroute 25 : à compter du premier novembre, les véhicules transportant au moins trois passagers aux heures de pointe bénéficieront de la gratuité complète du péage, à condition d'être munis d'un transpondeur électronique enregistré sur notre portail web.",
    questions: [
      {
        id: "tel1-q1",
        questionType: "mcq",
        prompt:
          "À quelle condition un véhicule peut-il traverser le pont gratuitement aux heures de pointe ?",
        options: [
          "Avoir au moins trois personnes à bord et posséder un transpondeur enregistré.",
          "Payer un abonnement mensuel en espèces au guichet.",
          "Circuler uniquement le dimanche après-midi.",
          "Conduire une camionnette commerciale.",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "L'annonce exige au moins trois passagers aux heures de pointe ET un transpondeur électronique enregistré.",
        explanationFa:
          "طبق اطلاعیه، دو شرط هم‌زمان لازم است: داشتن حداقل ۳ سرنشین در ساعات اوج ترافیک و داشتن تگ الکترونیکی (transpondeur) ثبت‌شده در سایت.",
      },
    ],
  },
  {
    id: "tef-list-t2-s1",
    skill: "listening",
    taskId: "2",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Orale — Section 2 (B1/B2)",
    taskTitle: "Sondages radio, Micro-trottoirs & Chroniques",
    faTaskTitle: "درک شنیداری نظرسنجی‌های خیابانی (Micro-trottoir) و برنامه‌های رادیویی",
    subjectTitle: "Micro-trottoir : Que pensez-vous de la semaine de travail de quatre jours ?",
    faSubjectTitle: "نظرسنجی رادیویی درباره هفته کاری چهارروزه",
    recommendedMinutes: 10,
    levelBadge: "NCLC 7–8",
    audioDurationSeconds: 48,
    audioSpeakers: "Animateur radio & Deux citoyens interrogés (Marc et Sophie)",
    audioScript:
      "Animateur : Nous avons demandé aux passants ce qu'ils pensent de la semaine de quatre jours sans baisse de salaire. Écoutons Marc, puis Sophie. Marc : Franchement, j'y suis très favorable ! Dans mon cabinet comptable, nous l'avons testée cet été : non seulement notre productivité est restée intacte, mais j'ai enfin pu consacrer mon vendredi à mes enfants. Sophie : Moi, je reste sceptique. Je gère une boulangerie artisanale et si mes employés travaillent quatre jours, je dois embaucher du personnel supplémentaire que ma trésorerie ne me permet pas de payer.",
    questions: [
      {
        id: "tel2-q1",
        questionType: "mcq",
        prompt:
          "Quel bilan Marc tire-t-il de l'expérience menée dans son cabinet comptable ?",
        options: [
          "Le chiffre d'affaires a chuté malgré la motivation des employés.",
          "L'efficacité au travail s'est maintenue tout en offrant un meilleur équilibre familial.",
          "Les clients se sont plaints de la fermeture du bureau le vendredi.",
          "Son salaire a été réduit de vingt pour cent.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Marc indique que la productivité est restée intacte et qu'il a pu consacrer son vendredi à ses enfants.",
        explanationFa:
          "مارک می‌گوید بهره‌وری شرکت بدون افت باقی ماند و در عین حال توانست روزهای جمعه را در کنار فرزندانش بگذراند.",
      },
      {
        id: "tel2-q2",
        questionType: "mcq",
        prompt:
          "Pourquoi Sophie exprime-t-elle des réserves face à cette mesure ?",
        options: [
          "Elle estime que ses employés manquent d'expérience.",
          "Son commerce de proximité n'a pas les moyens financiers de recruter pour compenser les heures réduites.",
          "Elle préfère fermer sa boulangerie trois jours par semaine.",
          "Elle trouve que quatre jours de travail sont encore trop longs.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "Sophie explique qu'en tant que gérante de boulangerie, elle devrait embaucher du personnel supplémentaire que sa trésorerie ne permet pas de payer.",
        explanationFa:
          "سوفی که مدیر یک نانوایی است می‌گوید کاهش روزهای کاری نیازمند استخدام نیروی جدید است که بودجه کسب‌وکار کوچک او توان پرداختش را ندارد.",
      },
    ],
  },
  {
    id: "tef-list-t3-s1",
    skill: "listening",
    taskId: "3",
    exam: "TEF",
    taskBadge: "TEF Canada • Compréhension Orale — Section 3 (B2/C1)",
    taskTitle: "Interviews approfondies, Reportages & Phrases rapides",
    faTaskTitle: "درک شنیداری مصاحبه‌های تحلیلی، گزارش‌های تخصصی و تشخیص ظرافت‌های معنایی",
    subjectTitle: "Entretien avec un économiste sur l'agriculture urbaine verticale",
    faSubjectTitle: "مصاحبه تحلیلی با یک اقتصاددان درباره کشاورزی عمودی شهری در کانادا",
    recommendedMinutes: 12,
    levelBadge: "NCLC 9–10",
    audioDurationSeconds: 56,
    audioSpeakers: "Journaliste & Dr. Renaud (Agroéconomiste)",
    audioScript:
      "Journaliste : Docteur Renaud, les fermes verticales installées dans d'anciens entrepôts montréalais promettent des récoltes de fraises et de laitues douze mois par an. Est-ce la panacée pour l'autonomie alimentaire du Canada ? Dr. Renaud : Il faut se garder de tout triomphalisme. Certes, ces installations réduisent de quatre-vingt-dix pour cent la consommation d'eau et suppriment les pesticides ainsi que le transport routier hivernal depuis la Californie. Néanmoins, l'éclairage artificiel par diodes électroluminescentes et le chauffage engloutissent d'énormes quantités d'électricité, ce qui limite pour l'instant la rentabilité aux cultures à rotation rapide et à forte valeur ajoutée, au détriment des céréales de base.",
    questions: [
      {
        id: "tel3-q1",
        questionType: "mcq",
        prompt:
          "Selon le docteur Renaud, quel est l'un des atouts écologiques avérés des fermes verticales ?",
        options: [
          "Elles fonctionnent sans aucune source d'électricité en hiver.",
          "Elles permettent d'économiser 90 % d'eau et d'éviter l'importation routière hivernale.",
          "Elles produisent principalement du blé et du maïs à bas coût.",
          "Elles coûtent dix fois moins cher à construire qu'une serre traditionnelle.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "L'expert mentionne qu'elles réduisent de 90 % la consommation d'eau, suppriment les pesticides et évitent le transport routier hivernal.",
        explanationFa:
          "دکتر رنو تایید می‌کند که مزارع عمودی مصرف آب را ۹۰٪ کاهش داده، سموم دفع آفات را حذف کرده و نیاز به واردات جاده‌ای در زمستان را از بین می‌برند.",
      },
      {
        id: "tel3-q2",
        questionType: "mcq",
        prompt:
          "Quelle limite économique freine aujourd'hui la généralisation de ce modèle agricole ?",
        options: [
          "La pénurie d'entrepôts disponibles à Montréal.",
          "Le coût énergétique élevé de l'éclairage et du chauffage, qui restreint la rentabilité à certaines cultures.",
          "Le refus des consommateurs québécois d'acheter des fraises locales en hiver.",
          "L'interdiction municipale d'utiliser des lampes LED.",
        ],
        correctIdx: 1,
        explanationEnOrFr:
          "L'éclairage artificiel et le chauffage consomment beaucoup d'électricité, limitant la rentabilité aux cultures à rotation rapide (fraises, laitues) plutôt qu'aux céréales.",
        explanationFa:
          "مصرف بسیار بالای برق برای نورپردازی مصنوعی و گرمایش باعث شده که این روش فعلاً فقط برای محصولات پربازده و سریع‌الرشد (نه غلات پایه) مقرون‌به‌صرفه باشد.",
      },
    ],
  },

  // =========================================================================
  // 3. GRAMMAR & STRUCTURES (SL / GRAMMAR) — CELPIP, PTE, TCF, TEF
  // =========================================================================
  {
    id: "tcf-gram-t1-s1",
    skill: "grammar",
    taskId: "1",
    exam: "TCF",
    taskBadge: "TCF Canada • Structures de la langue (B2/C1)",
    taskTitle: "Subjonctif, Pronoms Relatifs Composés & Connecteurs",
    faTaskTitle: "تست‌های ساختار زبان TCF: وجه التزامی، ضمایر موصولی مرکب و حروف ربط",
    subjectTitle: "QCM Officiel — Structures Syntaxiques NCLC 7 à 10",
    faSubjectTitle: "مجموعه تست‌های استاندارد ساختار زبان فرانسه با درسنامه فارسی",
    recommendedMinutes: 10,
    levelBadge: "NCLC 8–10",
    questions: [
      {
        id: "tg1-q1",
        questionType: "gap_fill",
        prompt:
          "Bien qu'il ________ de nombreuses démarches administratives, son dossier n'a pas encore été validé.",
        grammarRuleTag: "Subjonctif Passé après 'Bien que'",
        options: ["a entrepris", "ait entrepris", "avait entrepris", "entreprendrait"],
        correctIdx: 1,
        explanationEnOrFr:
          "La locution concessive 'bien que' est toujours suivie du subjonctif. Comme l'action est antérieure, on emploie le subjonctif passé : 'ait entrepris'.",
        explanationFa:
          "حرف ربط «Bien que» (با وجود اینکه) همیشه وجه التزامی (Subjonctif) می‌طلبد. چون انجام اقدامات اداری در گذشته رخ داده، از Subjonctif passé («ait entrepris») استفاده می‌شود.",
      },
      {
        id: "tg1-q2",
        questionType: "gap_fill",
        prompt:
          "Voici la nouvelle réglementation municipale ________ tous les commerçants devront se conformer dès janvier.",
        grammarRuleTag: "Pronoms Relatifs Composés (se conformer à)",
        options: ["dont", "à laquelle", "pour laquelle", "sur laquelle"],
        correctIdx: 1,
        explanationEnOrFr:
          "On dit 'se conformer À une réglementation' (féminin singulier). Le pronom relatif composé correspondant est donc 'à laquelle'.",
        explanationFa:
          "فعل «se conformer à quelque chose» با حرف اضافه à می‌آید و چون «la réglementation» مفرد مونث است، ضمیر موصولی صحیح «à laquelle» می‌باشد.",
      },
      {
        id: "tg1-q3",
        questionType: "gap_fill",
        prompt:
          "Si le conseil d'administration avait approuvé le budget plus tôt, nous ________ lancer le recrutement dès le mois dernier.",
        grammarRuleTag: "Hypothèse Irréelle du Passé (Si + PQP -> Cond. Passé)",
        options: ["aurions pu", "avions pu", "pourrions", "pouvions"],
        correctIdx: 0,
        explanationEnOrFr:
          "Dans une hypothèse sur le passé (Si + plus-que-parfait), la proposition principale se conjugue au conditionnel passé ('aurions pu').",
        explanationFa:
          "در شرطی نوع سوم فرانسه (Si + Plus-que-parfait)، جواب شرط باید در زمان Conditionnel passé («aurions pu») بیاید.",
      },
      {
        id: "tg1-q4",
        questionType: "gap_fill",
        prompt:
          "Je doute fort que cette mesure ________ résoudre la crise du logement à court terme.",
        grammarRuleTag: "Subjonctif Présent après 'douter que'",
        options: ["peut", "puisse", "pourra", "pourrait"],
        correctIdx: 1,
        explanationEnOrFr:
          "Le verbe 'douter que' exprime l'incertitude et exige le subjonctif présent : 'puisse'.",
        explanationFa:
          "فعل «douter que» بیانگر تردید است و فعل بعد از آن باید در وجه التزامی حال (Subjonctif présent: «puisse») صرف شود.",
      },
    ],
  },
  {
    id: "tef-gram-t1-s1",
    skill: "grammar",
    taskId: "1",
    exam: "TEF",
    taskBadge: "TEF Canada • Lexique & Structure",
    taskTitle: "Concordance des Temps & Précision Lexicale",
    faTaskTitle: "تطابق زمان‌ها، حروف اضافه و واژگان رسمی در TEF",
    subjectTitle: "Maîtrise du discours indirect et des prépositions",
    faSubjectTitle: "نقل قول غیرمستقیم و حروف اضافه افعال فرانسوی",
    recommendedMinutes: 10,
    levelBadge: "NCLC 8+",
    questions: [
      {
        id: "teg1-q1",
        questionType: "gap_fill",
        prompt:
          "Le directeur a annoncé hier que l'entreprise ________ une nouvelle succursale à Québec le mois suivant.",
        grammarRuleTag: "Discours Indirect au Passé",
        options: ["ouvrira", "ouvrirait", "ouvre", "ait ouvert"],
        correctIdx: 1,
        explanationEnOrFr:
          "Lorsque le verbe introducteur est au passé ('a annoncé'), le futur simple devient le conditionnel présent ('ouvrirait' — futur dans le passé).",
        explanationFa:
          "در نقل قول غیرمستقیم وقتی فعل پایه در زمان گذشته است («a annoncé»)، زمان آینده ساده به Conditionnel présent («ouvrirait») تبدیل می‌شود.",
      },
      {
        id: "teg1-q2",
        questionType: "gap_fill",
        prompt:
          "Les citoyens se sont vivement opposés ________ la démolition de cet édifice patrimonial.",
        grammarRuleTag: "Préposition Verbale (s'opposer à)",
        options: ["de", "à", "contre", "pour"],
        correctIdx: 1,
        explanationEnOrFr:
          "Le verbe pronominal 's'opposer' se construit toujours avec la préposition 'à' (s'opposer à quelque chose).",
        explanationFa:
          "در زبان فرانسه فعل «s'opposer» برخلاف تصور رایج با contre نمی‌آید، بلکه همیشه با حرف اضافه «à» به کار می‌رود.",
      },
    ],
  },
  {
    id: "celpip-gram-t1-s1",
    skill: "grammar",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP / PTE • CLB 9+ Grammar & Syntax",
    taskTitle: "Inversion, Subjunctive & Advanced Discourse Markers",
    faTaskTitle: "ساختارهای گرامری نمره بالا (CLB 9-12) برای رایتینگ و اسپیکینگ",
    subjectTitle: "High-Scoring Syntactic Structures & Prepositions",
    faSubjectTitle: "وارونگی فعل، وجه التزامی انگلیسی و حروف ربط پیشرفته",
    recommendedMinutes: 10,
    levelBadge: "CLB 9–12",
    questions: [
      {
        id: "cg1-q1",
        questionType: "gap_fill",
        prompt:
          "Not only ________ the new software reduce processing delays, but it also enhanced data encryption.",
        grammarRuleTag: "Negative Inversion ('Not only did...')",
        options: ["it did", "did", "has", "was"],
        correctIdx: 1,
        explanationEnOrFr:
          "When a sentence begins with 'Not only', the auxiliary verb must invert before the subject: 'Not only did the new software reduce...'.",
        explanationFa:
          "وقتی جمله در انگلیسی با «Not only» شروع می‌شود، ساختار سوالی/وارونه (Inversion) می‌گیرد و فعل کمکی «did» قبل از فاعل می‌آید.",
      },
      {
        id: "cg1-q2",
        questionType: "gap_fill",
        prompt:
          "The safety committee insisted that every contractor ________ protective headgear inside the construction zone.",
        grammarRuleTag: "Mandative Subjunctive ('insist that + base verb')",
        options: ["wears", "wear", "wore", "wearing"],
        correctIdx: 1,
        explanationEnOrFr:
          "After verbs of demand or recommendation ('insist / recommend / demand that'), use the bare infinitive (subjunctive 'wear') even for third-person singular.",
        explanationFa:
          "بعد از افعال تاکیدی و پیشنهادی رسمی مثل «insist that / recommend that»، فعل بدون s سوم شخص و به صورت ریشه ساده («wear») می‌آید.",
      },
      {
        id: "cg1-q3",
        questionType: "gap_fill",
        prompt:
          "Had the municipality invested in flood barriers earlier, the downtown merchants ________ such severe financial losses.",
        grammarRuleTag: "Inverted Third Conditional ('Had + S + V3')",
        options: [
          "would not have suffered",
          "will not suffer",
          "did not suffer",
          "would not suffer",
        ],
        correctIdx: 0,
        explanationEnOrFr:
          "'Had the municipality invested...' is an inverted third conditional (If they had invested), requiring 'would not have suffered' in the main clause.",
        explanationFa:
          "ساختار «Had the municipality invested» شکل وارونه و سطح بالای شرطی نوع سوم (If they had invested) است که در بخش دوم نیاز به «would not have suffered» دارد.",
      },
      {
        id: "cg1-q4",
        questionType: "gap_fill",
        prompt:
          "All department heads must comply ________ the updated cybersecurity protocol by Friday.",
        grammarRuleTag: "Verb + Preposition Collocation",
        options: ["to", "with", "for", "at"],
        correctIdx: 1,
        explanationEnOrFr:
          "The verb 'comply' always takes the preposition 'with' (comply with a rule/protocol).",
        explanationFa:
          "فعل «comply» (پیروی کردن از قانون/مقررات) همیشه با حرف اضافه «with» همراه می‌شود.",
      },
    ],
  },
  {
    id: "pte-gram-t1-s1",
    skill: "grammar",
    taskId: "1",
    exam: "PTE Core",
    taskBadge: "PTE Core • Collocations & Precision",
    taskTitle: "Academic & Workplace Collocations",
    faTaskTitle: "هم‌نشینی واژگان (Collocations) و حروف اضافه کلیدی در PTE Core",
    subjectTitle: "High-Frequency PTE Cloze & Grammar Patterns",
    faSubjectTitle: "تست‌های پرتکرار گرامر و واژگان PTE Core",
    recommendedMinutes: 8,
    levelBadge: "CLB 9+",
    questions: [
      {
        id: "pg1-q1",
        questionType: "gap_fill",
        prompt:
          "A growing body of empirical evidence suggests a strong correlation ________ regular physical activity and cognitive longevity.",
        grammarRuleTag: "Noun + Preposition ('correlation between A and B')",
        options: ["among", "between", "with", "into"],
        correctIdx: 1,
        explanationEnOrFr:
          "Use 'correlation between X and Y' when linking two specific variables.",
        explanationFa:
          "واژه «correlation» وقتی بین دو متغیر به کار می‌رود همیشه با حرف اضافه «between ... and ...» می‌آید.",
      },
      {
        id: "pg1-q2",
        questionType: "gap_fill",
        prompt:
          "Neither the regional manager nor the senior supervisors ________ notified about the schedule change.",
        grammarRuleTag: "Subject-Verb Agreement with 'Neither... nor'",
        options: ["was", "were", "has", "is"],
        correctIdx: 1,
        explanationEnOrFr:
          "With 'Neither A nor B', the verb agrees with the closer subject ('supervisors' -> plural 'were').",
        explanationFa:
          "در ساختار «Neither A nor B»، فعل با فاعل نزدیک‌تر («the senior supervisors» که جمع است) مطابقت می‌کند، بنابراین «were» صحیح است.",
      },
    ],
  },
];

export function getSetsBySkillAndExam(
  skill: ComprehensionSkill,
  exam?: ExamType
): ComprehensionSubjectSet[] {
  const bySkill = COMPREHENSION_SETS_BANK.filter((s) => s.skill === skill);
  if (!exam) return bySkill;
  const exact = bySkill.filter((s) => s.exam === exam);
  if (exact.length > 0) return exact;
  const isFrench = exam === "TCF" || exam === "TEF";
  return bySkill.filter((s) =>
    isFrench ? s.exam === "TCF" || s.exam === "TEF" : s.exam === "CELPIP" || s.exam === "PTE Core"
  );
}

export function getComprehensionSetById(
  skill: ComprehensionSkill,
  subjectId: string,
  exam?: ExamType
): ComprehensionSubjectSet {
  const exact = COMPREHENSION_SETS_BANK.find(
    (s) => s.id === subjectId && s.skill === skill
  );
  if (exact) return exact;
  const fallbackList = getSetsBySkillAndExam(skill, exam);
  return fallbackList[0] || COMPREHENSION_SETS_BANK[0];
}

export function getReadingSetByPart(
  partId: string,
  exam?: ExamType
): ComprehensionSubjectSet {
  const readingSets = COMPREHENSION_SETS_BANK.filter(
    (s) => s.skill === "reading"
  );
  if (exam) {
    const exactMatch = readingSets.find(
      (s) => s.exam === exam && s.taskId === partId
    );
    if (exactMatch) return exactMatch;
  }
  const partMatch = readingSets.find((s) => s.taskId === partId);
  if (partMatch) return partMatch;
  const examFallback = exam
    ? readingSets.find((s) => s.exam === exam)
    : undefined;
  return examFallback || readingSets[0] || COMPREHENSION_SETS_BANK[0];
}


