import type { ExamType } from "@/components/PlatformContext";

export type SpeakingVisualType =
  | "none"
  | "scene_park"
  | "compare_cards"
  | "bar_chart"
  | "flyer_ad"
  | "unusual_item";

export interface CompareOptionCard {
  id: string;
  name: string;
  badge: string;
  price: string;
  specs: string[];
  image_url?: string;
}

export interface SpeakingQuestion {
  id: string;
  taskId: string;
  exam: ExamType;
  taskBadge: string;
  taskTitle: string;
  faTaskTitle: string;
  subjectTitle: string;
  faSubjectTitle: string;
  prepSeconds: number;
  recordSeconds: number;
  promptText: string;
  faPromptTranslation: string;
  readAloudText?: string;
  visualType: SpeakingVisualType;
  imageKeyElements?: string[];
  compareOptions?: [CompareOptionCard, CompareOptionCard];
  flyerDetails?: {
    headline: string;
    subheadline: string;
    bullets: string[];
    contact: string;
  };
  tipsFa: string[];
  shablons: {
    label: string;
    phrase: string;
    fa: string;
  }[];
  suggestedVocab: {
    word: string;
    fa: string;
  }[];
  nativeSampleTranscript: string;
  examinerRoleplayReplies?: {
    questionTopic: string;
    examinerResponse: string;
    faTranslation: string;
  }[];
}

