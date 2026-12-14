import type { ExamQuestion } from "@/lib/questionsRepo";

export interface CelpipTopicCategory {
  id: string;
  labelFa: string;
  labelEn: string;
  emoji: string;
  accentClass: string;
  keywords: RegExp[];
}

export function resolveCelpipCanonicalTask(skill: string, taskId: string): string {
  const normTask = (taskId || "").trim().toLowerCase().replace(/-/g, "_");
  if (/^celpip_[swrl]\d+$/.test(normTask)) return normTask;

  const num = normTask.replace(/\D/g, "") || "1";
  const s = (skill || "").trim().toLowerCase();
  if (s.startsWith("speak")) return `celpip_s${num}`;
  if (s.startsWith("writ")) return `celpip_w${num}`;
  if (s.startsWith("read")) return `celpip_r${num}`;
  if (s.startsWith("listen")) return `celpip_l${num}`;
  return normTask;
}

const GENERAL_CELPIP_CATEGORIES: CelpipTopicCategory[] = [
  {
    id: "social_relationships",
    labelFa: "روابط اجتماعی و حل اختلاف",
    labelEn: "Social Relationships & Conflict",
    emoji: "🤝",
    accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
    keywords: [
      /\b(friend|friends|roommate|partner|spouse|neighbour|neighbor|argument|conflict|relationship|dating|wedding|party|apologize|complaint)\b/i,
    ],
  },
  {
    id: "education_learning",
    labelFa: "تحصیل و یادگیری",
    labelEn: "Education & Learning",
    emoji: "🎓",
    accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
    keywords: [
      /\b(school|college|university|student|students|teacher|class|exam|study|course|reading|learn|language|graduation|library|project)\b/i,
    ],
  },
  {
    id: "work_career",
    labelFa: "کار و محیط شغلی",
    labelEn: "Work & Career",
    emoji: "💼",
    accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    keywords: [
      /\b(job|work|workplace|office|boss|manager|colleague|co-worker|business|career|employee|meeting|company|interview|client|shift)\b/i,
    ],
  },
  {
    id: "daily_independence",
    labelFa: "زندگی روزمره و استقلال",
    labelEn: "Daily Life & Independence",
    emoji: "🏠",
    accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    keywords: [
      /\b(home|house|apartment|rent|moving|cook|car|bus|transit|commute|shop|store|grocery|expense|budget|money|pet|phone|device)\b/i,
    ],
  },
  {
    id: "health_lifestyle",
    labelFa: "سلامت و سبک زندگی",
    labelEn: "Health & Lifestyle",
    emoji: "🌿",
    accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    keywords: [
      /\b(health|healthy|fitness|shape|exercise|sport|diet|food|sick|cold|sleep|stress|environment|nature|park|volunteer)\b/i,
    ],
  },
  {
    id: "planning_responsibility",
    labelFa: "انتخاب، برنامه‌ریزی و مسئولیت‌پذیری",
    labelEn: "Planning, Choices & Civic Life",
    emoji: "🧭",
    accentClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
    keywords: [
      /\b(plan|planning|trip|travel|vacation|decision|choose|choice|community|public|city|government|policy|survey|gift|vote)\b/i,
    ],
  },
];

