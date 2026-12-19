import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getModelRoutingConfig } from "@/lib/modelRouter";
import {
  enrichPteQuestionItem,
  type PteModuleSlug,
  type PteQuestionItem,
  type PteSkill,
} from "@/lib/pteCoreData";

function buildModuleSchemaPrompt(moduleSlug: PteModuleSlug): string {
  switch (moduleSlug) {
    case "read-aloud":
      return `Generate a realistic PTE Core "Read Aloud" item (45–60 words, Canadian workplace/environment/civic theme).
Return JSON:
{
  "title": string,
  "faTitle": string (Persian translation of title),
  "levelBadge": "CLB 9+",
  "prepSeconds": 35,
  "recordOrWorkSeconds": 40,
  "readAloudOrAudioText": string (45-60 words),
  "scoringNotesFa": string (Persian pronunciation & chunking advice)
}`;

    case "repeat-sentence":
      return `Generate a realistic PTE Core "Repeat Sentence" item (11–14 words, workplace/campus/community announcement).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9",
  "prepSeconds": 3,
  "recordOrWorkSeconds": 15,
  "readAloudOrAudioText": string (11-14 words),
  "scoringNotesFa": string (Persian memory chunking & intonation tip)
}`;

    case "describe-image":
      return `Generate a realistic PTE Core "Describe Image" bar or line chart item on a Canadian topic.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "prepSeconds": 25,
  "recordOrWorkSeconds": 40,
  "chartData": {
    "chartType": "bar",
    "chartTitle": string,
    "unitLabel": string,
    "series1Name": "2020",
    "series2Name": "2026",
    "series": [
      { "label": string, "value1": number, "value2": number },
      { "label": string, "value1": number, "value2": number },
      { "label": string, "value1": number, "value2": number },
      { "label": string, "value1": number, "value2": number }
    ]
  },
  "keyPoints": [string, string, string],
  "modelAnswer": string,
  "scoringNotesFa": string
}`;

    case "respond-to-situation":
      return `Generate a realistic PTE Core "Respond to a Situation" workplace or housing scenario (20s prep, 40s record).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "prepSeconds": 20,
  "recordOrWorkSeconds": 40,
  "promptText": string,
  "faPromptTranslation": string,
  "readAloudOrAudioText": string (same as promptText),
  "modelAnswer": string,
  "scoringNotesFa": string
}`;

    case "summarize-written-text":
      return `Generate a realistic PTE Core "Summarize Written Text" item (150–190 word passage, summary must be 25–50 words).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 600,
  "wordMin": 25,
  "wordMax": 50,
  "passageText": string (150-190 words),
  "keyPoints": [string, string, string],
  "modelAnswer": string (30-42 words),
  "scoringNotesFa": string
}`;

    case "write-email":
      return `Generate a realistic PTE Core "Write Email" prompt (80–120 words, 9 minutes, 3 bullet points).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 540,
  "wordMin": 80,
  "wordMax": 120,
  "promptText": string,
  "faPromptTranslation": string,
  "emailBullets": [string, string, string],
  "modelAnswer": string (90-115 words),
  "scoringNotesFa": string
}`;

    case "rw-fill-blanks":
      return `Generate a realistic PTE Core "Reading & Writing: Fill in the Blanks" passage with 4 inline blanks marked as {{1}}, {{2}}, {{3}}, {{4}}.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 180,
  "clozePassage": string (containing {{1}}, {{2}}, {{3}}, {{4}}),
  "dropdownBlanks": [
    { "blankNumber": 1, "options": [string, string, string, string], "correctIdx": number, "explanationEn": string, "explanationFa": string },
    { "blankNumber": 2, "options": [string, string, string, string], "correctIdx": number, "explanationEn": string, "explanationFa": string },
    { "blankNumber": 3, "options": [string, string, string, string], "correctIdx": number, "explanationEn": string, "explanationFa": string },
    { "blankNumber": 4, "options": [string, string, string, string], "correctIdx": number, "explanationEn": string, "explanationFa": string }
  ],
  "scoringNotesFa": string
}`;

    case "r-fill-blanks":
      return `Generate a realistic PTE Core "Reading: Fill in the Blanks" passage with 4 blanks marked {{1}}, {{2}}, {{3}}, {{4}} and a wordBankOptions array of 8 words (the 4 correct words + 4 distractors).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 150,
  "clozePassage": string (containing {{1}}, {{2}}, {{3}}, {{4}}),
  "wordBankBlanks": [
    { "blankNumber": 1, "correctWord": string, "explanationFa": string },
    { "blankNumber": 2, "correctWord": string, "explanationFa": string },
    { "blankNumber": 3, "correctWord": string, "explanationFa": string },
    { "blankNumber": 4, "correctWord": string, "explanationFa": string }
  ],
  "wordBankOptions": [string, string, string, string, string, string, string, string],
  "scoringNotesFa": string
}`;

    case "reorder-paragraphs":
      return `Generate a realistic PTE Core "Reorder Paragraphs" item with 4 scrambled sentences where correctPosition is 0, 1, 2, 3.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 150,
  "reorderItems": [
    { "id": "ai-ro-1", "text": string, "correctPosition": 2 },
    { "id": "ai-ro-2", "text": string, "correctPosition": 0 },
    { "id": "ai-ro-3", "text": string, "correctPosition": 3 },
    { "id": "ai-ro-4", "text": string, "correctPosition": 1 }
  ],
  "scoringNotesFa": string
}`;

    case "summarize-spoken-text":
      return `Generate a realistic PTE Core "Summarize Spoken Text" item (65-85 word audio script, 20-30 word summary).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 480,
  "wordMin": 20,
  "wordMax": 30,
  "readAloudOrAudioText": string (65-85 words),
  "keyPoints": [string, string],
  "modelAnswer": string (22-28 words),
  "scoringNotesFa": string
}`;

    case "listening-fill-blanks":
      return `Generate a realistic PTE Core "Listening: Fill in the Blanks" item with a full readAloudOrAudioText and a clozePassage containing {{1}}, {{2}}, {{3}}, {{4}}.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 120,
  "readAloudOrAudioText": string,
  "clozePassage": string (same text with 4 words replaced by {{1}}, {{2}}, {{3}}, {{4}}),
  "listeningBlanks": [
    { "blankNumber": 1, "correctWord": string, "hintFa": string },
    { "blankNumber": 2, "correctWord": string, "hintFa": string },
    { "blankNumber": 3, "correctWord": string, "hintFa": string },
    { "blankNumber": 4, "correctWord": string, "hintFa": string }
  ],
  "scoringNotesFa": string
}`;

    case "answer-short-question":
      return `Generate a realistic PTE Core "Answer Short Question" item.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9",
  "prepSeconds": 2,
  "recordOrWorkSeconds": 10,
  "promptText": string (a 1-sentence general knowledge question),
  "faPromptTranslation": string,
  "readAloudOrAudioText": string (1-2 word answer),
  "modelAnswer": string,
  "scoringNotesFa": string
}`;

    case "mcm-reading":
      return `Generate a realistic PTE Core "Multiple Choice, Multiple Answers (MCM-R)" item with 2 correct options and 2 distractors.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 120,
  "passageText": string (90-120 words),
  "mcqQuestionPrompt": string,
  "mcqChoices": [
    { "id": "ai-mcm-1", "text": string, "isCorrect": true },
    { "id": "ai-mcm-2", "text": string, "isCorrect": true },
    { "id": "ai-mcm-3", "text": string, "isCorrect": false },
    { "id": "ai-mcm-4", "text": string, "isCorrect": false }
  ],
  "scoringNotesFa": string
}`;

    case "mcs-reading":
      return `Generate a realistic PTE Core "Multiple Choice, Single Answer (MCS-R)" item with 1 correct option and 3 distractors.
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9",
  "recordOrWorkSeconds": 75,
  "passageText": string (80-110 words),
  "mcqQuestionPrompt": string,
  "mcqChoices": [
    { "id": "ai-mcs-1", "text": string, "isCorrect": false },
    { "id": "ai-mcs-2", "text": string, "isCorrect": true },
    { "id": "ai-mcs-3", "text": string, "isCorrect": false },
    { "id": "ai-mcs-4", "text": string, "isCorrect": false }
  ],
  "scoringNotesFa": string
}`;

    case "write-from-dictation":
    default:
      return `Generate a realistic PTE Core "Write from Dictation" item (11–13 word sentence).
Return JSON:
{
  "title": string,
  "faTitle": string,
  "levelBadge": "CLB 9+",
  "recordOrWorkSeconds": 45,
  "readAloudOrAudioText": string (11-13 words),
  "faPromptTranslation": string,
  "scoringNotesFa": string
}`;
  }
}

