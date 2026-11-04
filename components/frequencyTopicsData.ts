export type PracticeStatus =
  | "none"
  | "practiced"
  | "needs_practice"
  | "in_progress"
  | "important"
  | "skipped";

export type StructureType = "inviter" | "repondre" | "raconter" | "formel";

export type TopicCategory =
  | "Housing"
  | "Work"
  | "Sports"
  | "Travel & Holidays"
  | "Celebrations"
  | "Education"
  | "Shopping/Services";

export interface FrequencyTopic {
  id: string;
  examGroup: "EN" | "FR";
  title: string;
  promptText: string;
  translationFa: string;
  translationEn: string;
  frequency: number;
  monthsAgo: number;
  structure: StructureType;
  ambiguityLevel: number; // 1 to 8
  category: TopicCategory;
  semanticTags: string[];
  similarToId?: string;
  similarityScore?: number; // 20 to 98
}

export const PRACTICE_STATUS_META: Record<
  PracticeStatus,
  { label: string; shortBadge: string; badgeClass: string }
> = {
  none: {
    label: "⬜ بدون علامت",
    shortBadge: "⬜",
    badgeClass:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  practiced: {
    label: "✅ تمرین شده",
    shortBadge: "✅ تمرین شده",
    badgeClass:
      "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
  },
  needs_practice: {
    label: "📝 نیاز به تمرین",
    shortBadge: "📝 نیاز به تمرین",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
  },
  in_progress: {
    label: "🔄 در حال تمرین",
    shortBadge: "🔄 در حال تمرین",
    badgeClass:
      "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800",
  },
  important: {
    label: "⭐ مهم",
    shortBadge: "⭐ مهم",
    badgeClass:
      "bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800",
  },
  skipped: {
    label: "❌ رد شده",
    shortBadge: "❌ رد شده",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800",
  },
};

export const HIGH_FREQUENCY_TOPICS: FrequencyTopic[] = [
  // =========================================================================
  // FRENCH (TCF / TEF) HIGH-FREQUENCY TOPICS
  // =========================================================================
  {
    id: "tcf-t1-anniversaire-surprise",
    examGroup: "FR",
    title: "Inviter à un anniversaire surprise",
    promptText:
      "Vous organisez une fête d'anniversaire surprise pour votre meilleur(e) ami(e). Vous écrivez un message à vos amis communs pour les inviter. Vous indiquez la date, le lieu, l'heure et ce que chacun doit apporter (60 à 120 mots).",
    translationFa:
      "شما در حال برگزاری یک جشن تولد سورپرایز برای بهترین دوست خود هستید. پیامی به دوستان مشترک خود بنویسید و آن‌ها را دعوت کنید. تاریخ، مکان، ساعت و آنچه هر کس باید بیاورد را مشخص کنید.",
    translationEn:
      "You are organizing a surprise birthday party for your best friend. Write a message to your mutual friends to invite them. Mention the date, location, time, and what each person should bring.",
    frequency: 28,
    monthsAgo: 1,
    structure: "inviter",
    ambiguityLevel: 2,
    category: "Celebrations",
    semanticTags: [
      "party",
      "birthday",
      "celebration",
      "gift",
      "friends",
      "fête",
      "cadeau",
      "جشن",
      "تولد",
      "دعوت",
    ],
  },
  {
    id: "tcf-t1-anniversaire-restaurant",
    examGroup: "FR",
    title: "Anniversaire au restaurant",
    promptText:
      "Vous souhaitez fêter votre anniversaire dans un nouveau restaurant en ville. Écrivez un courriel à vos amis pour les inviter, décrire le type de cuisine proposé et leur expliquer comment s'y rendre.",
    translationFa:
      "شما می‌خواهید تولد خود را در یک رستوران جدید در شهر جشن بگیرید. ایمیلی به دوستانتان بنویسید، آن‌ها را دعوت کنید، نوع غذای رستوران را توصیف کنید و نحوه رسیدن به آنجا را توضیح دهید.",
    translationEn:
      "You want to celebrate your birthday at a new restaurant in town. Write an email to your friends to invite them, describe the type of cuisine offered, and explain how to get there.",
    frequency: 26,
    monthsAgo: 1,
    structure: "inviter",
    ambiguityLevel: 2,
    category: "Celebrations",
    semanticTags: [
      "restaurant",
      "dinner",
      "birthday",
      "food",
      "invitation",
      "رستوران",
      "شام",
      "تولد",
    ],
    similarToId: "tcf-t1-anniversaire-surprise",
    similarityScore: 84,
  },
  {
    id: "tcf-t1-weekend-entre-amis",
    examGroup: "FR",
    title: "Week-end entre amis à la montagne / mer",
    promptText:
      "Vous préparez un week-end à la montagne avec quelques amis. Envoyez un message pour proposer ce projet, préciser le moyen de transport, le logement choisi et les activités prévues sur place.",
    translationFa:
      "شما در حال تدارک یک آخر هفته در کوهستان با چند نفر از دوستانتان هستید. پیامی بفرستید و این برنامه را پیشنهاد دهید، وسیله نقلیه، محل اقامت و فعالیت‌های برنامه‌ریزی‌شده را مشخص کنید.",
    translationEn:
      "You are planning a weekend in the mountains with a few friends. Send a message to propose this trip, specifying the mode of transport, chosen accommodation, and planned activities.",
    frequency: 24,
    monthsAgo: 2,
    structure: "inviter",
    ambiguityLevel: 3,
    category: "Travel & Holidays",
    semanticTags: [
      "vacation",
      "trip",
      "weekend",
      "nature",
      "hiking",
      "voyage",
      "سفر",
      "تعطیلات",
      "کوهستان",
    ],
  },
  {
    id: "tcf-t1-pendaison-cremaillere",
    examGroup: "FR",
    title: "Pendaison de crémaillère (Nouvel appartement)",
    promptText:
      "Vous venez de déménager dans un nouvel appartement. Vous écrivez à vos proches pour leur décrire votre nouveau logement, votre quartier et les inviter à votre pendaison de crémaillère ce week-end.",
    translationFa:
      "شما به تازگی به یک آپارتمان جدید اسباب‌کشی کرده‌اید. به نزدیکان خود بنویسید، خانه و محله جدیدتان را توصیف کنید و آن‌ها را به جشن خانه‌نو در این آخر هفته دعوت کنید.",
    translationEn:
      "You have just moved into a new apartment. Write to your relatives to describe your new home and neighborhood, and invite them to your housewarming party this weekend.",
    frequency: 21,
    monthsAgo: 3,
    structure: "inviter",
    ambiguityLevel: 3,
    category: "Housing",
    semanticTags: [
      "apartment",
      "moving",
      "housewarming",
      "home",
      "logement",
      "آپارتمان",
      "اسباب‌کشی",
    ],
  },
  {
    id: "tcf-t1-repondre-invitation-mariage",
    examGroup: "FR",
    title: "Répondre à une invitation de mariage",
    promptText:
      "Votre cousin(e) vous a invité(e) à son mariage le mois prochain. Vous lui répondez pour le/la féliciter, confirmer votre venue, demander des précisions sur l'hébergement et proposer votre aide pour l'organisation.",
    translationFa:
      "پسرعمو/دخترعموی شما، شما را به جشن عروسی خود در ماه آینده دعوت کرده است. به او پاسخ دهید، تبریک بگویید، حضور خود را تایید کنید، درباره محل اقامت سوال بپرسید و پیشنهاد کمک بدهید.",
    translationEn:
      "Your cousin invited you to their wedding next month. Reply to congratulate them, confirm your attendance, ask for details about accommodation, and offer help with the organization.",
    frequency: 19,
    monthsAgo: 4,
    structure: "repondre",
    ambiguityLevel: 4,
    category: "Celebrations",
    semanticTags: [
      "wedding",
      "marriage",
      "family",
      "congratulations",
      "عروسی",
      "تبریک",
      "خانواده",
    ],
  },
  {
    id: "tcf-t1-inscription-club-sport",
    examGroup: "FR",
    title: "Demande d'information à un club de sport",
    promptText:
      "Vous souhaitez vous inscrire dans un club sportif de votre quartier. Vous écrivez au responsable pour demander les horaires des cours, les tarifs d'abonnement et les documents nécessaires à l'inscription.",
    translationFa:
      "شما می‌خواهید در یک باشگاه ورزشی در محله خود ثبت‌نام کنید. به مسئول باشگاه بنویسید و درباره ساعات کلاس‌ها، هزینه اشتراک و مدارک لازم برای ثبت‌نام سوال کنید.",
    translationEn:
      "You want to join a sports club in your neighborhood. Write to the manager to ask about class schedules, membership fees, and required registration documents.",
    frequency: 17,
    monthsAgo: 6,
    structure: "formel",
    ambiguityLevel: 3,
    category: "Sports",
    semanticTags: [
      "gym",
      "fitness",
      "sport",
      "membership",
      "price",
      "ورزش",
      "باشگاه",
      "ثبت‌نام",
    ],
  },
  {
    id: "tcf-t1-raconter-vacances",
    examGroup: "FR",
    title: "Raconter ses dernières vacances à un ami",
    promptText:
      "Vous rentrez d'un séjour touristique exceptionnel. Écrivez un message à un(e) ami(e) pour lui raconter votre voyage, les lieux visités, la gastronomie locale et une anecdote amusante.",
    translationFa:
      "شما از یک سفر تفریحی فوق‌العاده برگشته‌اید. پیامی به دوستتان بنویسید و درباره سفرتان، مکان‌های دیدنی، غذاهای محلی و یک خاطره جالب تعریف کنید.",
    translationEn:
      "You have just returned from an exceptional vacation. Write a message to a friend recounting your trip, the places visited, local food, and a funny anecdote.",
    frequency: 15,
    monthsAgo: 8,
    structure: "raconter",
    ambiguityLevel: 4,
    category: "Travel & Holidays",
    semanticTags: [
      "holiday",
      "story",
      "memories",
      "tourism",
      "خاطره",
      "سفر",
      "گردشگری",
    ],
    similarToId: "tcf-t1-weekend-entre-amis",
    similarityScore: 76,
  },
  {
    id: "tcf-t1-cours-de-langue",
    examGroup: "FR",
    title: "Proposer de suivre un cours de langue ensemble",
    promptText:
      "Vous avez trouvé une formation intensif de langue étrangère dans un centre culturel. Écrivez à votre collègue pour lui présenter ce programme et le/la convaincre de s'y inscrire avec vous.",
    translationFa:
      "شما یک دوره فشرده زبان خارجی در یک مرکز فرهنگی پیدا کرده‌اید. به همکارتان بنویسید، این دوره را معرفی کنید و او را متقاعد کنید که با شما ثبت‌نام کند.",
    translationEn:
      "You found an intensive foreign language course at a cultural center. Write to your colleague to present this program and convince them to enroll with you.",
    frequency: 13,
    monthsAgo: 14,
    structure: "inviter",
    ambiguityLevel: 5,
    category: "Education",
    semanticTags: [
      "course",
      "school",
      "learning",
      "language",
      "آموزش",
      "کلاس زبان",
      "همکار",
    ],
  },

  // =========================================================================
  // ENGLISH (CELPIP / PTE CORE) HIGH-FREQUENCY TOPICS
  // =========================================================================
  {
    id: "celpip-t1-heating-malfunction",
    examGroup: "EN",
    title: "Malfunctioning Apartment Heating System",
    promptText:
      "You recently moved into a new apartment building, and for the past two weeks, the heating system in your unit has been malfunctioning—dropping to uncomfortable temperatures overnight despite multiple phone calls to the front desk. Write an email to the building property manager (150–200 words) describing the problem, mentioning your previous attempts to resolve it, and proposing a clear timeline for repair.",
    translationFa:
      "شما به تازگی به یک ساختمان آپارتمانی جدید نقل مکان کرده‌اید و طی دو هفته گذشته، سیستم گرمایشی واحد شما دچار نقص فنی شده است. ایمیلی به مدیر ساختمان بنویسید، مشکل و تاثیر آن بر زندگی روزمره را شرح دهید، به تماس‌های قبلی با پذیرش اشاره کنید و یک مهلت مشخص برای تعمیر تعیین نمایید.",
    translationEn:
      "Formal complaint email to property management regarding an unresolved two-week heating failure in your apartment unit, requesting immediate HVAC repair or temporary heaters.",
    frequency: 29,
    monthsAgo: 1,
    structure: "formel",
    ambiguityLevel: 2,
    category: "Housing",
    semanticTags: [
      "landlord",
      "tenant",
      "heating",
      "repair",
      "maintenance",
      "complaint",
      "گرمایش",
      "تعمیر",
      "شکایت",
      "آپارتمان",
    ],
  },
  {
    id: "celpip-t1-noisy-construction",
    examGroup: "EN",
    title: "Early-Morning Construction Noise Complaint",
    promptText:
      "A construction crew working on the street right outside your apartment building has been starting heavy machinery at 5:30 AM every morning, violating municipal noise bylaws. Write an email to the City Bylaw Officer explaining the situation, describing how the noise affects your household and remote work, and requesting an official inspection.",
    translationFa:
      "یک گروه ساختمانی در خیابان روبروی آپارتمان شما هر روز ساعت ۵:۳۰ صبح با ماشین‌آلات سنگین شروع به کار می‌کنند که خلاف قوانین صوتی شهرداری است. ایمیلی به مامور شهرداری بنویسید، وضعیت و تاثیر آن بر خواب و کار از خانه را توضیح دهید و درخواست بازرسی رسمی کنید.",
    translationEn:
      "Formal email to a municipal bylaw officer reporting unlawful early-morning construction noise and requesting enforcement of city quiet hours.",
    frequency: 25,
    monthsAgo: 1,
    structure: "formel",
    ambiguityLevel: 3,
    category: "Housing",
    semanticTags: [
      "noise",
      "bylaw",
      "city",
      "sleep",
      "construction",
      "آلودگی صوتی",
      "شهرداری",
      "ساختمان",
    ],
    similarToId: "celpip-t1-heating-malfunction",
    similarityScore: 82,
  },
  {
    id: "celpip-t1-defective-online-order",
    examGroup: "EN",
    title: "Defective Laptop Delivered from Online Store",
    promptText:
      "Last week you ordered a laptop online for an important work presentation, but when the package arrived yesterday, the screen was cracked and the charger was missing. Write an email to Customer Support providing your order details, explaining the urgency of your situation, and stating whether you want an express replacement or a full refund.",
    translationFa:
      "هفته گذشته یک لپ‌تاپ برای یک ارائه کاری مهم به صورت آنلاین سفارش دادید، اما وقتی بسته دیروز رسید، صفحه نمایش شکسته بود و شارژر نداشت. ایمیلی به پشتیبانی مشتریان بنویسید، جزئیات سفارش و فوریت موضوع را شرح دهید و درخواست تعویض فوری یا بازپرداخت کامل وجه نمایید.",
    translationEn:
      "Customer service complaint regarding a damaged electronic delivery, requesting expedited replacement before a work deadline.",
    frequency: 23,
    monthsAgo: 2,
    structure: "formel",
    ambiguityLevel: 2,
    category: "Shopping/Services",
    semanticTags: [
      "refund",
      "replacement",
      "damaged",
      "customer service",
      "delivery",
      "خرید آنلاین",
      "مرجوعی",
      "خرابی کالا",
    ],
  },
  {
    id: "celpip-t1-remote-work-request",
    examGroup: "EN",
    title: "Requesting a Temporary Remote Work Arrangement",
    promptText:
      "Due to a minor knee injury, you will not be able to commute to the office for the next three weeks. Write an email to your department manager explaining your medical situation, outlining how you will fulfill all your daily responsibilities from home, and proposing how you will stay connected with the team.",
    translationFa:
      "به دلیل آسیب‌دیدگی جزئی زانو، تا سه هفته آینده قادر به رفت‌وآمد به محل کار نیستید. ایمیلی به مدیر بخش خود بنویسید، وضعیت پزشکی خود را توضیح دهید، نحوه انجام کامل وظایف روزانه از خانه را تشریح کنید و راهکار ارتباط مستمر با تیم را پیشنهاد دهید.",
    translationEn:
      "Semi-formal workplace email to a supervisor requesting a three-week work-from-home accommodation following a minor injury.",
    frequency: 21,
    monthsAgo: 3,
    structure: "formel",
    ambiguityLevel: 3,
    category: "Work",
    semanticTags: [
      "manager",
      "office",
      "work from home",
      "telecommute",
      "injury",
      "دورکاری",
      "مرخصی",
      "محیط کار",
    ],
  },
  {
    id: "celpip-t1-lost-airline-luggage",
    examGroup: "EN",
    title: "Lost Suitcase on International Flight",
    promptText:
      "You arrived at your destination yesterday after a direct flight, but your checked suitcase did not arrive at the baggage claim carousel. Write an email to the airline's Baggage Claims Department describing your luggage and its essential contents, providing your flight and tracking numbers, and requesting reimbursement for emergency clothing purchases.",
    translationFa:
      "شما دیروز پس از یک پرواز مستقیم به مقصد رسیدید، اما چمدان تحویلی شما در بخش تحویل بار نرسید. ایمیلی به بخش مفقودی بار ایرلاین بنویسید، مشخصات ظاهری چمدان و محتویات ضروری آن، شماره پرواز و کد رهگیری را ذکر کنید و درخواست جبران هزینه خرید لباس‌های ضروری نمایید.",
    translationEn:
      "Formal claim email to an airline regarding delayed/lost baggage and interim expense reimbursement.",
    frequency: 19,
    monthsAgo: 5,
    structure: "formel",
    ambiguityLevel: 4,
    category: "Travel & Holidays",
    semanticTags: [
      "airport",
      "flight",
      "baggage",
      "compensation",
      "airline",
      "پرواز",
      "چمدان",
      "فرودگاه",
    ],
  },
  {
    id: "celpip-t1-colleague-farewell-dinner",
    examGroup: "EN",
    title: "Organizing a Farewell Dinner for a Retiring Colleague",
    promptText:
      "A senior colleague in your department is retiring at the end of the month after 15 years with the company. Write an email to your team members inviting them to a surprise farewell dinner, sharing details about the venue and menu, and asking for contributions toward a group gift.",
    translationFa:
      "یکی از همکاران باسابقه بخش شما پس از ۱۵ سال فعالیت در پایان ماه بازنشسته می‌شود. ایمیلی به اعضای تیم بنویسید و آن‌ها را به یک شام خداحافظی سورپرایز دعوت کنید، جزئیات رستوران و منو را بگویید و برای تهیه هدیه گروهی هماهنگی کنید.",
    translationEn:
      "Semi-formal invitation email to coworkers coordinating a retirement celebration dinner and group gift.",
    frequency: 17,
    monthsAgo: 6,
    structure: "inviter",
    ambiguityLevel: 2,
    category: "Celebrations",
    semanticTags: [
      "retirement",
      "coworker",
      "dinner",
      "gift",
      "party",
      "بازنشستگی",
      "شام",
      "همکار",
    ],
  },
  {
    id: "celpip-t1-community-fitness-class",
    examGroup: "EN",
    title: "Inquiring About Evening Swimming & Fitness Classes",
    promptText:
      "You want to join an evening swimming and fitness program at your local community recreation center. Write an email to the center coordinator asking about beginner class schedules, family membership discounts, and whether trial sessions are available before registering.",
    translationFa:
      "شما می‌خواهید در کلاس‌های عصرانه شنا و تناسب اندام در فرهنگسرا و مرکز ورزشی محله خود شرکت کنید. ایمیلی به هماهنگ‌کننده مرکز بنویسید و درباره برنامه کلاس‌های مقدماتی، تخفیف عضویت خانوادگی و امکان جلسه آزمایشی سوال بپرسید.",
    translationEn:
      "Semi-formal inquiry email to a community center coordinator regarding fitness schedules, pricing, and trial passes.",
    frequency: 15,
    monthsAgo: 10,
    structure: "repondre",
    ambiguityLevel: 3,
    category: "Sports",
    semanticTags: [
      "swimming",
      "gym",
      "recreation",
      "discount",
      "schedule",
      "شنا",
      "ورزش",
      "ثبت‌نام",
    ],
  },
  {
    id: "celpip-t1-university-extension-request",
    examGroup: "EN",
    title: "Requesting an Assignment Deadline Extension",
    promptText:
      "You are taking an evening professional certificate course at a local college, and an unexpected business trip will overlap with your final project submission date. Write an email to your professor explaining the conflict, showing the progress you have made on the project so far, and requesting a four-day extension.",
    translationFa:
      "شما در حال گذراندن یک دوره تخصصی عصرانه در کالج هستید و یک سفر کاری غیرمنتظره با تاریخ تحویل پروژه پایانی شما تداخل پیدا کرده است. ایمیلی به استاد خود بنویسید، علت تداخل را توضیح دهید، پیشرفت فعلی خود در پروژه را گزارش کنید و درخواست ۴ روز مهلت بیشتر نمایید.",
    translationEn:
      "Formal academic email to an instructor requesting a short deadline extension due to professional travel commitments.",
    frequency: 14,
    monthsAgo: 18,
    structure: "formel",
    ambiguityLevel: 5,
    category: "Education",
    semanticTags: [
      "professor",
      "college",
      "deadline",
      "assignment",
      "project",
      "دانشگاه",
      "استاد",
      "مهلت پروژه",
    ],
  },
];