export const CELPIP_TASK_CATEGORIES: Record<string, CelpipTopicCategory[]> = {
  celpip_s1: [
    {
      id: "social_relationships",
      labelFa: "روابط اجتماعی و حل اختلاف",
      labelEn: "Social Relationships & Conflict",
      emoji: "🤝",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(argument|roommate|make friends|making friends|shy|conversation|dating|propose|proposal|partner|relationship|neighbour|neighbor|unfair|disagreement)\b/i,
        /\b(group project partner|lazy|meeting people|start a relationship)\b/i,
      ],
    },
    {
      id: "education_learning",
      labelFa: "تحصیل و یادگیری",
      labelEn: "Education & Learning",
      emoji: "🎓",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(college|university|exam|study|math|grades|reading skills|classmate|learn|language|course|teacher|musical instrument|studying abroad)\b/i,
        /\b(local vs\.? out-of-town|summer course|drop out)\b/i,
      ],
    },
    {
      id: "work_career",
      labelFa: "کار و محیط شغلی",
      labelEn: "Work & Career",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(job|business|office|boss|co-worker|workplace|firm|venture|current events|lunch to work|summer job|first day|job opportunities|job application)\b/i,
        /\b(computer|eye strain|commuting without buying)\b/i,
      ],
    },
    {
      id: "daily_independence",
      labelFa: "زندگی روزمره و استقلال",
      labelEn: "Daily Life & Independence",
      emoji: "🏠",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(moving out|independent|living on his own|cook|simple meal|apartment|hostel|house|car|expenses|household|grocery|pet|internet device|grandma)\b/i,
        /\b(local shops|shopping|first car)\b/i,
      ],
    },
    {
      id: "health_lifestyle",
      labelFa: "سلامت و سبک زندگی",
      labelEn: "Health & Lifestyle",
      emoji: "🌿",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(shape|cold|sick|doctor|healthy|lifestyle|sports team|sport|volunteer|animal shelter|headache|drowsiness|staying positive|overcoming failure)\b/i,
      ],
    },
    {
      id: "planning_responsibility",
      labelFa: "انتخاب، برنامه‌ریزی و مسئولیت‌پذیری",
      labelEn: "Planning, Travel & Gifts",
      emoji: "🧭",
      accentClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
      keywords: [
        /\b(gift|birthday|valentine|anniversary theme|movie|travel|trip|airport|retirement country|vote|first vote|holiday)\b/i,
      ],
    },
  ],

  celpip_s2: [
    {
      id: "social_helping",
      labelFa: "روابط اجتماعی و کمک به دیگران",
      labelEn: "Relationships & Helping Others",
      emoji: "🤝",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(help|helped|helping|stranger|friend|kindness|rescued|trouble|meeting someone|admirable|conversation|child|influenced|laughed|laugh)\b/i,
        /\b(receiving help|lending a hand|assisting someone)\b/i,
      ],
    },
    {
      id: "education_growth",
      labelFa: "تحصیل، یادگیری و دستاوردها",
      labelEn: "Education, Learning & Milestones",
      emoji: "🎓",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(school|high school|class|teacher|college|learn|learned|learning|skill|speaking in front|presentation|accomplish|goal|won|winning|prize|program|workshop)\b/i,
      ],
    },
    {
      id: "work_challenges",
      labelFa: "کار، تیم و چالش‌های شغلی",
      labelEn: "Work, Teamwork & Challenges",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(work|workplace|job|team|careless|stole|credit|frustrating|burnout|failure|redoing|second time|project|letter or email|special letter)\b/i,
      ],
    },
    {
      id: "travel_nature",
      labelFa: "سفر، طبیعت و مکان‌های جدید",
      labelEn: "Travel, Nature & New Places",
      emoji: "🏔️",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(mountain|mountains|countryside|tourist|attraction|trip|travel|weather|environment|animal|visiting a place|first day visiting)\b/i,
      ],
    },
    {
      id: "daily_memories",
      labelFa: "زندگی روزمره، خانواده و خاطرات",
      labelEn: "Daily Life, Family & Memories",
      emoji: "🏡",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(childhood|family|food|dish|meal|home|repair|moving|lost|losing|purchase|regret|game|creating|technology|last day)\b/i,
      ],
    },
    {
      id: "decisions_change",
      labelFa: "انتخاب، تغییر و مسئولیت‌پذیری",
      labelEn: "Decisions, Change & Lifestyle",
      emoji: "🧭",
      accentClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
      keywords: [
        /\b(decision|change|lifestyle|unexpected|plans went|sudden change|energetic|first time|milestone)\b/i,
      ],
    },
  ],

  celpip_s3: [
    {
      id: "school_kids",
      labelFa: "مدرسه، کلاس درس و زمین بازی",
      labelEn: "School, Classroom & Playground",
      emoji: "🏫",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(classroom|school|playground|kindergarten|elementary|field day)\b/i,
      ],
    },
    {
      id: "work_public",
      labelFa: "محیط کار، کافه، هتل و فروشگاه",
      labelEn: "Workplace, Cafe, Hotel & Stores",
      emoji: "🏢",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(office|break room|construction|hotel|lobby|cafe|department store|sale|community center|kitchen prep)\b/i,
      ],
    },
    {
      id: "nature_outdoors",
      labelFa: "طبیعت، کمپینگ، مزرعه و ساحل",
      labelEn: "Nature, Camping, Farm & Beach",
      emoji: "🌲",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(farm|farmyard|barn|campsite|camping|lakeside|riverside|fishing|ocean|water sports|beach)\b/i,
      ],
    },
    {
      id: "events_entertainment",
      labelFa: "جشن، سیرک، شهربازی و نمایشگاه",
      labelEn: "Circus, Carnival, Aquarium & Fairs",
      emoji: "🎡",
      accentClass: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
      keywords: [
        /\b(carnival|circus|art fair|aquarium|orca|amusement park)\b/i,
      ],
    },
    {
      id: "home_family",
      labelFa: "خانه، آشپزخانه، مهمانی و اسباب‌کشی",
      labelEn: "Home, Kitchen, Gatherings & Moving",
      emoji: "🏡",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(baking|muffins|kitchen|moving house|yellow truck|thanksgiving|dinner gathering|family)\b/i,
      ],
    },
    {
      id: "traffic_sports",
      labelFa: "ترافیک، حمل‌ونقل و رویداد ورزشی",
      labelEn: "Traffic, Travel & Sports",
      emoji: "🚦",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(sports field|first-aid|soccer|airplane|cabin|street|chasing ball|intersection|accident|parking lot)\b/i,
      ],
    },
  ],

  celpip_s4: [
    {
      id: "school_kids",
      labelFa: "مدرسه، کلاس درس و زمین بازی",
      labelEn: "School, Classroom & Playground",
      emoji: "🏫",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(classroom|paper airplane|kindergarten|playground|school sports day)\b/i,
      ],
    },
    {
      id: "work_public",
      labelFa: "محیط کار، کافه، هتل و فروشگاه",
      labelEn: "Workplace, Cafe, Hotel & Stores",
      emoji: "🏢",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(office|break room|cafe|lunch rush|community kitchen|hotel|check-in|department store|construction)\b/i,
      ],
    },
    {
      id: "nature_outdoors",
      labelFa: "طبیعت، کمپینگ، مزرعه و ساحل",
      labelEn: "Nature, Camping, Farm & Beach",
      emoji: "🌲",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(farmyard|beach|wave|lakeside|fishing|wildlife|forest|camping|sunny park picnic)\b/i,
      ],
    },
    {
      id: "events_entertainment",
      labelFa: "جشن، سیرک، شهربازی و نمایشگاه",
      labelEn: "Circus, Carnival, Aquarium & Fairs",
      emoji: "🎡",
      accentClass: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
      keywords: [
        /\b(circus|amusement park|midway|craft fair|aquarium|orca|carnival)\b/i,
      ],
    },
    {
      id: "home_family",
      labelFa: "خانه، آشپزخانه، مهمانی و اسباب‌کشی",
      labelEn: "Home, Kitchen, Gatherings & Moving",
      emoji: "🏡",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(kitchen baking|moving truck|unloading|holiday feast|gathering|family)\b/i,
      ],
    },
    {
      id: "traffic_sports",
      labelFa: "ترافیک، حوادث و رویداد ورزشی",
      labelEn: "Traffic, Rescue & Sports",
      emoji: "🚦",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(fire rescue|soccer|parking lot|crosswalk|airplane|first-aid|crash scene|intersection)\b/i,
      ],
    },
  ],

  celpip_s5: [
    {
      id: "work_office",
      labelFa: "کار، دفتر و امور سازمانی",
      labelEn: "Work, Office & Business",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(office|company|boss|business|co-worker|colleague|staff|employee|team-building|advertising|job offer|uniform|gift cards|lease|break room)\b/i,
        /\b(smartphone|cellphones|guitar lesson|musical instruments|lunch options)\b/i,
      ],
    },
    {
      id: "home_tech",
      labelFa: "خانه، وسایل و فناوری",
      labelEn: "Home, Appliances & Tech",
      emoji: "🏠",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(home|house|relocating|renovation|patio|theatre|camera|printer|computer|desktop|laptop|security camera|humidifier|grill|barbecue|sensors|telephone|noise)\b/i,
      ],
    },
    {
      id: "events_gifts",
      labelFa: "مهمانی، هدیه و رویدادها",
      labelEn: "Events, Parties & Gifts",
      emoji: "🎁",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(birthday|bouquet|gift|farewell|anniversary|restaurant|dinner|sunglasses|beverage)\b/i,
      ],
    },
    {
      id: "leisure_travel",
      labelFa: "تفریح، سفر، ورزش و سرگرمی",
      labelEn: "Leisure, Travel & Sports",
      emoji: "✈️",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(camping|tent|hiking|winter sports|exercise|weekend|adventure|sporting event|vehicle|europe trip|beach|workshop)\b/i,
      ],
    },
    {
      id: "family_education",
      labelFa: "خانواده، کودکان و تحصیل",
      labelEn: "Family, Kids & Education",
      emoji: "👨‍👩‍👧",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(school|field trip|college|study|summer camp|playground|pet dog|children's club|niece|nephew)\b/i,
      ],
    },
  ],

  celpip_s6: [
    {
      id: "work_ethics",
      labelFa: "کار، همکاران و تعهدات شغلی",
      labelEn: "Workplace, Colleagues & Ethics",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(boss|co-worker|colleague|company|client|work|office|shift|firing|stealing|lunch break|picnic|tax favor|new hire|gift pool|skipping work|conference speech|uncle's job offer)\b/i,
      ],
    },
    {
      id: "family_conflicts",
      labelFa: "خانواده، همسر و روابط فامیلی",
      labelEn: "Family & Partner Conflicts",
      emoji: "👨‍👩‍👧",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(spouse|partner|parents|mother|daughter|son|child|sister|brother|cousin|aunt|grandparents|babysit|home-schooling|family|ipad)\b/i,
      ],
    },
    {
      id: "friends_social",
      labelFa: "روابط دوستانه، هم‌خانه و حل اختلاف",
      labelEn: "Friends, Roommates & Social",
      emoji: "🤝",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(roommate|snoring|mess|rent|newlyweds|teen|music festival|dinner|party|birthday|wedding|friend's|staying a year|staying over)\b/i,
      ],
    },
    {
      id: "schedule_priorities",
      labelFa: "تداخل برنامه‌ها و تصمیم‌گیری دشوار",
      labelEn: "Schedule Clashes & Priorities",
      emoji: "🗓️",
      accentClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
      keywords: [
        /\b(vs\.?|cruise|trip|expedition|graduation|exams|airport pickup|delayed|charity event|baseball|camping|extension|flight|vacation|christmas)\b/i,
      ],
    },
    {
      id: "consumer_daily",
      labelFa: "خرید، خدمات، همسایه و امور روزمره",
      labelEn: "Consumer, Housing & Daily Issues",
      emoji: "🧾",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(receipt|refund|moving truck|charges|overbooked|restaurant|shoes|barbecue|locked door|broken window|pool membership|soccer nationals|dropping course)\b/i,
      ],
    },
  ],

  celpip_s7: [
    {
      id: "education_parenting",
      labelFa: "تحصیل، مدرسه و تربیت فرزندان",
      labelEn: "Education, Schools & Parenting",
      emoji: "🎓",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(school|schools|college|university|student|students|teacher|teachers|handwriting|parenting|parents|children|kids|home-schooled|education|daycare|smartphones|physical education|sports)\b/i,
      ],
    },
    {
      id: "work_economy",
      labelFa: "کار، اقتصاد، مالیات و کسب‌وکار",
      labelEn: "Work, Economy & Taxes",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(work|working|retirement|ceo|bonuses|companies|corporations|taxes|wealth|wealthiest|rich|finance|success|working before|work hours|charity donations)\b/i,
      ],
    },
    {
      id: "tech_media",
      labelFa: "فناوری، شبکه‌های اجتماعی و اینترنت",
      labelEn: "Technology & Social Media",
      emoji: "💻",
      accentClass: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800",
      keywords: [
        /\b(social media|internet|wi-fi|online|computers|technology|cellphone|identity verification|fashion industry|english)\b/i,
      ],
    },
    {
      id: "health_environment",
      labelFa: "سلامت، تغذیه و محیط زیست",
      labelEn: "Health, Food & Environment",
      emoji: "🌿",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(sugar|junk food|food|convenience foods|smoking|perfumes|fragrances|environmental|solar energy|pet|mid-life crisis)\b/i,
      ],
    },
    {
      id: "society_law",
      labelFa: "جامعه، قانون، حقوق و شهروندی",
      labelEn: "Society, Law & Civic Policy",
      emoji: "⚖️",
      accentClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
      keywords: [
        /\b(government|canada|canadian|voting|law|police|juvenile|criminals|graffiti|artworks|holidays|transit|flights|cities|historical sites)\b/i,
      ],
    },
  ],

  celpip_s8: [
    {
      id: "furniture_home",
      labelFa: "مبلمان، دکوراسیون و اشیای خانه",
      labelEn: "Furniture, Decor & Home Items",
      emoji: "🛋️",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(furniture|chair|table|couch|bed|chandelier|rug|wallpaper|kitchen|house|building|clock|cup|mug|tea set|cafe decor)\b/i,
      ],
    },
    {
      id: "shopping_fashion",
      labelFa: "خرید، پوشاک، کفش و هدایا",
      labelEn: "Shopping, Fashion & Gifts",
      emoji: "🛍️",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(shoes|sweaters|hat|umbrella|watch|store|mall|painting|art exhibition|gift|takeout|kids' meal|phone|delivered)\b/i,
      ],
    },
    {
      id: "parks_events",
      labelFa: "پارک، خیابان، جشنواره و اجراها",
      labelEn: "Parks, Streets & Public Events",
      emoji: "🎪",
      accentClass: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
      keywords: [
        /\b(park|circus|parade|festival|street performers|protest|igloo|backyard|recreation centre|sport|roadside|strange man)\b/i,
      ],
    },
    {
      id: "animals_nature",
      labelFa: "حیوانات، طبیعت و ماجراجویی",
      labelEn: "Animals, Nature & Adventures",
      emoji: "🦁",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(animal|pet|safari|bird|nest|cliff|mountains|adventure|tree|landfill)\b/i,
      ],
    },
    {
      id: "travel_complaints",
      labelFa: "سفر، خودرو، حوادث و گزارش مشکل",
      labelEn: "Travel, Vehicles & Incidents",
      emoji: "🚗",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(vehicle|unsafe|car|bus|hotels|highway|hazard|emergency|defective|damaged|factory|assembly line)\b/i,
      ],
    },
  ],

  celpip_w1: [
    {
      id: "family_social",
      labelFa: "خانواده، همسایگی و روابط فردی",
      labelEn: "Family, Neighbours & Personal",
      emoji: "🤝",
      accentClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      keywords: [
        /\b(grandparents|cousin|uncle|sister|neighbour|neighbor|driveway|co-worker|book|recommend|graduating student|son's struggles|hospital meals)\b/i,
      ],
    },
    {
      id: "shopping_dining",
      labelFa: "خرید، فروشگاه، رستوران و هتل",
      labelEn: "Shopping, Dining & Hospitality",
      emoji: "🛍️",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(restaurant|coffee shop|hotel|store|mall|supermarket|garden centre|glasses|eyeglasses|hair dryer|tea cups|used car|refund|defective|online product|advertised sale|customer care)\b/i,
      ],
    },
    {
      id: "work_business",
      labelFa: "کار، محیط اداری و کسب‌وکار",
      labelEn: "Work, Office & Business",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(manager|human resources|cafeteria|conference hall|team-building|reception desk|company|business cards|magazine|coat style|feedback survey|employees)\b/i,
      ],
    },
    {
      id: "housing_utilities",
      labelFa: "مسکن، اجاره و خدمات شهری/اینترنت",
      labelEn: "Housing, Rent & Utilities",
      emoji: "🏠",
      accentClass: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800",
      keywords: [
        /\b(apartment|landlord|real estate|renting a room|housing|repair|building maintenance|internet|telephone bill|bus|suitcase|transit)\b/i,
      ],
    },
    {
      id: "community_civic",
      labelFa: "جامعه، شهرداری، پلیس و رویدادها",
      labelEn: "Civic, Police & Community Events",
      emoji: "🏛️",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(city council|local government|police|car accident|restaurant fight|jazz festival|picnic|potluck|pigeons|local newspaper|tv show|construction|fallen tree|noisy teenagers gathering)\b/i,
      ],
    },
    {
      id: "education_finance",
      labelFa: "تحصیل، کتابخانه و امور بانکی",
      labelEn: "Education, Library & Banking",
      emoji: "🎓",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(bank|loan|credit card|library|librarian|professor|teacher|college|tuition award|reference letter|class culture|elementary school)\b/i,
      ],
    },
  ],

  celpip_w2: [
    {
      id: "work_schedule",
      labelFa: "کار، برنامه کاری و محیط اداری",
      labelEn: "Workplace & Schedules",
      emoji: "💼",
      accentClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      keywords: [
        /\b(office|workplace|work-from-home|manager|employees|staff|schedule|shift|commuter|printers|paperless|scent-free|childcare|fundraiser)\b/i,
      ],
    },
    {
      id: "housing_neighborhood",
      labelFa: "مسکن، آپارتمان و همسایگی",
      labelEn: "Housing & Neighborhood",
      emoji: "🏠",
      accentClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      keywords: [
        /\b(apartment|swimming pool|balconies|barbecues|locks|security cameras|building|tenants|senior apartments)\b/i,
      ],
    },
    {
      id: "city_community",
      labelFa: "شهر، پارک، حمل‌ونقل و خدمات عمومی",
      labelEn: "City, Parks & Public Services",
      emoji: "🏙️",
      accentClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      keywords: [
        /\b(city|town|park|picnics|airport|library|bookstore|market|playground|mayor|land use)\b/i,
      ],
    },
    {
      id: "education_schools",
      labelFa: "تحصیل، دانشگاه و مدارس",
      labelEn: "Education & Schools",
      emoji: "🎓",
      accentClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
      keywords: [
        /\b(college|school|class|course|exam|final exam|lunches|field trips|buses|project|instructor)\b/i,
      ],
    },
  ],
};