function buildFallbackQuestion(
  moduleSlug: PteModuleSlug,
  skill: PteSkill
): PteQuestionItem {
  const uniqueId = `pte-ai-${moduleSlug}-${Date.now()}`;

  switch (moduleSlug) {
    case "read-aloud":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Municipal District Heating Networks",
        faTitle: "شبکه‌های گرمایش منطقه‌ای با بازیافت حرارت صنعتی (تولید شده با هوش مصنوعی)",
        levelBadge: "CLB 9+",
        prepSeconds: 35,
        recordOrWorkSeconds: 40,
        readAloudOrAudioText:
          "Modern district heating networks capture excess thermal energy from industrial data centers and redistribute it through insulated underground pipes to warm neighboring residential apartments. This collaborative approach significantly reduces municipal natural gas consumption while lowering winter heating expenses for urban families.",
        scoringNotesFa:
          "کلمات کلیدی برای تمرین تلفظ: thermal، redistribute، insulated، collaborative، consumption.",
      };

    case "repeat-sentence":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Laboratory Equipment Calibration",
        faTitle: "کالیبراسیون ماهانه تجهیزات آزمایشگاهی (تولید شده با AI)",
        levelBadge: "CLB 9+",
        prepSeconds: 3,
        recordOrWorkSeconds: 15,
        readAloudOrAudioText:
          "Technicians must calibrate all laboratory instruments before beginning the morning quality inspection.",
        scoringNotesFa:
          "۱۲ کلمه: جمله را به دو بخش Technicians must calibrate all laboratory instruments و before beginning the morning quality inspection تقسیم کنید.",
      };

    case "describe-image":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Provincial EV Charging Stations (2021 vs 2026)",
        faTitle: "رشد ایستگاه‌های شارژ خودروهای برقی در استان‌های کانادا (AI)",
        levelBadge: "CLB 9+",
        prepSeconds: 25,
        recordOrWorkSeconds: 40,
        chartData: {
          chartType: "bar",
          chartTitle: "Public Fast-Charging Stations by Province (2021 vs. 2026)",
          unitLabel: "Number of Stations (x100)",
          series1Name: "2021",
          series2Name: "2026",
          series: [
            { label: "Quebec", value1: 38, value2: 86 },
            { label: "British Columbia", value1: 32, value2: 79 },
            { label: "Ontario", value1: 29, value2: 74 },
            { label: "Alberta", value1: 14, value2: 42 },
          ],
        },
        keyPoints: [
          "Quebec leads with 8,600 stations in 2026, more than doubling from 3,800 in 2021",
          "British Columbia and Ontario follow closely at 7,900 and 7,400 stations respectively",
          "Alberta tripled its network from 1,400 to 4,200 stations",
        ],
        modelAnswer:
          "This bar chart compares the expansion of public EV fast-charging stations across four Canadian provinces between 2021 and 2026. Quebec holds the highest number of stations, surging from 38 hundred in 2021 to 86 hundred in 2026. British Columbia and Ontario also recorded substantial growth, reaching 79 hundred and 74 hundred stations respectively. Meanwhile, although Alberta started with the lowest base at 14 hundred, it tripled its infrastructure to 42 hundred by 2026. Overall, EV charging capacity has expanded dramatically nationwide.",
        scoringNotesFa:
          "اشاره به بالاترین مقدار (Quebec: 86)، بیشترین نرخ رشد نسبی (Alberta: 3x) و روند صعودی سراسری.",
      };

    case "respond-to-situation":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Rescheduling a Dental Hygienist Appointment",
        faTitle: "تغییر زمان نوبت دندانپزشکی به دلیل ماموریت کاری فوری (AI)",
        levelBadge: "CLB 9",
        prepSeconds: 20,
        recordOrWorkSeconds: 40,
        promptText:
          "You have a routine dental cleaning appointment scheduled for tomorrow at 2:00 PM, but your manager just assigned you to lead an urgent client training session at that exact time. Leave a voicemail for the clinic receptionist to explain the conflict and request an appointment next week.",
        faPromptTranslation:
          "شما فردا ساعت ۲ بعدازظهر نوبت جرم‌گیری دندانپزشکی دارید، اما مدیرتان به‌تازگی یک جلسه فوری آموزش مشتری در همان ساعت به شما محول کرده است. برای پذیرش کلینیک پیام صوتی بگذارید و درخواست نوبت در هفته آینده بدهید.",
        readAloudOrAudioText:
          "You have a routine dental cleaning appointment scheduled for tomorrow at 2:00 PM, but your manager just assigned you to lead an urgent client training session at that exact time. Leave a voicemail for the clinic receptionist to explain the conflict and request an appointment next week.",
        modelAnswer:
          "Hello, this is Sara calling regarding my dental cleaning appointment with Dr. Patel tomorrow, Thursday, at 2:00 PM. I sincerely apologize for the short notice, but my manager just scheduled an urgent client training session that I am required to lead tomorrow afternoon. Would it be possible to reschedule my appointment to next Tuesday or Wednesday morning before 11:00 AM? Please let me know if there is a cancellation fee, and call me back at 604-555-0192. Thank you!",
        scoringNotesFa:
          "معرفی نام و ساعت نوبت فعلی، عذرخواهی بابت اطلاع دیرهنگام (short notice) و پیشنهاد زمان جایگزین مشخص.",
      };

    case "summarize-written-text":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Community Solar Gardens for Apartment Renters",
        faTitle: "باغ‌های خورشیدی اشتراکی برای مستاجران آپارتمان‌ها (AI)",
        levelBadge: "CLB 9+",
        recordOrWorkSeconds: 600,
        wordMin: 25,
        wordMax: 50,
        passageText:
          "While single-family homeowners can easily install rooftop solar panels to lower their monthly utility bills, millions of Canadians living in high-rise rental apartments have historically been excluded from clean energy ownership. To bridge this gap, regional electricity cooperatives have launched community solar gardens on suburban brownfield land. Through this subscription model, apartment tenants lease a virtual share of a central solar array and receive direct credits on their monthly hydro invoices proportional to the electricity generated by their panels. Although initial subscription waitlists are long, energy regulators note that community solar democratizes renewable power without requiring tenants to modify their leased buildings.",
        keyPoints: [
          "Apartment renters cannot install rooftop panels, so cooperatives built community solar gardens",
          "Tenants lease virtual shares and receive direct monthly hydro bill credits",
          "The model democratizes renewable energy despite long initial waitlists",
        ],
        modelAnswer:
          "Community solar gardens allow apartment tenants to lease virtual shares of shared solar arrays and earn monthly electricity bill credits, expanding access to renewable energy without requiring building modifications.",
        scoringNotesFa:
          "نمونه پاسخ ۲۹ کلمه است و تمام اجزای کلیدی متن را در یک جمله منسجم پوشش می‌دهد.",
      };

    case "write-email":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Proposing a Bicycle Storage Room Upgrade",
        faTitle: "پیشنهاد ارتقای اتاق نگهداری دوچرخه به هیئت‌مدیره ساختمان (AI)",
        levelBadge: "CLB 9+",
        recordOrWorkSeconds: 540,
        wordMin: 80,
        wordMax: 120,
        promptText:
          "More residents in your condominium building are commuting by bicycle, and the basement bike rack is now overcrowded and insecure. Write an email to the Strata Council President, Mr. Arthur Pendelton (80–120 words), in which you:",
        faPromptTranslation:
          "تعداد ساکنانی که در ساختمان شما با دوچرخه تردد می‌کنند افزایش یافته و پارکینگ دوچرخه در زیرزمین شلوغ و ناایمن شده است. ایمیلی ۸۰ تا ۱۲۰ کلمه‌ای به رئیس هیئت‌مدیره ساختمان بنویسید:",
        emailBullets: [
          "Describe the current overcrowding and security issues in the bike room.",
          "Suggest installing vertical wall racks and a keycard lock.",
          "Explain how this upgrade can be funded and how it increases property value.",
        ],
        modelAnswer:
          "Dear Mr. Pendelton,\n\nI am writing on behalf of several cycling residents to highlight the severe overcrowding in our basement bicycle storage room. Currently, bikes are stacked against emergency exits, and the outdated padlock leaves expensive e-bikes vulnerable to theft.\n\nTo resolve this, I propose installing two-tier vertical wall racks, which would double our storage capacity, along with an electronic fob-access lock tied to our main security system.\n\nThis modest upgrade could be funded through our annual maintenance reserve and will significantly boost our building's appeal to eco-conscious buyers.\n\nBest regards,\nReza Tehrani",
        scoringNotesFa:
          "تعداد کلمات: ۹۴ کلمه. پوشش کامل هر ۳ بولت‌پوینت در ۳ پاراگراف کوتاه.",
      };

    case "rw-fill-blanks":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Predictive Maintenance in Wind Turbines",
        faTitle: "نگهداری پیش‌بینانه توربین‌های بادی با حسگرهای ارتعاشی (AI)",
        levelBadge: "CLB 9+",
        recordOrWorkSeconds: 180,
        clozePassage:
          "Offshore wind farms operate in harsh marine environments where unexpected mechanical failures can {{1}} costly repair expeditions. By embedding acoustic vibration sensors inside turbine gearboxes, engineers can detect microscopic wear months before a breakdown {{2}}. This predictive maintenance strategy allows utility operators to schedule part replacements during calm summer weather, {{3}} turbine uptime and extending the overall {{4}} of renewable energy assets.",
        dropdownBlanks: [
          {
            blankNumber: 1,
            options: ["trigger", "appease", "flatter", "hesitate"],
            correctIdx: 0,
            explanationEn: "'Trigger costly repair expeditions' means cause or set off expensive repairs.",
            explanationFa: "فعل «trigger» (باعث شدن / به راه انداختن) با خرابی‌های ناگهانی و تعمیرات پرهزینه هم‌نشین است.",
          },
          {
            blankNumber: 2,
            options: ["occurs", "consists", "belongs", "resides"],
            correctIdx: 0,
            explanationEn: "'Before a breakdown occurs' (happens) is the natural collocation.",
            explanationFa: "فعل لازم «occurs» (رخ دادن) هم‌نشین دقیق برای breakdown است.",
          },
          {
            blankNumber: 3,
            options: ["maximizing", "complaining", "forgetting", "shrinking"],
            correctIdx: 0,
            explanationEn: "'Maximizing turbine uptime' means achieving the highest possible operational time.",
            explanationFa: "عبارت «maximizing turbine uptime» به معنای به حداکثر رساندن زمان کارکرد مفید توربین است.",
          },
          {
            blankNumber: 4,
            options: ["longevity", "hostility", "curiosity", "fragility"],
            correctIdx: 0,
            explanationEn: "'Extending the overall longevity' means lengthening the lifespan of the equipment.",
            explanationFa: "کالوکیشن «extending the longevity» به معنای افزایش طول عمر مفید تجهیزات است.",
          },
        ],
        scoringNotesFa: "کالوکیشن‌های کلیدی: trigger costly repairs، breakdown occurs، و extend the longevity.",
      };

    case "r-fill-blanks":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Culinary Apprenticeships & Local Sourcing",
        faTitle: "آموزش آشپزی حرفه‌ای و تامین مواد اولیه از مزارع محلی (AI)",
        levelBadge: "CLB 9",
        recordOrWorkSeconds: 150,
        clozePassage:
          "Leading Canadian culinary institutes now integrate farm-to-table sustainability modules directly into their professional chef {{1}}. Students visit regional organic farms to understand seasonal crop {{2}} and learn how to utilize whole ingredients to minimize kitchen {{3}}. Graduates report that this hands-on training strengthens their partnerships with local agricultural {{4}}.",
        wordBankBlanks: [
          {
            blankNumber: 1,
            correctWord: "curriculum",
            explanationFa: "برنامه درسی و آموزشی سرآشپزان: «professional chef curriculum».",
          },
          {
            blankNumber: 2,
            correctWord: "cycles",
            explanationFa: "چرخه‌های فصلی کشت محصولات: «seasonal crop cycles».",
          },
          {
            blankNumber: 3,
            correctWord: "scraps",
            explanationFa: "به حداقل رساندن دورریز و پسماند آشپزخانه: «minimize kitchen scraps».",
          },
          {
            blankNumber: 4,
            correctWord: "producers",
            explanationFa: "تولیدکنندگان و کشاورزان محلی: «local agricultural producers».",
          },
        ],
        wordBankOptions: [
          "curriculum",
          "cycles",
          "scraps",
          "producers",
          "passengers",
          "vehicles",
          "ceilings",
          "penalties",
        ],
        scoringNotesFa: "توجه به معنا و هم‌نشینی‌های تخصصی آشپزی و کشاورزی.",
      };

    case "reorder-paragraphs":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: How Automated Snow-Plow Routing Works",
        faTitle: "مرتب‌سازی مراحل مسیریابی هوشمند برف‌روب‌های شهری (AI)",
        levelBadge: "CLB 9+",
        recordOrWorkSeconds: 150,
        reorderItems: [
          {
            id: "airo-3",
            text: "Using this live telemetry, central dispatch software dynamically recalculates plow routes to prioritize steep hospital access roads before secondary residential streets.",
            correctPosition: 2,
          },
          {
            id: "airo-1",
            text: "Winter snowstorms in Canadian cities require municipal fleets to clear thousands of kilometers of roadway within a narrow six-hour window.",
            correctPosition: 0,
          },
          {
            id: "airo-4",
            text: "As a result, emergency ambulances experience significantly fewer winter delays while municipal salt usage drops by fifteen percent.",
            correctPosition: 3,
          },
          {
            id: "airo-2",
            text: "To coordinate this massive operation, modern snowplows are equipped with GPS transponders and infrared pavement-temperature sensors.",
            correctPosition: 1,
          },
        ],
        scoringNotesFa:
          "ترتیب منطقی: ۱) معرفی چالش کلی برف‌روبی در شهرهای کانادا → ۲) To coordinate this massive operation (نصب GPS و سنسور دما) → ۳) Using this live telemetry (اشاره به داده‌های سنسور) → ۴) As a result (نتیجه نهایی).",
      };

    case "summarize-spoken-text":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated:Modular Battery Swapping for Delivery E-Bikes",
        faTitle: "ایستگاه‌های تعویض سریع باتری برای موتورسیکلت‌ها و دوچرخه‌های برقی پیک (AI)",
        levelBadge: "CLB 9+",
        recordOrWorkSeconds: 480,
        wordMin: 20,
        wordMax: 30,
        readAloudOrAudioText:
          "Urban food and parcel couriers using electric bicycles often lose valuable peak-hour income waiting three hours for depleted batteries to recharge. To solve this bottleneck, downtown mobility startups have installed automated battery-swapping cabinets at grocery stores and transit hubs. Couriers simply scan a smartphone app, slide their empty battery into a charging slot, and pull out a fully charged pack in under thirty seconds.",
        keyPoints: [
          "Delivery couriers lose income waiting hours for e-bike batteries to charge",
          "Automated swapping cabinets let riders exchange empty batteries for full ones in 30 seconds",
        ],
        modelAnswer:
          "Automated downtown battery-swapping cabinets allow electric-bike couriers to exchange depleted batteries for fully charged ones in thirty seconds, eliminating long charging delays.",
        scoringNotesFa:
          "تعداد کلمات نمونه استاندارد: ۲۲ کلمه (در بازه مجاز ۲۰ تا ۳۰ کلمه PTE Core).",
      };

    case "listening-fill-blanks":
      return {
        id: uniqueId,
        moduleSlug,
        skill,
        isAiGenerated: true,
        title: "AI Generated: Municipal Composting Bin Guidelines",
        faTitle: "راهنمای تفکیک زباله‌های تر و کمپوست شهری (AI)",
        levelBadge: "CLB 9",
        recordOrWorkSeconds: 120,
        readAloudOrAudioText:
          "To prevent unpleasant odors and wildlife intrusion, residents must line their green compost bins with certified biodegradable paper bags. Please remember that plastic grocery wrappers and styrofoam containers contaminate the organic processing facility and will result in collection refusal.",
        clozePassage:
          "To prevent unpleasant {{1}} and wildlife intrusion, residents must line their green compost bins with {{2}} biodegradable paper bags. Please remember that plastic grocery wrappers and styrofoam {{3}} contaminate the organic processing {{4}} and will result in collection refusal.",
        listeningBlanks: [
          { blankNumber: 1, correctWord: "odors", hintFa: "اسم جمع به معنای «بوهای نامطبوع»" },
          { blankNumber: 2, correctWord: "certified", hintFa: "صفت مفعولی به معنای «مورد تایید / استاندارد»" },
          { blankNumber: 3, correctWord: "containers", hintFa: "اسم جمع به معنای «ظروف»" },
          { blankNumber: 4, correctWord: "facility", hintFa: "اسم مفرد به معنای «مرکز / تاسیسات پردازش»" },
        ],
        scoringNotesFa: "دقت به s جمع در odors و containers و املای certified.",
      };

    case "answer-short-question":
      return enrichPteQuestionItem(
        {
          id: uniqueId,
          moduleSlug,
          skill,
          isAiGenerated: true,
          isCoreP: true,
          isMonthlyNew: true,
          title: "AI Generated: Instrument Measuring Atmospheric Pressure",
          faTitle: "ابزار سنجش فشار جو در هواشناسی (AI)",
          levelBadge: "CLB 9",
          prepSeconds: 2,
          recordOrWorkSeconds: 10,
          promptText:
            "What scientific instrument do meteorologists use to measure atmospheric pressure and predict weather changes?",
          faPromptTranslation:
            "هواشناسان از چه ابزار علمی برای اندازه‌گیری فشار جو و پیش‌بینی تغییرات آب‌وهوا استفاده می‌کنند؟",
          readAloudOrAudioText: "barometer",
          modelAnswer: "A barometer",
          scoringNotesFa: "کلمه کلیدی: Barometer (فشارسنج).",
        },
        88
      );

    case "mcm-reading":
      return enrichPteQuestionItem(
        {
          id: uniqueId,
          moduleSlug,
          skill,
          isAiGenerated: true,
          isCoreP: true,
          isMonthlyNew: true,
          title: "AI Generated: Provincial Heat-Wave Worker Protection Rules",
          faTitle: "مقررات حفاظت از کارگران فضای باز در موج گرمای تابستان (AI)",
          levelBadge: "CLB 9+",
          recordOrWorkSeconds: 120,
          passageText:
            "Under revised provincial occupational safety regulations, construction and landscaping employers must implement mandatory heat-stress protocols whenever the humidex reaches thirty-five degrees Celsius. Employers are required to provide shaded hydration stations with cold electrolyte water within one hundred meters of active work zones and schedule fifteen-minute cooling breaks every hour. Non-compliant contractors face administrative fines starting at $2,500.",
          mcqQuestionPrompt:
            "Which TWO obligations must employers fulfill when the humidex reaches 35°C?",
          mcqChoices: [
            {
              id: "aimcm-a",
              text: "Provide shaded hydration stations stocked with cold water within 100 meters of the work area.",
              isCorrect: true,
            },
            {
              id: "aimcm-b",
              text: "Schedule mandatory 15-minute cooling breaks every hour for outdoor crews.",
              isCorrect: true,
            },
            {
              id: "aimcm-c",
              text: "Relocate all landscaping projects to indoor stadiums.",
              isCorrect: false,
            },
            {
              id: "aimcm-d",
              text: "Charge workers a $2,500 fee for drinking water.",
              isCorrect: false,
            },
          ],
          scoringNotesFa:
            "گزینه‌های ۱ و ۲ دقیقاً منطبق با الزامات ذکر شده در متن هستند.",
        },
        88
      );

    case "mcs-reading":
      return enrichPteQuestionItem(
        {
          id: uniqueId,
          moduleSlug,
          skill,
          isAiGenerated: true,
          isCoreP: true,
          isMonthlyNew: true,
          title: "AI Generated: Inductive Charging Pads for Airport Shuttles",
          faTitle: "شارژ القایی بی‌سیم برای اتوبوس‌های شاتل فرودگاهی (AI)",
          levelBadge: "CLB 9",
          recordOrWorkSeconds: 75,
          passageText:
            "Electric airport shuttle buses operate twenty-four hours a day, leaving little time for long depot plug-in charging sessions. By embedding high-frequency electromagnetic induction coils directly beneath passenger terminal asphalt, shuttle batteries automatically receive a rapid ten-minute top-up charge each time drivers pause to load luggage.",
          mcqQuestionPrompt:
            "How do electromagnetic induction coils solve the scheduling challenge of electric airport shuttles?",
          mcqChoices: [
            {
              id: "aimcs-a",
              text: "They allow buses to recharge wirelessly during brief passenger boarding stops without leaving their route.",
              isCorrect: true,
            },
            {
              id: "aimcs-b",
              text: "They replace electric motors with jet fuel engines.",
              isCorrect: false,
            },
            {
              id: "aimcs-c",
              text: "They require passengers to carry portable batteries in their luggage.",
              isCorrect: false,
            },
            {
              id: "aimcs-d",
              text: "They shut down airport terminals for ten hours every night.",
              isCorrect: false,
            },
          ],
          scoringNotesFa: "گزینه ۱ صحیح است: شارژ بی‌سیم حین توقف‌های کوتاه سوار کردن مسافر.",
        },
        88
      );

    case "write-from-dictation":
    default:
      return enrichPteQuestionItem(
        {
          id: uniqueId,
          moduleSlug,
          skill,
          isAiGenerated: true,
          isCoreP: true,
          isMonthlyNew: true,
          title: "AI Generated: Mandatory Hardhat Construction Policy",
          faTitle: "الزام استفاده از کلاه ایمنی برای بازدیدکنندگان کارگاه ساختمانی (AI)",
          levelBadge: "CLB 9+",
          recordOrWorkSeconds: 45,
          readAloudOrAudioText:
            "All visitors must wear protective helmets before entering the construction site.",
          faPromptTranslation:
            "تمامی بازدیدکنندگان پیش از ورود به کارگاه ساختمانی باید کلاه ایمنی بپوشند.",
          scoringNotesFa:
            "۱۱ کلمه: دقت به s جمع در visitors و helmets و حرف اضافه بدون to بعد از entering.",
        },
        88
      );
  }
}