export const SPEAKING_QUESTIONS_BANK: SpeakingQuestion[] = [
  // =========================================================================
  // 1. CELPIP SPEAKING
  // =========================================================================
  {
    id: "celpip-t1-s1",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 1",
    taskTitle: "Task 1: Giving Advice",
    faTaskTitle: "تسک ۱: نصیحت و راهنمایی به یک دوست",
    subjectTitle: "Advising a friend nervous about a job interview",
    faSubjectTitle: "راهنمایی به دوستی که برای مصاحبه شغلی استرس دارد",
    prepSeconds: 30,
    recordSeconds: 90,
    promptText:
      "Your close friend, Alex, has a final-round job interview at a major software company next week and is feeling overwhelmed and anxious. Give Alex practical advice on how to prepare effectively and stay calm during the interview.",
    faPromptTranslation:
      "دوست صمیمی شما (الکس) هفته آینده مصاحبه مرحله نهایی در یک شرکت بزرگ نرم‌افزاری دارد و بسیار مضطرب است. به او توصیه‌های کاربردی برای آمادگی موثر و حفظ آرامش در جلسه مصاحبه بدهید.",
    visualType: "none",
    tipsFa: [
      "حتماً مستقیم با دوستتان صحبت کنید (مثلاً: Hey Alex!) و لحن صمیمی اما ساختاریافته داشته باشید.",
      "حداقل ۳ پیشنهاد مشخص (تحقیق درباره شرکت، تمرین سوالات رفتاری با روش STAR، و استراحت کافی شب قبل) ارائه دهید.",
      "از ساختارهای متنوع نصیحت مثل If I were in your shoes...، I'd strongly suggest that you... استفاده کنید.",
    ],
    shablons: [
      {
        label: "Warm Opening",
        phrase:
          "Hey Alex! First off, huge congratulations on making it to the final round—that is a massive achievement in itself!",
        fa: "شروع صمیمی و تبریک برای ایجاد حس طبیعی",
      },
      {
        label: "Advice #1 (Conditional)",
        phrase:
          "If I were in your shoes, the very first thing I would focus on is researching their recent product launches.",
        fa: "پیشنهاد اول با شرطی نوع دوم (CLB 9+)",
      },
      {
        label: "Advice #2 (Emphasis)",
        phrase:
          "Another strategy that worked wonders for me was practicing mock answers out loud using the STAR method.",
        fa: "پیشنهاد دوم با اصطلاح worked wonders",
      },
      {
        label: "Encouraging Sign-off",
        phrase:
          "You've got the skills and the track record to ace this. Let me know how it goes, and good luck!",
        fa: "جمع‌بندی پرانرژی و طبیعی",
      },
    ],
    suggestedVocab: [
      { word: "nerve-wracking", fa: "پراسترس / اعصاب‌خردکن" },
      { word: "track record", fa: "سابقه درخشان" },
      { word: "mock interview", fa: "مصاحبه آزمایشی" },
      { word: "articulate your strengths", fa: "بیان شیوای نقاط قوت" },
    ],
    nativeSampleTranscript:
      "Hey Alex! First off, huge congratulations on making it to the final round—that is a massive achievement in itself! I totally understand why you're feeling a bit overwhelmed, since final interviews can be really nerve-wracking, but I wanted to share a few tips that might help you feel more in control. First, if I were in your shoes, I'd spend an hour reviewing the company's latest projects and news so you can weave that into your answers. Second, another strategy that worked wonders for me was practicing three or four key stories out loud using the STAR method, focusing on how you solved tough problems in the past. Finally, make sure you get a full night's sleep the evening before rather than cramming at the last minute. You have an incredible track record, and I know you're going to ace this. Give me a call right after!",
  },
  {
    id: "celpip-t1-s2",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 1",
    taskTitle: "Task 1: Giving Advice",
    faTaskTitle: "تسک ۱: نصیحت و راهنمایی به یک دوست",
    subjectTitle: "Advising a friend moving to a new Canadian city",
    faSubjectTitle: "راهنمایی به دوستی که قصد مهاجرت و اقامت در شهر جدید دارد",
    prepSeconds: 30,
    recordSeconds: 90,
    promptText:
      "Your friend, David, is relocating to Calgary next month for a new job and has never lived in Canada during winter. Give David practical advice on finding affordable accommodation near transit, preparing proper winter clothing, and settling into the local community.",
    faPromptTranslation:
      "دوست شما (دیوید) ماه آینده برای شغل جدیدش به کلگری نقل مکان می‌کند و قبلاً هرگز زمستان در کانادا زندگی نکرده است. به او راهنمایی‌های عملی درباره یافتن مسکن ارزان نزدیک وسایل نقلیه عمومی، تهیه لباس زمستانی مناسب و جا افتادن در جامعه محلی بدهید.",
    visualType: "none",
    tipsFa: [
      "مکالمه را دوستانه و با انرژی شروع کنید (مثلاً: Hi David!).",
      "سه پیشنهاد ملموس شامل اجاره خانه نزدیک قطار شهری (C-Train)، خرید کاپشن پر و چکمه ضدآب، و پیوستن به گروه‌های ورزشی یا تفریحی محلی مطرح کنید.",
      "تنوع افعال مودال توصیه‌ای (You ought to, It's essential that you...) استفاده کنید.",
    ],
    shablons: [
      {
        label: "Friendly greeting",
        phrase: "Hey David! I am so thrilled to hear the news about your new position in Calgary!",
        fa: "تبریک و احوالپرسی پرانرژی",
      },
      {
        label: "Housing advice",
        phrase: "When it comes to apartment hunting, my top recommendation is prioritizing proximity to the LRT.",
        fa: "توصیه اسکان نزدیک قطار سبک شهری",
      },
    ],
    suggestedVocab: [
      { word: "thermal layering", fa: "لایه‌بندی لباس گرم" },
      { word: "insulated boots", fa: "چکمه‌های عایق زمستانی" },
      { word: "commuter route", fa: "مسیر رفت‌وآمد روزانه" },
    ],
    nativeSampleTranscript:
      "Hey David! First off, congratulations on landing the new position in Calgary—that is phenomenal news! Since you asked for a few pointers on moving out west, here are three things that will make your transition infinitely smoother. First, when looking for an apartment, make sure you choose a place within walking distance of the C-Train line; driving in heavy snow can be stressful when you are still adjusting to winter road conditions. Second, invest in proper cold-weather gear as soon as you land—specifically a heavy down parka, thermal base layers, and waterproof insulated boots with good grip. Finally, check out the community recreation centre in your neighbourhood to stay active and meet new people once you arrive. You are going to love the mountain views, and I know you will settle in quickly. Let me know when you arrive!",
  },
  {
    id: "celpip-t1-s3",
    taskId: "1",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 1",
    taskTitle: "Task 1: Giving Advice",
    faTaskTitle: "تسک ۱: نصیحت و راهنمایی به یک دوست",
    subjectTitle: "Advising a coworker considering a career switch to tech",
    faSubjectTitle: "راهنمایی به همکاری که قصد تغییر مسیر شغلی به حوزه فناوری دارد",
    prepSeconds: 30,
    recordSeconds: 90,
    promptText:
      "A close colleague, Sarah, is feeling unfulfilled in her current administrative role and is thinking about enrolling in an intensive 6-month software coding bootcamp. Give Sarah advice on how to evaluate the program, manage her financial budget, and build hands-on portfolio projects.",
    faPromptTranslation:
      "همکار شما (سارا) در شغل اداری فعلی احساس رضایت شغلی ندارد و به شرکت در یک بوت‌کمپ فشرده ۶ ماهه برنامه‌نویسی فکر می‌کند. به او مشورت دهید چگونه کیفیت دوره را ارزیابی کند، بودجه مالی‌اش را مدیریت نماید و نمونه‌کارهای عملی بسازد.",
    visualType: "none",
    tipsFa: [
      "به او نشان دهید انگیزه و چالش او را کاملاً درک می‌کنید.",
      "پیشنهاد کنید قبل از پرداخت شهریه کامل، دوره‌های رایگان مقدماتی را تست کند.",
      "مدیریت صندوق پس‌انداز اضطراری و ساخت پروژه‌های گیت‌هاب را یادآوری کنید.",
    ],
    shablons: [
      {
        label: "Supportive opening",
        phrase: "Hi Sarah! I really admire your ambition to pivot into tech, and I think it could be a fantastic move for you.",
        fa: "تشویق و ابراز تحسین از تصمیم",
      },
    ],
    suggestedVocab: [
      { word: "career transition", fa: "تغییر مسیر شغلی" },
      { word: "portfolio projects", fa: "نمونه‌کارهای پورتفولیو" },
      { word: "emergency fund", fa: "صندوق پس‌انداز اضطراری" },
    ],
    nativeSampleTranscript:
      "Hi Sarah! I really admire your drive and ambition to pivot into software development; it takes courage to switch fields, but with your problem-solving mindset, I know you will thrive. Before you commit tens of thousands of dollars to a bootcamp, however, I suggest working through a few free online tutorials first just to verify that you genuinely enjoy coding every day. Next, it is crucial to map out a clear financial safety net. Try to set aside at least eight months of living expenses so that you are not under constant financial pressure while studying full-time. Lastly, focus heavily on building tangible, real-world portfolio projects on GitHub rather than simply following tutorial recipes, because Canadian tech hiring managers look specifically for self-driven projects. Feel free to bounce ideas off me anytime, Sarah!",
  },
  {
    id: "celpip-t2-s1",
    taskId: "2",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 2",
    taskTitle: "Task 2: Talking about a Personal Experience",
    faTaskTitle: "تسک ۲: روایت یک خاطره و تجربه شخصی در گذشته",
    subjectTitle: "A time when you overcame an unexpected travel or work challenge",
    faSubjectTitle: "روایت زمانی که بر یک چالش غیرمنتظره در سفر یا کار غلبه کردید",
    prepSeconds: 30,
    recordSeconds: 60,
    promptText:
      "Talk about a memorable time when your plans changed suddenly due to an unexpected event or obstacle. Maybe you missed a flight, faced a sudden snowstorm, or had to solve a last-minute crisis at work. What happened, how did you react, and what did you learn from the experience?",
    faPromptTranslation:
      "درباره یکی از تجربیات به‌یادماندنی خود صحبت کنید که در آن برنامه‌هایتان به دلیل یک اتفاق غیرمنتظره ناگهان تغییر کرد. چه اتفاقی افتاد، چه واکنشی نشان دادید و از آن تجربه چه آموختید؟",
    visualType: "none",
    tipsFa: [
      "در تسک ۲ زمان‌های گذشته (Past Simple, Past Continuous و Past Perfect برای اتفاقات پیشین) کلید کسب نمره CLB 9+ هستند.",
      "پاسخ ۶۰ ثانیه‌ای خود را به ۴ بخش تقسیم کنید: ۱) زمان و مکان خاطره (Setting)، ۲) حادثه غیرمنتظره (Climax)، ۳) اقدام شما برای حل مشکل، ۴) درس یا حس نهایی.",
    ],
    shablons: [
      {
        label: "Story Hook (Past Perfect)",
        phrase:
          "One experience that immediately comes to mind happened two winters ago, right after I had booked a trip to Montreal.",
        fa: "شروع داستانی با ساختار Past Perfect",
      },
      {
        label: "The Turning Point",
        phrase:
          "Everything was going smoothly until a sudden blizzard hit the airport, canceling every single outbound flight.",
        fa: "ایجاد نقطه اوج داستان با Past Continuous + Past Simple",
      },
      {
        label: "Resolution & Lesson",
        phrase:
          "Looking back, that stressful afternoon taught me the value of staying adaptable under pressure.",
        fa: "جمله پایانی برای بیان درس‌آموخته و نتیجه‌گیری",
      },
    ],
    suggestedVocab: [
      { word: "blessing in disguise", fa: "توفیق اجباری / خیری که در لباس شر بود" },
      { word: "think on my feet", fa: "تصمیم‌گیری سریع در لحظه بحران" },
      { word: "threw a wrench in our plans", fa: "برنامه‌های ما را به هم ریخت" },
      { word: "kept a cool head", fa: "خونسردی خود را حفظ کردم" },
    ],
    nativeSampleTranscript:
      "One experience that immediately comes to mind happened two winters ago when I was traveling to Montreal for a crucial client presentation. I had spent weeks preparing my slides, and everything was going smoothly until a massive blizzard hit the airport and canceled every single flight. At first, I felt a wave of panic because the meeting was scheduled for nine o'clock the next morning. However, I quickly kept a cool head and decided to think on my feet. I teamed up with two other stranded colleagues, rented an all-wheel-drive SUV, and drove through the snow while rehearsing our pitch along the way. We arrived with just thirty minutes to spare and ended up winning the contract. Looking back, that crisis taught me how to stay adaptable under pressure.",
  },
  {
    id: "celpip-t2-s2",
    taskId: "2",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 2",
    taskTitle: "Task 2: Talking about a Personal Experience",
    faTaskTitle: "تسک ۲: روایت یک خاطره و تجربه شخصی در گذشته",
    subjectTitle: "A memorable celebration or accomplishment with family or friends",
    faSubjectTitle: "روایت یک جشن، موفقیت یا خاطره به‌یادماندنی در جمع خانواده یا دوستان",
    prepSeconds: 30,
    recordSeconds: 60,
    promptText:
      "Talk about a memorable celebration, milestone, or special gathering you attended with your family or friends. What was the occasion, where did it take place, what did you do, and why does this memory stand out to you?",
    faPromptTranslation:
      "درباره یک جشن یا مناسبت ویژه به‌یادماندنی که در کنار خانواده یا دوستانتان شرکت کردید صحبت کنید. مناسبت چه بود، کجا برگزار شد، چه کارهایی انجام دادید و چرا این خاطره در ذهن شما ماندگار شده است؟",
    visualType: "none",
    tipsFa: [
      "از ساختارهای متنوع زمان گذشته و قیدهای زمان (Initially, Subsequently, In the end) استفاده کنید.",
      "روی احساسات و ارتباط انسانی تمرکز کنید تا گفتار طبیعی و روان به نظر برسد.",
    ],
    shablons: [
      {
        label: "Memorable hook",
        phrase: "One celebration that holds a truly special place in my memory is my grandparents' fiftieth wedding anniversary.",
        fa: "جمله افتتاحیه جذاب برای معرفی مناسبت",
      },
    ],
    suggestedVocab: [
      { word: "golden anniversary", fa: "پنجاهمین سالگرد ازدواج" },
      { word: "heartfelt speech", fa: "سخنرانی صمیمانه و از ته دل" },
      { word: "reminisced about old times", fa: "مرور خاطرات گذشته" },
    ],
    nativeSampleTranscript:
      "One celebration that holds a truly special place in my heart occurred three summers ago, when our entire extended family gathered to celebrate my grandparents' fiftieth wedding anniversary. We rented a scenic lakeside cottage in the countryside and managed to keep the whole event a complete secret until they arrived. When my grandfather opened the front door and saw four generations of family applauding, he was visibly moved to tears. Throughout the evening, we shared a homemade banquet, looked through vintage photo albums, and danced to music from their youth. What made that night truly unforgettable was listening to my grandparents share stories about their early struggles and how love and mutual respect carried them through. It was a heartwarming evening that deepened our family bonds.",
  },
  {
    id: "celpip-t3-s1",
    taskId: "3",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 3",
    taskTitle: "Task 3: Describing a Scene",
    faTaskTitle: "تسک ۳: توصیف تصویر و صحنه (همراه با جزئیات مکانی)",
    subjectTitle: "Saturday Morning at the Riverside Community Park",
    faSubjectTitle: "توصیف صحنه پارک محلی و بازارچه روز شنبه",
    prepSeconds: 30,
    recordSeconds: 60,
    promptText:
      "Describe some things that are happening in the picture below as well as you can. The person with whom you are speaking cannot see the picture.",
    faPromptTranslation:
      "آنچه در تصویر زیر در حال رخ دادن است را با بیشترین دقت برای فردی که تصویر را نمی‌بیند توصیف کنید.",
    visualType: "scene_park",
    imageKeyElements: [
      "In the foreground on the left, a local farmer is selling fresh organic apples under a red-and-white striped tent",
      "In the center near the stone fountain, two children are flying a bright red kite",
      "On the right side next to a wooden bench, a cyclist in a yellow helmet is repairing a flat tire",
      "Along the paved walking path, an elderly couple is walking their golden retriever",
      "In the background near the trees, a blue food truck is serving coffee to a small line of customers",
    ],
    tipsFa: [
      "ابتدا یک نمای کلی (Overview) از محل تصویر بدهید و سپس با عبارات مکانی (In the foreground, On the left, In the center, In the background) سراغ ۴ تا ۵ سوژه اصلی بروید.",
      "از زمان حال استمراری (Present Continuous) همراه با صفات توصیفی دقیق استفاده کنید.",
    ],
    shablons: [
      {
        label: "Scene Overview",
        phrase:
          "This vibrant illustration depicts a lively Saturday morning at a community park and open-air market.",
        fa: "معرفی کلی فضا در جمله اول",
      },
      {
        label: "Foreground Left",
        phrase:
          "Starting in the foreground on the left-hand side, there is a vendor standing under a striped canopy selling fresh produce.",
        fa: "توصیف بخش چپ و جلوی تصویر",
      },
      {
        label: "Center Action",
        phrase:
          "Right in the center of the scene, adjacent to a circular fountain, two kids are enthusiastically flying a red kite.",
        fa: "توصیف مرکز تصویر",
      },
      {
        label: "Background Detail",
        phrase:
          "Meanwhile, further in the background near the treeline, a blue coffee truck has attracted a queue of visitors.",
        fa: "توصیف پس‌زمینه تصویر",
      },
    ],
    suggestedVocab: [
      { word: "in the foreground / background", fa: "در پیش‌زمینه / پس‌زمینه" },
      { word: "adjacent to", fa: "در مجاورت / کنار" },
      { word: "bustling atmosphere", fa: "فضای پرجنب‌وجوش" },
      { word: "canopy / stall", fa: "سایبان / غرفه" },
    ],
    nativeSampleTranscript:
      "This vibrant scene depicts a bustling Saturday morning at a community park. Starting in the foreground on the left-hand side, a friendly vendor is standing under a red-and-white striped canopy, selling baskets of fresh organic apples to a shopper. Moving toward the center of the park, right next to a stone water fountain, two energetic children are running on the grass and flying a bright red kite. Over on the right side near a wooden bench, a cyclist wearing a yellow helmet is kneeling down to fix a flat tire on his bicycle. Meanwhile, along the central footpath, an elderly couple is leisurely walking their golden retriever, and in the background near the trees, people are lining up at a blue coffee truck.",
  },
  {
    id: "celpip-t4-s1",
    taskId: "4",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 4",
    taskTitle: "Task 4: Making Predictions",
    faTaskTitle: "تسک ۴: پیش‌بینی اتفاقات بعدی در همان تصویر صحنه",
    subjectTitle: "Predicting What Will Happen Next at Riverside Park",
    faSubjectTitle: "پیش‌بینی ادامه ماجرا برای افراد حاضر در پارک محلی",
    prepSeconds: 30,
    recordSeconds: 60,
    promptText:
      "In this picture, what do you think will most probably happen next? Use future tenses and speculative language to predict the next actions of the people in the park.",
    faPromptTranslation:
      "به نظر شما در ادامه این تصویر چه اتفاقاتی رخ خواهد داد؟ با استفاده از ساختارهای آینده و گمانه‌زنی، حرکت بعدی افراد حاضر در پارک را پیش‌بینی کنید.",
    visualType: "scene_park",
    imageKeyElements: [
      "The two children flying the red kite near the fountain might accidentally get the kite tangled in the background trees or splash into the fountain",
      "The cyclist fixing the flat tire on the right will finish pumping his wheel, put his tools away, and resume his bike ride along the trail",
      "The shopper at the organic apple stall on the left will purchase a bag of apples and walk over to the blue coffee truck",
      "The elderly couple walking their golden retriever will likely sit down on the wooden bench to rest while sipping hot coffee",
    ],
    tipsFa: [
      "در تسک ۴ نباید صرفاً آنچه اکنون در تصویر می‌بینید را توصیف کنید، بلکه باید با زمان‌های آینده (will, be going to, is likely to, might) بگویید چند دقیقه بعد چه اتفاقی می‌افتد و چرا.",
      "برای هر سوژه یک علت منطقی بیاورید (مثلاً: Since the wind is picking up, the kids' kite might get caught in the trees).",
    ],
    shablons: [
      {
        label: "Prediction Opening",
        phrase:
          "Looking closely at how this park scene is unfolding, we can make several logical predictions about what will happen in the next few minutes.",
        fa: "شروع استاندارد برای پیش‌بینی صحنه",
      },
      {
        label: "High-Probability Prediction",
        phrase:
          "First, the cyclist on the right is just about to finish inflating his tire, so he will likely hop back on his bike and continue riding.",
        fa: "پیش‌بینی با ساختار is just about to و will likely",
      },
      {
        label: "Speculative Twist",
        phrase:
          "Meanwhile, because the two children near the fountain are running backward while watching their kite, one of them might accidentally trip or drop the string.",
        fa: "پیش‌بینی خلاقانه علت و معلولی با might",
      },
    ],
    suggestedVocab: [
      { word: "is bound to / is likely to", fa: "به احتمال زیاد اتفاق خواهد افتاد" },
      { word: "is just about to", fa: "در آستانه انجام کار است" },
      { word: "get tangled in the branches", fa: "گیر کردن در شاخه‌های درخت" },
      { word: "grab a cup of coffee", fa: "گرفتن یک فنجان قهوه" },
    ],
    nativeSampleTranscript:
      "Looking closely at how this park scene is unfolding, I can make several predictions about what will happen over the next few minutes. First, in the center of the park, because the two children are looking up at their red kite rather than watching where they are running, the kite string might accidentally get tangled in the tall trees behind them. Second, over on the right, the cyclist in the yellow helmet looks like he is just about to finish repairing his flat tire, so he will probably pack up his pump and ride off down the path. Meanwhile, the customer at the apple stall on the left will likely finish paying for her fruit and head over to the blue coffee truck in the background, while the elderly couple will sit down on the bench to rest their dog.",
  },
  {
    id: "celpip-t5-s1",
    taskId: "5",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 5",
    taskTitle: "Task 5: Comparing and Persuading",
    faTaskTitle: "تسک ۵: مقایسه دو گزینه تصویری و متقاعد کردن مخاطب",
    subjectTitle: "Selecting a New Office Space for the Design Team",
    faSubjectTitle: "انتخاب دفتر کار جدید و متقاعد کردن مدیر شرکت",
    prepSeconds: 60,
    recordSeconds: 60,
    promptText:
      "Your company is relocating its 15-person design team. Compare the two office options below and persuade your manager that your chosen office space is the better investment for the team.",
    faPromptTranslation:
      "شرکت شما قصد دارد تیم طراحی ۱۵ نفره خود را به دفتر جدیدی منتقل کند. دو گزینه زیر را با هم مقایسه کنید و مدیر خود را متقاعد سازید که گزینه انتخابی شما سرمایه‌گذاری بهتری است.",
    visualType: "compare_cards",
    compareOptions: [
      {
        id: "opt-a",
        name: "Option A: Downtown Glass Loft",
        badge: "Central Transit Hub",
        price: "$4,800 / month",
        specs: [
          "1,800 sq ft open-concept studio",
          "2-minute walk to central subway station",
          "Includes 2 glass conference rooms & rooftop patio",
          "No free parking ($180/mo per spot)",
        ],
      },
      {
        id: "opt-b",
        name: "Option B: Suburban Business Park",
        badge: "Spacious & Quiet",
        price: "$3,400 / month",
        specs: [
          "2,900 sq ft traditional private offices",
          "45-minute drive from downtown core",
          "Includes 20 free outdoor parking spaces",
          "Limited restaurants or client transit access nearby",
        ],
      },
    ],
    tipsFa: [
      "فقط لیست مشخصات را روخوانی نکنید؛ هر ویژگی گزینه منتخب خود را مستقیم با نقطه ضعف گزینه رقیب مقایسه کنید.",
      "از ساختارهای مقایسه‌ای سطح بالا مانند While Option B appears cheaper on paper, Option A is far more strategic because... استفاده کنید.",
    ],
    shablons: [
      {
        label: "Direct Persuasion Opening",
        phrase:
          "Hi Manager, after reviewing both properties, I am firmly convinced that the Downtown Glass Loft is a far superior choice over the Suburban Business Park.",
        fa: "شروع قاطع با اعلام برتری گزینه انتخابی",
      },
      {
        label: "Cost vs. Value Contrast",
        phrase:
          "Although the suburban office saves us $1,400 a month in rent, the 45-minute commute would hurt team morale and client accessibility.",
        fa: "مقایسه هوشمندانه قیمت با ارزش واقعی",
      },
    ],
    suggestedVocab: [
      { word: "outweigh the extra cost", fa: "چربیدن مزایا بر هزینه بیشتر" },
      { word: "client-facing team", fa: "تیمی که با مشتریان در ارتباط است" },
      { word: "commute fatigue", fa: "خستگی مسیر رفت‌وآمد" },
      { word: "collaborative layout", fa: "چیدمان مناسب کار تیمی" },
    ],
    nativeSampleTranscript:
      "Hi Sarah, after comparing both office spaces for our design team, I am firmly convinced that the Downtown Glass Loft is a far better investment than the Suburban Business Park. While it's true that the suburban location is $1,400 cheaper per month and includes free parking, the 45-minute drive from downtown would create serious commute fatigue for our designers, most of whom rely on public transit. In contrast, the Downtown Glass Loft is just steps away from the central subway station, making it effortless for both our staff and visiting clients. Moreover, its open-concept layout and two glass conference rooms are ideal for creative brainstorming. Ultimately, the boost in productivity and client prestige easily outweighs the higher rent.",
  },
  {
    id: "celpip-t6-s1",
    taskId: "6",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 6",
    taskTitle: "Task 6: Dealing with a Difficult Situation",
    faTaskTitle: "تسک ۶: مدیریت یک موقعیت دشوار و تعارض بین دو نفر",
    subjectTitle: "Resolving a Conflict Between a Coworker and a Project Deadline",
    faSubjectTitle: "مدیریت موقعیت حساس بین درخواست همکار و ضرب‌الاجل مدیر پروژه",
    prepSeconds: 60,
    recordSeconds: 60,
    promptText:
      "Your close coworker, David, has asked you to cover his Friday afternoon shift so he can attend his cousin's out-of-town wedding. However, your department supervisor, Ms. Chen, just informed you that a mandatory software migration is happening Friday afternoon and all senior staff must be at their desks.\n\nChoose ONE:\n• EITHER talk to your coworker David and explain why you cannot cover his shift.\n• OR talk to your supervisor Ms. Chen and persuade her to allow a flexible arrangement so David can attend the wedding.",
    faPromptTranslation:
      "همکار صمیمی شما (دیوید) از شما خواسته شیفت عصر جمعه او را پوشش دهید تا بتواند در مراسم عروسی پسرعمویش در شهر دیگری شرکت کند. اما سرپرست بخش (خانم چن) اعلام کرده عصر جمعه ارتقای اجباری سیستم انجام می‌شود و حضور همه الزامی است. یکی را انتخاب کنید: یا با دیوید صحبت کنید و محترمانه توضیح دهید چرا نمی‌توانید شیفتش را بگیرید، یا با خانم چن صحبت کنید و راه‌حل جایگزین پیشنهاد دهید.",
    visualType: "none",
    tipsFa: [
      "در تسک ۶ همدلی (Empathy)، ادب دیپلماتیک (Tactfulness) و ارائه راه‌حل جایگزین (Compromise) مهم‌ترین معیارهای نمره‌دهی هستند.",
      "مستقیماً یکی از دو مخاطب را خطاب قرار دهید و هرگز لحن پرخاشگرانه یا بی‌تفاوت نداشته باشید.",
    ],
    shablons: [
      {
        label: "Empathetic Opening (To Coworker)",
        phrase:
          "Hey David, I wanted to talk to you right away about Friday afternoon because I know how much your cousin's wedding means to you.",
        fa: "شروع همدلانه برای نشان دادن درک موقعیت طرف مقابل",
      },
      {
        label: "Explaining the Constraint",
        phrase:
          "Unfortunately, my hands are tied because Ms. Chen just scheduled a mandatory system migration, and I'm required to oversee my own terminal.",
        fa: "توضیح محدودیت با اصطلاح طبیعی my hands are tied",
      },
      {
        label: "Constructive Compromise",
        phrase:
          "That said, I don't want to leave you hanging—what if we ask Junior IT to monitor your station for the last two hours, or I help you finish your pre-migration checklist tonight?",
        fa: "ارائه راه‌حل جایگزین و سازنده برای حفظ رابطه",
      },
    ],
    suggestedVocab: [
      { word: "my hands are tied", fa: "دستم بسته است / چاره‌ای ندارم" },
      { word: "put in a tough spot", fa: "در موقعیت دشوار و معذوریت قرار گرفتن" },
      { word: "work out a compromise", fa: "رسیدن به یک راه‌حل میانه" },
      { word: "leave you hanging", fa: "تنها و بی‌جواب گذاشتن کسی" },
    ],
    nativeSampleTranscript:
      "Hi Ms. Chen, do you have a quick moment? I wanted to speak with you regarding the mandatory software migration scheduled for this Friday afternoon. Earlier this week, David asked if I could cover the last three hours of his Friday shift so he could catch a train to his cousin's wedding out of town. I completely understand how critical the system upgrade is, and I know you need all senior staff on deck. However, since David booked his travel months ago, I was wondering if we could work out a compromise. If David completes all of his database backups on Thursday evening, I can easily monitor both my terminal and his workstation during the Friday rollout. That way, our migration stays 100% on track and David won't miss a family milestone.",
  },
  {
    id: "celpip-t7-s1",
    taskId: "7",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 7",
    taskTitle: "Task 7: Expressing Opinions",
    faTaskTitle: "تسک ۷: بیان نظر شخصی و استدلال درباره یک موضوع اجتماعی (۹۰ ثانیه)",
    subjectTitle: "Should Financial Literacy Be a Mandatory High School Course?",
    faSubjectTitle: "آیا سواد مالی و مدیریت بودجه باید یک درس اجباری در دبیرستان باشد؟",
    prepSeconds: 30,
    recordSeconds: 90,
    promptText:
      "Answer the following question and give clear reasons and examples to support your position: Do you think high schools should require all students to pass a mandatory course on personal finance (budgeting, taxes, and credit management) before graduating? Explain why or why not.",
    faPromptTranslation:
      "به پرسش زیر با دلایل و مثال‌های روشن پاسخ دهید: آیا به نظر شما دبیرستان‌ها باید گذراندن یک واحد درسی اجباری در زمینه «مدیریت مالی شخصی» (بودجه‌بندی، مالیات و مدیریت کارت‌های اعتباری) را شرط فارغ‌التحصیلی تمام دانش‌آموزان قرار دهند؟",
    visualType: "none",
    tipsFa: [
      "تسک ۷ مانند یک مینی‌مقاله شفاهی ۹۰ ثانیه‌ای است: ۱) موضع قاطع در جمله اول، ۲) استدلال اول + مثال عینی، ۳) استدلال دوم + تاثیر بلندمدت، ۴) جمع‌بندی کوتاه.",
      "از حروف ربط سطح بالا مانند First and foremost, Furthermore, To illustrate this point, Ultimately استفاده کنید.",
    ],
    shablons: [
      {
        label: "Strong Thesis Statement",
        phrase:
          "Without a shadow of a doubt, I whole-heartedly believe that personal financial literacy should be a mandatory graduation requirement in every high school.",
        fa: "اعلام موضع قاطع و سطح بالا در شروع ۹۰ ثانیه",
      },
      {
        label: "Reason #1 (Real-World Preparedness)",
        phrase:
          "First and foremost, young adults are bombarded with credit card offers and student loans the moment they turn eighteen, yet many lack basic budgeting skills.",
        fa: "استدلال اول همراه با واژگان دقیق موضوعی",
      },
      {
        label: "Reason #2 (Socioeconomic Equality)",
        phrase:
          "Furthermore, teaching tax filing and compound interest in school levels the playing field for students whose parents may not have financial expertise.",
        fa: "استدلال دوم با اصطلاح levels the playing field",
      },
      {
        label: "Conclusion",
        phrase:
          "In short, equipping teenagers with practical money management skills is one of the smartest investments our education system can make.",
        fa: "جمع‌بندی کوبنده در ۱۰ ثانیه پایانی",
      },
    ],
    suggestedVocab: [
      { word: "financial pitfalls", fa: "تله‌ها و خطرات مالی" },
      { word: "compound interest", fa: "سود مرکب" },
      { word: "level the playing field", fa: "ایجاد فرصت برابر برای همه" },
      { word: "predatory debt", fa: "بدهی‌های سنگین و کلان" },
    ],
    nativeSampleTranscript:
      "Without a shadow of a doubt, I whole-heartedly believe that personal financial literacy should be a mandatory graduation requirement in every high school. First and foremost, teenagers are bombarded with credit card offers, car loans, and student debt the moment they turn eighteen. Without formal training on how compound interest and credit scores work, many young graduates inadvertently fall into financial pitfalls that take decades to recover from. Furthermore, making financial education compulsory levels the playing field across society. While some teenagers learn about investing and tax filing around the dinner table, students from lower-income households often never receive that guidance at home. Finally, practical modules on budgeting and taxes are far more relevant to daily adult life than many abstract electives. In short, equipping youth with money management skills builds a more resilient economy.",
  },
  {
    id: "celpip-t8-s1",
    taskId: "8",
    exam: "CELPIP",
    taskBadge: "CELPIP Speaking • Task 8",
    taskTitle: "Task 8: Describing an Unusual Situation",
    faTaskTitle: "تسک ۸: توصیف تلفنی یک شیء یا موقعیت عجیب و نامتعارف",
    subjectTitle: "Calling a Friend About a Futuristic Aquarium Cat-Tunnel Coffee Table",
    faSubjectTitle: "تماس با یک دوست برای توصیف یک میز پذیرایی عجیب ترکیب‌شده با آکواریوم و تونل گربه",
    prepSeconds: 30,
    recordSeconds: 60,
    promptText:
      "You are at a boutique furniture expo and you see the unusual piece of furniture shown below. Call your friend Maya, who loves cats and modern interior design, describe this unusual coffee table in detail, and ask if she would like you to reserve one for her apartment.",
    faPromptTranslation:
      "شما در یک نمایشگاه مبلمان خاص هستید و میز پذیرایی عجیب و منحصربه‌فرد زیر را می‌بینید. با دوستتان (مایا) که عاشق گربه‌ها و دکوراسیون مدرن است تماس بگیرید، تمام جزئیات ظاهری این میز عجیب را توصیف کنید و بپرسید آیا می‌خواهد یکی برایش رزرو کنید؟",
    visualType: "unusual_item",
    imageKeyElements: [
      "A circular tempered-glass coffee table supported by a glowing neon-blue panoramic fish aquarium in the center",
      "Wrapping around the aquarium base is a spiral wooden climbing ramp and a suspended velvet hammock specifically designed for a cat",
      "Two orange tabby cats are inside the table: one peeking through a transparent acrylic bubble dome on top, and another lounging in the hammock while watching tropical fish swim",
      "The side panel features a built-in wireless phone charging pad and a small bonsai planter",
    ],
    tipsFa: [
      "در تسک ۸ شما نیازی ندارید کلمه دقیقی برای کل شیء پیدا کنید؛ هنر شما در ترکیب صفات هندسی، جنس مواد (tempered glass, glowing acrylic, spiral wooden ramp, suspended hammock) و کاربرد عجیب آن است.",
      "یادتان نرود که این یک تماس تلفنی است: در شروع سلام کنید و در پایان سوال خواسته شده در صورت سوال را بپرسید.",
    ],
    shablons: [
      {
        label: "Phone Call Opening",
        phrase:
          "Hey Maya! I'm browsing the downtown furniture expo right now and I just stumbled across the most bizarre, futuristic coffee table I've ever seen!",
        fa: "شروع تماس تلفنی با هیجان و معرفی موقعیت",
      },
      {
        label: "Describing Geometry & Materials",
        phrase:
          "Picture this: the top is a circular sheet of clear tempered glass, but underneath, the entire base is a glowing cylindrical aquarium filled with tropical fish.",
        fa: "توصیف دقیق شکل هندسی و جنس اجزای عجیب",
      },
      {
        label: "Closing Question",
        phrase:
          "It's on sale for the next hour—do you want me to put a deposit down and reserve one for your living room?",
        fa: "پرسش پایانی طبق خواسته تسک ۸",
      },
    ],
    suggestedVocab: [
      { word: "one-of-a-kind contraption", fa: "یک وسیله/سازه منحصربه‌فرد و عجیب" },
      { word: "cylindrical glass tank", fa: "مخزن شیشه‌ای استوانه‌ای" },
      { word: "transparent bubble dome", fa: "گنبد حبابی شفاف" },
      { word: "spiral climbing ramp", fa: "رمپ مارپیچ مخصوص بالا رفتن" },
    ],
    nativeSampleTranscript:
      "Hey Maya! I'm walking through the downtown design expo right now, and I just stumbled across the most bizarre, one-of-a-kind coffee table that immediately made me think of you and your cats. Picture this: the tabletop is a wide circular ring of clear tempered glass, with a transparent acrylic bubble dome popping up right in the middle. Underneath the glass, the central pillar is actually a glowing blue cylindrical aquarium with tropical fish swimming around! Even crazier, wrapped around the outside of the fish tank is a spiral wooden ramp and a plush suspended hammock where a cat can curl up and watch the fish without getting wet. It even has a built-in wireless charger and a mini bonsai pot on the rim. Do you want me to reserve one for your apartment?",
  },

  // =========================================================================
  // 2. PTE CORE SPEAKING
  // =========================================================================
  {
    id: "pte-ra-s1",
    taskId: "1",
    exam: "PTE Core",
    taskBadge: "PTE Core • Read Aloud",
    taskTitle: "Read Aloud (Pronunciation & Oral Fluency)",
    faTaskTitle: "روخوانی متن با سنجش دقیق تلفظ و روانی کلام کلمه‌به‌کلمه",
    subjectTitle: "Renewable Micro-Grids in Northern Communities",
    faSubjectTitle: "شبکه‌های برق تجدیدپذیر در مناطق شمالی کانادا",
    prepSeconds: 35,
    recordSeconds: 40,
    promptText:
      "Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 40 seconds to read aloud.",
    faPromptTranslation:
      "متن زیر را در ۳۵ ثانیه زمان آمادگی مرور کنید و سپس با لحن طبیعی، شمرده و بدون مکث یا تپق روخوانی نمایید.",
    readAloudText:
      "Transitioning remote northern communities from diesel generators to solar and wind micro-grids requires substantial initial investment. Nevertheless, long-term operational savings and dramatic reductions in carbon emissions make clean energy infrastructure an urgent priority for regional policymakers.",
    visualType: "none",
    tipsFa: [
      "در تسک Read Aloud آزمون PTE Core، الگوریتم کامپیوتری هر کلمه گفته شده را با متن اصلی تطبیق می‌دهد؛ هیچ کلمه‌ای را جا نیندازید یا اضافه نکنید.",
      "در ویرگول‌ها و انتهای جملات مکث کوتاه طبیعی (Chunking) داشته باشید و کلمات چندسیلابی مانند transitioning و infrastructure را شمرده ادا کنید.",
    ],
    shablons: [
      {
        label: "Pacing & Intonation Guide",
        phrase:
          "Transitioning remote northern communities / from diesel generators / to solar and wind micro-grids / requires substantial initial investment. ↘",
        fa: "راهنمای گروه‌بندی عبارات (Chunking) و افت صدا در پایان جمله",
      },
    ],
    suggestedVocab: [
      { word: "micro-grids", fa: "ریزشبکه‌های برق محلی" },
      { word: "substantial", fa: "قابل توجه / کلان" },
      { word: "operational savings", fa: "صرفه‌جویی عملیاتی" },
      { word: "policymakers", fa: "سیاست‌گذاران" },
    ],
    nativeSampleTranscript:
      "Transitioning remote northern communities from diesel generators to solar and wind micro-grids requires substantial initial investment. Nevertheless, long-term operational savings and dramatic reductions in carbon emissions make clean energy infrastructure an urgent priority for regional policymakers.",
  },
  {
    id: "pte-rs-s1",
    taskId: "2",
    exam: "PTE Core",
    taskBadge: "PTE Core • Repeat Sentence",
    taskTitle: "Repeat Sentence (Audio Memory & Fluency)",
    faTaskTitle: "شنیدن و تکرار دقیق جمله ۱۰ تا ۱۴ کلمه‌ای از حافظه",
    subjectTitle: "Warehouse Safety Orientation Requirement",
    faSubjectTitle: "الزام حضور در جلسه توجیهی ایمنی انبار",
    prepSeconds: 3,
    recordSeconds: 15,
    promptText:
      "You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once.",
    faPromptTranslation:
      "یک جمله صوتی پخش می‌شود. جمله را دقیقاً همان‌طور که می‌شنوید با رعایت ترتیب کلمات و لحن طبیعی تکرار کنید.",
    readAloudText:
      "All new warehouse employees must attend the safety orientation before operating heavy machinery.",
    visualType: "none",
    tipsFa: [
      "در Repeat Sentence جمله را به ۳ گروه معنایی (Chunks) تقسیم کنید تا در حافظه کوتاه‌مدت بماند.",
      "حتی اگر یک کلمه را فراموش کردید، مکث نکنید؛ روانی کلام (Oral Fluency) نمره بسیار بالایی دارد.",
    ],
    shablons: [
      {
        label: "3-Chunk Memory Strategy",
        phrase:
          "[1] All new warehouse employees / [2] must attend the safety orientation / [3] before operating heavy machinery.",
        fa: "تکنیک تقسیم جمله ۱۳ کلمه‌ای به ۳ بخش معنایی",
      },
    ],
    suggestedVocab: [
      { word: "safety orientation", fa: "جلسه توجیهی ایمنی" },
      { word: "heavy machinery", fa: "ماشین‌آلات سنگین" },
    ],
    nativeSampleTranscript:
      "All new warehouse employees must attend the safety orientation before operating heavy machinery.",
  },
  {
    id: "pte-di-s1",
    taskId: "3",
    exam: "PTE Core",
    taskBadge: "PTE Core • Describe Image",
    taskTitle: "Describe Image (Chart & Data Analysis)",
    faTaskTitle: "توصیف نمودار و استخراج روندهای کلیدی در ۴۰ ثانیه",
    subjectTitle: "Canadian Urban Commuter Modes (2015 vs. 2025)",
    faSubjectTitle: "نمودار مقایسه‌ای روش‌های حمل‌ونقل شهری در کانادا",
    prepSeconds: 25,
    recordSeconds: 40,
    promptText:
      "Look at the chart below. In 25 seconds, please speak into the microphone and describe in detail what the chart is showing. You will have 40 seconds to give your response.",
    faPromptTranslation:
      "به نمودار زیر دقت کنید. پس از ۲۵ ثانیه آمادگی، در مدت ۴۰ ثانیه عنوان نمودار، بالاترین و پایین‌ترین مقادیر و نتیجه‌گیری کلی را بیان کنید.",
    visualType: "bar_chart",
    imageKeyElements: [
      "Title: Canadian Urban Commuter Modes comparing 2015 and 2025",
      "Private Car dropped significantly from 62% in 2015 to 44% in 2025",
      "Public Transit increased sharply from 28% in 2015 to 41% in 2025",
      "Cycling and E-Mobility doubled from 5% to 10%",
      "Walking remained steady at 5% in both years",
    ],
    tipsFa: [
      "در Describe Image زمان فقط ۴۰ ثانیه است: ۱) معرفی عنوان نمودار، ۲) اشاره به بیشترین تغییر (کاهش خودرو شخصی از ۶۲٪ به ۴۴٪ و رشد حمل‌ونقل عمومی به ۴۱٪)، ۳) جمله نتیجه‌گیری (Overall...).",
    ],
    shablons: [
      {
        label: "Introduction",
        phrase:
          "The bar chart illustrates the percentage breakdown of Canadian urban commuter modes between 2015 and 2025.",
        fa: "جمله شروع استاندارد برای معرفی نمودار",
      },
      {
        label: "Key Trend & Extremes",
        phrase:
          "Most notably, private car usage declined from 62 percent to 44 percent, whereas public transit surged from 28 percent to 41 percent.",
        fa: "بیان بالاترین و مهم‌ترین تغییرات عددی",
      },
      {
        label: "Conclusion",
        phrase:
          "Overall, the chart demonstrates a clear shift away from personal vehicles toward sustainable public and active transportation.",
        fa: "نتیجه‌گیری یک‌خطی برای تکمیل ساختار",
      },
    ],
    suggestedVocab: [
      { word: "illustrates / depicts", fa: "نشان می‌دهد" },
      { word: "declined sharply", fa: "به‌شدت کاهش یافت" },
      { word: "surged / rose", fa: "افزایش یافت" },
      { word: "remained stable at", fa: "ثابت ماند رویِ" },
    ],
    nativeSampleTranscript:
      "The bar chart illustrates the percentage breakdown of Canadian urban commuter modes comparing the years 2015 and 2025. Most notably, commuting by private car declined significantly from 62 percent in 2015 to 44 percent in 2025. Conversely, public transit usage surged from 28 percent to 41 percent over the same decade. Meanwhile, cycling and micro-mobility doubled from 5 percent to 10 percent, while walking remained stable at 5 percent. Overall, the data demonstrates a clear transition away from private vehicles toward public and sustainable transit.",
  },
  {
    id: "pte-rs-s1",
    taskId: "3",
    exam: "PTE Core",
    taskBadge: "PTE Core • Respond to a Situation",
    taskTitle: "Respond to a Situation (Workplace & Everyday)",
    faTaskTitle: "پاسخ فوری و موقعیت‌محور به یک سناریوی واقعی",
    subjectTitle: "Requesting an Extension on a Client Report",
    faSubjectTitle: "درخواست تمدید مهلت تحویل گزارش از مدیر پروژه",
    prepSeconds: 20,
    recordSeconds: 40,
    promptText:
      "You are working on a quarterly financial report due this Friday, but the accounting department has not yet sent you the final sales figures. You walk into your supervisor's office. What would you say to explain the situation and propose a solution?",
    faPromptTranslation:
      "شما در حال تهیه گزارش مالی فصلی هستید که موعد تحویل آن این جمعه است، اما بخش حسابداری هنوز آمار نهایی فروش را ارسال نکرده است. وارد دفتر سرپرست خود می‌شوید؛ وضعیت را چگونه توضیح می‌دهید و چه راه‌حلی پیشنهاد می‌کنید؟",
    visualType: "none",
    tipsFa: [
      "لحن حرفه‌ای و محترمانه داشته باشید، علت تاخیر را شفاف بگویید و یک راه‌حل جایگزین (تحویل نسخه پیش‌نویس در جمعه و نسخه نهایی در دوشنبه) پیشنهاد دهید.",
    ],
    shablons: [
      {
        label: "Polite Interruption",
        phrase:
          "Hi David, do you have a quick moment? I wanted to give you a brief update regarding the quarterly financial report due this Friday.",
        fa: "شروع حرفه‌ای برای صحبت با مدیر",
      },
      {
        label: "Proposing Solution",
        phrase:
          "Would it be acceptable if I submit the preliminary draft by Friday afternoon and finalize the remaining charts first thing Monday morning?",
        fa: "پیشنهاد راه‌حل عملی",
      },
    ],
    suggestedVocab: [
      { word: "preliminary draft", fa: "نسخه پیش‌نویس اولیه" },
      { word: "pending figures", fa: "آمارهای در انتظار دریافت" },
      { word: "keep you in the loop", fa: "در جریان قرار دادن شما" },
    ],
    nativeSampleTranscript:
      "Hi David, do you have a quick moment? I wanted to keep you in the loop regarding the quarterly financial report scheduled for this Friday. I've already completed eighty percent of the analysis, but I'm still waiting on the final sales figures from the accounting department, which won't be released until Friday afternoon. Would it be acceptable if I send you the preliminary draft on Friday and deliver the finalized report by Monday morning at nine?",
  },

  // =========================================================================
  // 3. TCF CANADA EXPRESSION ORALE
  // =========================================================================
  {
    id: "tcf-t1-s1",
    taskId: "1",
    exam: "TCF",
    taskBadge: "TCF Canada • Expression Orale — Tâche 1",
    taskTitle: "Tâche 1 : Entretien dirigé (Sans préparation)",
    faTaskTitle: "تسک ۱: مصاحبه و معرفی خود بدون زمان آمادگی (۲ دقیقه)",
    subjectTitle: "Parcours personnel, professionnel et projet au Canada",
    faSubjectTitle: "معرفی سوابق تحصیلی، شغلی، علایق و هدف مهاجرت به کانادا",
    prepSeconds: 0,
    recordSeconds: 120,
    promptText:
      "Dans cette première tâche, l'examinateur vous demande de vous présenter : parlez de votre parcours d'études, de votre profession actuelle, de vos loisirs et des raisons qui motivent votre projet d'immigration au Canada.",
    faPromptTranslation:
      "در تسک اول (بدون زمان آمادگی)، خودتان را معرفی کنید: از تحصیلات، شغل فعلی، سرگرمی‌ها و دلایل انتخاب کانادا برای زندگی و کار صحبت کنید.",
    visualType: "none",
    tipsFa: [
      "در تسک ۱ برای رسیدن به NCLC 7+ باید حتماً از ۳ زمان مختلف (گذشته Passé composé / Imparfait برای تحصیلات، حال برای شغل فعلی، و آینده/شرطی Conditionnel برای برنامه‌های کانادا) استفاده کنید.",
      "جملات را با حروف ربط منطقی (Tout d'abord, En ce qui concerne, Par ailleurs, Quant à mon projet d'avenir) به هم پیوند دهید.",
    ],
    shablons: [
      {
        label: "Introduction Structurée",
        phrase:
          "Bonjour ! Tout d'abord, permettez-moi de me présenter. Je m'appelle... et je suis actuellement ingénieur(e) dans le secteur...",
        fa: "شروع ساختاریافته و رسمی",
      },
      {
        label: "Parcours Passé",
        phrase:
          "Sur le plan académique, j'ai obtenu mon master en... il y a cinq ans, ce qui m'a permis d'acquérir une solide expérience.",
        fa: "توضیح سوابق گذشته با Passé composé و ضمیر موصولی ce qui",
      },
      {
        label: "Projet au Canada (Conditionnel)",
        phrase:
          "Quant à mes projets d'avenir, je souhaiterais m'établir au Canada afin de donner un nouvel élan à ma carrière.",
        fa: "بیان هدف مهاجرت با Conditionnel و عبارت سطح بالا",
      },
    ],
    suggestedVocab: [
      { word: "donner un nouvel élan à", fa: "جان و شتاب تازه بخشیدن به" },
      { word: "sur le plan professionnel", fa: "از نظر شغلی / حرفه‌ای" },
      { word: "s'épanouir", fa: "شکوفا شدن / رشد کردن" },
      { word: "bilinguisme", fa: "دوزبانگی" },
    ],
    nativeSampleTranscript:
      "Bonjour ! Tout d'abord, permettez-moi de me présenter brièvement. Je m'appelle Arash et j'exerce actuellement en tant qu'analyste de données depuis maintenant quatre ans. Sur le plan académique, j'ai obtenu un master en informatique, ce qui m'a permis de travailler sur plusieurs projets internationaux. En dehors de mon travail, je suis passionné par la randonnée en montagne et la photographie. Quant à mon projet d'immigration, je souhaiterais m'établir au Canada, et plus particulièrement à Montréal ou à Ottawa, afin de donner un nouvel élan à ma carrière dans un environnement multiculturel et francophone.",
  },
  {
    id: "tcf-t2-s1",
    taskId: "2",
    exam: "TCF",
    taskBadge: "TCF Canada • Expression Orale — Tâche 2",
    taskTitle: "Tâche 2 : Exercice en interaction (Jeu de rôle)",
    faTaskTitle: "تسک ۲: ایفای نقش و پرسش‌گری از ممتحن (۲ دقیقه آمادگی، ۳.۵ دقیقه مکالمه)",
    subjectTitle: "S'inscrire dans un club de sport municipal",
    faSubjectTitle: "پرسیدن سوالات دقیق برای ثبت‌نام در باشگاه ورزشی محله",
    prepSeconds: 120,
    recordSeconds: 210,
    promptText:
      "Jeu de rôle : Vous venez d'emménager dans une nouvelle ville au Canada. Vous souhaitez vous inscrire dans un complexe sportif municipal. Vous posez des questions à l'employé(e) d'accueil (horaires, activités proposées, tarifs, abonnements, équipements requis, cours d'essai).",
    faPromptTranslation:
      "ایفای نقش: شما به تازگی وارد شهر جدیدی در کانادا شده‌اید و می‌خواهید در مجموعه ورزشی شهرداری ثبت‌نام کنید. از مسئول پذیرش درباره ساعات کاری، رشته‌های ورزشی، شهریه، تخفیف‌ها، تجهیزات لازم و جلسه آزمایشی سوال بپرسید.",
    visualType: "none",
    tipsFa: [
      "در تسک ۲ باید حداقل ۸ تا ۱۲ سوال متنوع و منطقی بپرسید.",
      "از یک فرم تکراری سوال نپرسید؛ ترکیبی از Inversion (Proposez-vous... ?)، جملات محترمانه شرطی (Auriez-vous l'amabilité de m'indiquer... ? / Pourriez-vous me préciser... ?) به کار ببرید.",
    ],
    shablons: [
      {
        label: "Entrée en matière polie",
        phrase:
          "Bonjour monsieur/madame, je viens tout juste d'emménager dans le quartier et j'aimerais obtenir quelques renseignements au sujet de votre club sportif.",
        fa: "شروع محترمانه مکالمه و معرفی سناریو",
      },
      {
        label: "Question sur les tarifs",
        phrase:
          "Pourriez-vous me préciser quelles sont vos formules d'abonnement et si vous accordez des réductions annuelles ?",
        fa: "سوال سطح بالا درباره تعرفه‌ها و تخفیف‌ها",
      },
      {
        label: "Question sur l'essai",
        phrase:
          "Serait-il possible de participer à une séance d'essai gratuite avant de m'engager définitivement ?",
        fa: "سوال درباره جلسه آزمایشی با ساختار شرطی",
      },
    ],
    suggestedVocab: [
      { word: "formule d'abonnement", fa: "طرح اشتراک / عضویت" },
      { word: "séance d'essai", fa: "جلسه آزمایشی" },
      { word: "certificat médical", fa: "گواهی سلامت پزشکی" },
      { word: "créneaux horaires", fa: "بازه‌های زمانی" },
    ],
    examinerRoleplayReplies: [
      {
        questionTopic: "Horaires & Ouverture (ساعات کاری)",
        examinerResponse:
          "Notre complexe est ouvert tous les jours de 6h00 à 22h00 en semaine, et de 8h00 à 20h00 la fin de semaine.",
        faTranslation:
          "مجموعه ما همه روزه در طول هفته از ۶ صبح تا ۱۰ شب و آخر هفته‌ها از ۸ صبح تا ۸ شب باز است.",
      },
      {
        questionTopic: "Tarifs & Abonnements (شهریه و تخفیف)",
        examinerResponse:
          "L'abonnement mensuel coûte 55 dollars, mais si vous optez pour le forfait annuel, vous bénéficiez d'une réduction de 20 %.",
        faTranslation:
          "اشتراک ماهانه ۵۵ دلار است، اما اگر بسته سالانه را انتخاب کنید از ۲۰٪ تخفیف بهره‌مند می‌شوید.",
      },
      {
        questionTopic: "Séance d'essai & Équipement (جلسه آزمایشی و تجهیزات)",
        examinerResponse:
          "Tout à fait ! La première séance découverte est gratuite sur réservation. Vous devez simplement apporter des chaussures de sport propres et une serviette.",
        faTranslation:
          "کاملاً! جلسه اول آزمایشی با رزرو قبلی رایگان است. فقط کافی است کفش ورزشی تمیز و حوله همراه داشته باشید.",
      },
    ],
    nativeSampleTranscript:
      "Bonjour madame, excusez-moi de vous déranger. Je viens tout juste de m'installer dans le quartier et je souhaiterais m'inscrire à votre complexe sportif. Tout d'abord, pourriez-vous m'indiquer quelles sont les activités collectives que vous proposez cette saison, notamment en natation ou en yoga ? Par ailleurs, quels sont vos horaires d'ouverture en soirée et la fin de semaine ? En ce qui concerne les tarifs, auriez-vous l'amabilité de me préciser le coût d'un abonnement mensuel ainsi que les réductions éventuelles pour un engagement annuel ? Enfin, serait-il possible d'effectuer une séance d'essai gratuite et faut-il fournir un certificat médical lors de l'inscription ? Je vous remercie vivement pour toutes ces précisions.",
  },
  {
    id: "tcf-t3-s1",
    taskId: "3",
    exam: "TCF",
    taskBadge: "TCF Canada • Expression Orale — Tâche 3",
    taskTitle: "Tâche 3 : Expression d'un point de vue (Sans préparation)",
    faTaskTitle: "تسک ۳: بیان دیدگاه و استدلال درباره یک موضوع اجتماعی (۴.۵ دقیقه)",
    subjectTitle: "Le télétravail améliore-t-il réellement la qualité de vie ?",
    faSubjectTitle: "آیا دورکاری واقعاً کیفیت زندگی و تعادل کار و زندگی را بهبود می‌بخشد؟",
    prepSeconds: 0,
    recordSeconds: 270,
    promptText:
      "Certaines personnes estiment que la généralisation du télétravail constitue un progrès majeur pour le bien-être des salariés, tandis que d'autres craignent qu'elle n'entraîne un isolement social et un brouillage des frontières entre vie privée et vie professionnelle. Quel est votre avis sur la question ?",
    faPromptTranslation:
      "برخی معتقدند گسترش دورکاری پیشرفت بزرگی برای رفاه کارکنان است، در حالی که برخی دیگر نگران انزوای اجتماعی و از بین رفتن مرز میان زندگی شخصی و کاری هستند. نظر شما چیست؟",
    visualType: "none",
    tipsFa: [
      "ساختار ۴ بخشی را رعایت کنید: ۱) طرح موضوع (Introduction)، ۲) مزایای دورکاری همراه با مثال، ۳) معایب و خطرات انزوا، ۴) نتیجه‌گیری متعادل (مدل ترکیبی Hybride).",
      "برای کسب NCLC 9+ از وجه التزامی (Bien qu'il soit évident que...) و حروف ربط پیشرفته (Force est de constater que, En revanche, En définitive) استفاده کنید.",
    ],
    shablons: [
      {
        label: "Problématisation",
        phrase:
          "La question que vous soulevez est tout à fait d'actualité, car le télétravail a profondément bouleversé notre rapport au monde professionnel.",
        fa: "شروع تحلیلی و سطح C1 برای تسک ۳",
      },
      {
        label: "Nuance au Subjonctif",
        phrase:
          "Bien que le travail à distance offre une flexibilité indéniable, il n'en demeure pas moins qu'il peut engendrer un sentiment d'isolement.",
        fa: "جمله دوجانبه با Subjonctif (تضمین نمره گرامر بالا)",
      },
    ],
    suggestedVocab: [
      { word: "bouleverser", fa: "دگرگون کردن" },
      { word: "le modèle hybride", fa: "مدل ترکیبی (حضوری + دورکاری)" },
      { word: "la cohésion d'équipe", fa: "انسجام و همدلی تیمی" },
      { word: "en définitive", fa: "در نهایت" },
    ],
    nativeSampleTranscript:
      "La question que vous soulevez est tout à fait d'actualité, car l'essor du télétravail a profondément bouleversé l'organisation des entreprises. D'une part, force est de constater que le travail à distance présente des avantages considérables. Il permet notamment d'éliminer les longs trajets quotidiens dans les embouteillages, ce qui réduit le stress et favorise l'équilibre familial. Cependant, bien que cette autonomie soit précieuse, il convient de nuancer ce constat. En effet, le télétravail exclusif risque d'affaiblir la cohésion d'équipe et d'effacer la frontière entre le temps de repos et les obligations professionnelles. En définitive, je suis convaincu que le modèle hybride—combinant deux ou trois jours au bureau et le reste à domicile—représente le compromis idéal.",
  },

  // =========================================================================
  // 4. TEF CANADA EXPRESSION ORALE
  // =========================================================================
  {
    id: "tef-sa-s1",
    taskId: "1",
    exam: "TEF",
    taskBadge: "TEF Canada • Expression Orale — Section A",
    taskTitle: "Section A : Obtenir des renseignements (Annonce)",
    faTaskTitle: "بخش A: پرسیدن حدود ۱۰ سوال دقیق درباره یک آگهی (۵ دقیقه)",
    subjectTitle: "Annonce : Séjour Éco-Aventure au Parc de la Mauricie",
    faSubjectTitle: "آگهی تور طبیعت‌گردی و ماجراجویی در کبک",
    prepSeconds: 60,
    recordSeconds: 300,
    promptText:
      "Vous avez lu cette petite annonce dans un journal francophone. Vous téléphonez aux organisateurs pour obtenir davantage de renseignements. Posez une dizaine de questions variées sur le programme, l'hébergement, le transport, les tarifs et l'équipement.",
    faPromptTranslation:
      "این آگهی را در روزنامه دیده‌اید. با برگزارکنندگان تماس می‌گیرید تا اطلاعات بیشتری کسب کنید. حدود ۱۰ سوال متنوع درباره برنامه سفر، محل اقامت، رفت‌وآمد، هزینه‌ها و تجهیزات بپرسید.",
    visualType: "flyer_ad",
    flyerDetails: {
      headline: "🌿 SÉJOUR ÉCO-AVENTURE EN MAURICIE (QUÉBEC)",
      subheadline:
        "Vivez un week-end inoubliable au cœur de la forêt boréale !",
      bullets: [
        "Canoë-kayak, randonnée guidée et observation de la faune",
        "Hébergement écologique en pleine nature",
        "Repas du terroir inclus • Groupes réduits",
        "Tarifs spéciaux pour familles et étudiants",
      ],
      contact: "Info & Réservation : 514-555-0192 (Agence Boréale)",
    },
    tipsFa: [
      "در بخش A آزمون TEF باید یک مکالمه تلفنی واقعی را آغاز کنید (Allô bonjour, je vous appelle au sujet de votre annonce...).",
      "سوالات خود را حول محورهای آگهی دسته‌بندی کنید تا به عدد ۱۰ سوال برسید.",
    ],
    shablons: [
      {
        label: "Appel Téléphonique (Ouverture)",
        phrase:
          "Allô, bonjour ! Je viens de tomber sur votre annonce concernant le séjour éco-aventure en Mauricie et j'aimerais avoir quelques précisions.",
        fa: "شروع استاندارد تماس تلفنی در TEF Section A",
      },
    ],
    suggestedVocab: [
      { word: "le covoiturage / la navette", fa: "هم‌سفری خودرویی / سرویس شاتل" },
      { word: "tout compris", fa: "تمام‌شمول (فول‌برد)" },
      { word: "un acompte", fa: "پیش‌پرداخت / بیعانه" },
    ],
    examinerRoleplayReplies: [
      {
        questionTopic: "Hébergement & Confort (نوع اقامتگاه)",
        examinerResponse:
          "Nous logeons les participants dans des éco-chalets en bois chauffés au solaire, équipés de lits confortables et de douches à l'eau chaude.",
        faTranslation:
          "ما شرکت‌کنندگان را در کلبه‌های چوبی بوم‌گردی با گرمایش خورشیدی، تخت‌های راحت و دوش آب گرم اسکان می‌دهیم.",
      },
      {
        questionTopic: "Transport & Départ (حمل‌ونقل و حرکت)",
        examinerResponse:
          "Une navette électrique part du centre-ville de Montréal le vendredi à 17h30. Le trajet dure environ deux heures.",
        faTranslation:
          "یک مینی‌بوس برقی روز جمعه ساعت ۱۷:۳۰ از مرکز شهر مونترال حرکت می‌کند و مسیر حدود دو ساعت طول می‌کشد.",
      },
      {
        questionTopic: "Tarifs, Réductions & Annulation (هزینه و شرایط کنسلی)",
        examinerResponse:
          "Le forfait tout compris est à 290 dollars par adulte, avec un rabais de 15 % pour les étudiants et les familles. Vous pouvez annuler sans frais jusqu'à 72 heures avant le départ.",
        faTranslation:
          "بسته کامل برای هر بزرگسال ۲۹۰ دلار است و ۱۵٪ تخفیف برای دانشجویان و خانواده‌ها دارد. تا ۷۲ ساعت قبل از حرکت امکان لغو رایگان وجود دارد.",
      },
    ],
    nativeSampleTranscript:
      "Allô, bonjour ! Je vous appelle car je viens de voir votre annonce concernant le séjour éco-aventure en Mauricie et cette offre m'intéresse énormément. Auriez-vous quelques minutes pour répondre à mes questions ? Tout d'abord, quel type d'hébergement écologique proposez-vous exactement : s'agit-il de chalets en bois ou de tentes équipées ? Par ailleurs, le transport depuis Montréal est-il inclus dans le forfait ou prévoyez-vous une navette ? Concernant les activités de canoë-kayak, fournissez-vous tout le matériel de sécurité ? Enfin, quel est le tarif exact par personne et quelles sont les modalités d'annulation en cas de mauvais temps ?",
  },
  {
    id: "tef-sb-s1",
    taskId: "2",
    exam: "TEF",
    taskBadge: "TEF Canada • Expression Orale — Section B",
    taskTitle: "Section B : Convaincre un ami (Argumentation)",
    faTaskTitle: "بخش B: متقاعد کردن یک دوست مردد با استدلال‌های قوی (۱۰ دقیقه)",
    subjectTitle: "Convaincre un ami de participer à une journée de reboisement",
    faSubjectTitle: "متقاعد کردن دوستتان برای شرکت در برنامه درخت‌کاری آخر هفته",
    prepSeconds: 60,
    recordSeconds: 600,
    promptText:
      "Vous avez lu une affiche invitant les citoyens à une journée bénévole de plantation d'arbres suivie d'un pique-nique communautaire. Vous essayez de convaincre votre ami(e) d'y participer avec vous ce dimanche.",
    faPromptTranslation:
      "پوستری درباره روز داوطلبانه درخت‌کاری همراه با پیک‌نیک محلی دیده‌اید. تلاش کنید دوست خود را که کمی مردد است متقاعد کنید این یکشنبه همراه شما شرکت کند.",
    visualType: "none",
    tipsFa: [
      "در بخش B آزمون TEF لحن شما باید دوستانه (Tutoiement: Tu) باشد و در برابر بهانه‌های ممتحن (خستگی، هوا، نداشتن تجربه) راه‌حل و استدلال فوری بیاورید.",
    ],
    shablons: [
      {
        label: "Accroche Amicale",
        phrase:
          "Salut Camille ! Dis-moi, tu as prévu quelque chose ce dimanche ? J'ai découvert une initiative géniale qui devrait vraiment te plaire !",
        fa: "شروع صمیمی با ضمیر Tu برای TEF Section B",
      },
      {
        label: "Réfutation d'une objection",
        phrase:
          "Je comprends tout à fait que tu veuilles te reposer, mais justement, passer quelques heures au grand air nous fera le plus grand bien !",
        fa: "پاسخ هوشمندانه به بهانه خستگی دوست",
      },
    ],
    suggestedVocab: [
      { word: "joindre l'utile à l'agréable", fa: "هم فال و هم تماشا (ترکیب کار مفید و تفریح)" },
      { word: "au grand air", fa: "در هوای آزاد" },
      { word: "convivial", fa: "صمیمی و دلپذیر" },
    ],
    examinerRoleplayReplies: [
      {
        questionTopic: "Objection 1 : La fatigue de la semaine (بهانه خستگی)",
        examinerResponse:
          "Franchement, j'ai eu une semaine épuisante au bureau. Le dimanche matin, j'ai juste envie de faire la grasse matinée !",
        faTranslation:
          "صادقانه بگویم هفته بسیار خسته‌کننده‌ای در سر کار داشتم و یکشنبه صبح فقط دلم می‌خواهد تا دیروقت بخوابم!",
      },
      {
        questionTopic: "Objection 2 : Le manque d'expérience et de matériel (نداشتن تجربه و ابزار)",
        examinerResponse:
          "En plus, je n'y connais rien en jardinage et je n'ai même pas de pelle ni de gants chez moi.",
        faTranslation:
          "علاوه بر این، من هیچ سررشته‌ای از باغبانی ندارم و حتی بیلچه یا دستکش هم در خانه ندارم.",
      },
      {
        questionTopic: "Objection 3 : La météo et le transport (نگرانی بابت آب‌وهوا و مسیر)",
        examinerResponse:
          "Et s'il pleut dimanche ? En plus, le parc régional est assez loin et ma voiture est au garage.",
        faTranslation:
          "اگر یکشنبه باران ببارد چه؟ تازه پارک منطقه‌ای خیلی دور است و ماشین من هم در تعمیرگاه است.",
      },
    ],
    nativeSampleTranscript:
      "Salut Camille ! Dis-moi, tu es libre ce dimanche ? Je viens de voir une affiche pour une journée citoyenne de reboisement au parc régional, et j'ai tout de suite pensé à toi ! Je sais que tu as eu une semaine chargée au bureau, mais justement, c'est l'occasion rêvée de joindre l'utile à l'agréable en prenant un grand bol d'air frais. En plus, tout l'équipement est fourni sur place et la matinée se termine par un grand pique-nique convivial avec des produits locaux. Allez, laisse-toi tenter, je passe te chercher en voiture à neuf heures !",
  },
];

export function getSpeakingQuestionsByExam(exam: ExamType): SpeakingQuestion[] {
  return SPEAKING_QUESTIONS_BANK.filter((q) => q.exam === exam);
}

export function getSpeakingQuestionById(
  subjectId: string,
  exam?: ExamType
): SpeakingQuestion {
  const exact = SPEAKING_QUESTIONS_BANK.find((q) => q.id === subjectId);
  if (exact) return exact;
  if (exam) {
    const firstForExam = SPEAKING_QUESTIONS_BANK.find((q) => q.exam === exam);
    if (firstForExam) return firstForExam;
  }
  return SPEAKING_QUESTIONS_BANK[0];
}