export function resolveCelpipEmailTone(
  question: ExamQuestion
): "formal" | "informal" {
  const tagged = question.content?.email_tone;
  if (tagged === "formal" || tagged === "informal") return tagged;

  const combined = `${question.title || ""} ${question.content?.prompt_text || ""}`;
  if (
    /\b(write\s+(?:an\s+email\s+)?to\s+(?:a\s+|your\s+)?(?:friend|co-worker|coworker|colleague|neighbour|neighbor|classmate|cousin|uncle|aunt|grandparents|parents|brother|sister|roommate|this\s+student)|write\s+(?:him|her|them)\s+an\s+email)\b/i.test(
      combined
    )
  ) {
    return "informal";
  }
  return "formal";
}

export function getCelpipCategoriesForTask(
  skill: string,
  taskId: string
): CelpipTopicCategory[] {
  const canonical = resolveCelpipCanonicalTask(skill, taskId);
  return CELPIP_TASK_CATEGORIES[canonical] || GENERAL_CELPIP_CATEGORIES;
}

export function classifyCelpipQuestion(
  question: ExamQuestion,
  skill: string,
  taskId: string
): CelpipTopicCategory {
  const categories = getCelpipCategoriesForTask(skill, taskId);
  const titleText = String(question.title || "");
  const bodyText = [
    question.content?.prompt_text,
    question.content?.passage_text,
    question.content?.audio_script,
  ]
    .filter(Boolean)
    .join(" ");

  let bestCategory = categories[categories.length - 1];
  let bestScore = -1;

  for (const cat of categories) {
    let score = 0;
    for (const rx of cat.keywords) {
      const titleMatches = titleText.match(new RegExp(rx.source, "gi"));
      if (titleMatches) score += titleMatches.length * 3;
      const bodyMatches = bodyText.match(new RegExp(rx.source, "gi"));
      if (bodyMatches) score += Math.min(bodyMatches.length, 3);
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return bestCategory;
}