async function requireAdmin(req: NextRequest | Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "پیکربندی کلید سرور Supabase (SUPABASE_SERVICE_ROLE_KEY) یافت نشد." },
        { status: 500 }
      ),
    };
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "احراز هویت الزامی است." },
        { status: 401 }
      ),
    };
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "توکن نامعتبر یا منقضی شده است." },
        { status: 401 }
      ),
    };
  }

  if (data.user.app_metadata?.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "شما دسترسی مدیر برای این عملیات را ندارید." },
        { status: 403 }
      ),
    };
  }

  return { supabase, user: data.user };
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      moduleSlug?: PteModuleSlug;
      skill?: PteSkill;
      existingTitles?: string[];
    };

    const moduleSlug: PteModuleSlug = body.moduleSlug || "read-aloud";
    const skill: PteSkill = body.skill || "speaking";
    const existingTitles = body.existingTitles || [];

    const apiKey = process.env.OPENROUTER_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;
    const schemaInstruction = buildModuleSchemaPrompt(moduleSlug);

    if (!apiKey && geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;
      const sysText =
        "You are an official Pearson PTE Core Test Item Writer. Generate fresh, authentic Canadian workplace, civic, or academic practice items with rich Persian (Farsi) explanations. Return strictly valid JSON.";
      const usrText = `${schemaInstruction}\n\nAvoid duplicating these existing titles: ${existingTitles.join(", ")}`;
      const gRes = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${sysText}\n\n${usrText}` }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
          },
        }),
      });
      if (gRes.ok) {
        const gJson = await gRes.json();
        const gText = gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (gText) {
          const parsed = JSON.parse(gText);
          const item = enrichPteQuestionItem(
            parsed,
            existingTitles.length + 10
          );
          return NextResponse.json({ item, source: "gemini" });
        }
      }
    }

    if (!apiKey) {
      const fallback = enrichPteQuestionItem(
        buildFallbackQuestion(moduleSlug, skill),
        existingTitles.length + 10
      );
      return NextResponse.json({ item: fallback, source: "fallback" });
    }

    const modelConfig = getModelRoutingConfig("lightweight");

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelConfig.model,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are an official Pearson PTE Core Test Item Writer. Generate fresh, authentic Canadian workplace, civic, or academic practice items with rich Persian (Farsi) explanations. Return strictly valid JSON.",
            },
            {
              role: "user",
              content: `${schemaInstruction}\n\nAvoid duplicating these existing titles: ${existingTitles.join(
                ", "
              )}`,
            },
          ],
          temperature: 0.75,
        }),
      }
    );

    if (!response.ok) {
      const fallback = enrichPteQuestionItem(
        buildFallbackQuestion(moduleSlug, skill),
        existingTitles.length + 10
      );
      return NextResponse.json({ item: fallback, source: "fallback" });
    }

    const data = await response.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent) {
      const fallback = enrichPteQuestionItem(
        buildFallbackQuestion(moduleSlug, skill),
        existingTitles.length + 10
      );
      return NextResponse.json({ item: fallback, source: "fallback" });
    }

    const parsed = JSON.parse(rawContent);
    const newItem: PteQuestionItem = enrichPteQuestionItem(
      {
        ...parsed,
        id: `pte-ai-${moduleSlug}-${Date.now()}`,
        moduleSlug,
        skill,
        isAiGenerated: true,
        isCoreP: true,
        isMonthlyNew: true,
      },
      existingTitles.length + 10
    );

    return NextResponse.json({ item: newItem, source: "openrouter" });
  } catch {
    const fallback = enrichPteQuestionItem(
      buildFallbackQuestion("read-aloud", "speaking"),
      99
    );
    return NextResponse.json({ item: fallback, source: "fallback" });
  }
}