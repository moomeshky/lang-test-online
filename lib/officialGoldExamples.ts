import type { AdminExamKey } from "@/lib/adminExamRegistry";

export interface OfficialGoldExample {
  exam: AdminExamKey;
  taskCode: string;
  targetLength: string;
  styleRules: string;
  example: string;
}

const CELPIP_GOLD_EXAMPLES: Record<string, OfficialGoldExample> = {
  celpip_w1: {
    exam: "celpip",
    taskCode: "celpip_w1",
    targetLength: "3–4 sentences (~40–65 words) + 3 concise email_bullets (no bloated backstory)",
    styleRules:
      "State the everyday Canadian situation in 2 sentences, name the recipient, ask for 150-200 words, and give 3 crisp action bullets starting with verbs (Describe/Explain/Suggest/Ask).",
    example:
      'Prompt: "You enjoy going to your local coffee shop to work, read, and meet friends. However, every time you go, the seats and tables are dirty and you have to clean them up. Write an email to the coffee shop manager in about 150-200 words. Your email should do the following things:" | email_bullets: ["Describe why you enjoy going to the coffee shop.", "Explain the problems with the coffee shop.", "Suggest how the problems could be solved."]',
  },
  celpip_w2: {
    exam: "celpip",
    taskCode: "celpip_w2",
    targetLength: "3–4 sentences (~45–75 words) + 2 concise prefix-free survey_options",
    styleRules:
      "Introduce the workplace/community context in 2–3 sentences, explain what is being decided, ask the candidate to choose and explain reasons (150-200 words). Keep survey_options short (1 sentence each) WITHOUT leading 'Option A:' / 'Option B:' prefixes.",
    example:
      'Prompt: "You work in a large office with a popular, affordable cafeteria in the building. Management is considering replacing the cafeteria with an on-site childcare facility for working parents. Respond to the opinion survey. Choose the option you prefer and explain your reasons in about 150-200 words." | survey_options: ["I think we should keep the cafeteria.", "I think we should replace the cafeteria with a childcare facility."]',
  },
  celpip_s1: {
    exam: "celpip",
    taskCode: "celpip_s1",
    targetLength: "2–3 sentences (~25–40 words)",
    styleRules:
      "Brief everyday situation + clear ask to advise a friend/co-worker/family member. NEVER pre-list advice criteria, hints, or bullet points — the test-taker must invent their own advice.",
    example:
      '"People at your workplace often discuss events in the news. Your co-worker wants to join these discussions, but he doesn\'t know a lot about current events. Advise him on different ways he can learn about the news so he can participate in these discussions."',
  },
  celpip_s2: {
    exam: "celpip",
    taskCode: "celpip_s2",
    targetLength: "2–3 sentences (~20–35 words)",
    styleRules:
      "Direct personal-experience prompt ('Talk about a time when...' or 'Talk about a ... you have known') with 1 optional broad suggestion sentence. Keep it open-ended.",
    example:
      '"Talk about a child that you have been close to. Maybe you can talk about your own child, a friend\'s child, a nephew or niece, or any other child that you have known well."',
  },
  celpip_s3: {
    exam: "celpip",
    taskCode: "celpip_s3",
    targetLength: "2 sentences (~20–28 words) + lively 2D cartoon scene",
    styleRules:
      "Use the exact standard CELPIP instruction. Put all visual richness in image_prompt (busy everyday scene with 5–7 distinct actions).",
    example:
      '"Describe some things that are happening in the picture below as well as you can. The person with whom you are speaking cannot see the picture."',
  },
  celpip_s4: {
    exam: "celpip",
    taskCode: "celpip_s4",
    targetLength: "1 sentence (~10–15 words)",
    styleRules:
      "Use the exact standard CELPIP prediction instruction paired with the scene.",
    example: '"In this picture, what do you think will most probably happen next?"',
  },
  celpip_s5: {
    exam: "celpip",
    taskCode: "celpip_s5",
    targetLength: "3–4 sentences (~45–65 words) + 3 concise option cards (3–4 short specs each)",
    styleRules:
      "Brief context (who you are choosing for), standard selection/persuasion instruction, and clean comparable specs (price, key feature, condition/schedule) with no leaked persuasion text inside option titles.",
    example:
      '"Your boss has asked you to buy new phones for some staff in your company. You found two suitable options. Using the pictures and information below, choose the option that you prefer. In the next section, persuade your boss that your choice is better."',
  },
  celpip_s6: {
    exam: "celpip",
    taskCode: "celpip_s6",
    targetLength: "3–4 sentences (~35–55 words) + concise Choose ONE: EITHER ... OR ...",
    styleRules:
      "State the interpersonal/workplace dilemma crisply in 2–3 sentences, then end with 'Choose ONE:\\nEITHER [1-sentence choice]\\nOR [1-sentence choice]'. Do not over-explain.",
    example:
      '"You and Mike work in a store, and a customer wants to return a coffeemaker without a receipt. You remember selling it to him yesterday, but Mike is refusing the refund and the customer is getting upset.\\n\\nChoose ONE:\\nEITHER Explain to Mike that you sold the coffeemaker yesterday and he should issue a refund.\\nOR Explain to the customer why store policy requires a receipt."',
  },
  celpip_s7: {
    exam: "celpip",
    taskCode: "celpip_s7",
    targetLength: "1–2 sentences (~15–30 words)",
    styleRules:
      "Single clear, debatable 'Do you think...?' social/community opinion question ending with 'Explain your reasons.' No long preamble.",
    example:
      '"Do you think social media platforms should require users to verify their true identity with their real names? Explain your reasons."',
  },
  celpip_s8: {
    exam: "celpip",
    taskCode: "celpip_s8",
    targetLength: "2–3 sentences (~30–45 words)",
    styleRules:
      "Brief call/phone scenario describing an unusual object or problem shown in the image, asking the candidate to describe it in detail.",
    example:
      '"You ordered a couch from an online furniture store, but when it was delivered, you noticed several unusual defects. Call the store to describe the problems in detail and explain how you would like this resolved."',
  },
  celpip_r1: {
    exam: "celpip",
    taskCode: "celpip_r1",
    targetLength: "330–395 word letter/email + 90–135 word reply cloze (11 MCQ items)",
    styleRules:
      "Natural Canadian correspondence (greeting, 3–4 short paragraphs, sign-off) with concrete personal/civic details; reply email uses inline markers 7.–11.",
    example:
      '"Dear Grandpa, Thank you so much! I was surprised and delighted to receive your parcel and open your thoughtful present. A two-person camping tent is just what I needed..."',
  },
  celpip_r2: {
    exam: "celpip",
    taskCode: "celpip_r2",
    targetLength: "Compact brochure/table + 115–175 word email cloze (8 MCQ items)",
    styleRules:
      "Clean 3–4 section schedule/brochure with comparable prices, times, and rules; email uses inline markers 1.–5. plus 3 inference questions.",
    example:
      '"Community Fitness Pass Brochure (Basic / Plus / Family tiers with hours, pool access, and monthly fees) + friend email comparing options."',
  },
  celpip_r3: {
    exam: "celpip",
    taskCode: "celpip_r3",
    targetLength: "4 labeled paragraphs A–D (390–460 words total) + E Not Given line (9 items)",
    styleRules:
      "Informative Canadian article split into 4 balanced ~100w paragraphs (A.–D.) with factual statements mapped to A/B/C/D/E (1–2 Not Given).",
    example:
      '"A. Just north of Ottawa, Gatineau Park extends over 36,000 hectares and serves as the National Capital Region\'s main green space..."',
  },
  celpip_r4: {
    exam: "celpip",
    taskCode: "celpip_r4",
    targetLength: "330–370 word viewpoints article + 90–130 word reader comment cloze (10 items)",
    styleRules:
      "Balanced Canadian community/policy editorial presenting two named experts with contrasting views, followed by a reader comment with blanks 6.–10.",
    example:
      '"Global warming has reduced summer sea ice in the Canadian Arctic... While shipping executives welcome shorter routes, environmental researchers warn of ecological risks..."',
  },
  celpip_l1: {
    exam: "celpip",
    taskCode: "celpip_l1",
    targetLength: "3 dialogue segments totaling 370–470 words (8 MCQ items)",
    styleRules:
      "Natural 2-speaker Canadian problem-solving conversation across 3 sequential parts; questions refer to speakers by role/gender/name, never 'Speaker A/B'.",
    example:
      '"Section 1: Tenant calls building manager about a leaking radiator. Section 2: Discussing scheduling and temporary heater. Section 3: Agreeing on repair time."',
  },
  celpip_l2: {
    exam: "celpip",
    taskCode: "celpip_l2",
    targetLength: "325–420 word 2-speaker daily life conversation (5 MCQ items)",
    styleRules:
      "Casual workplace or neighbourhood chat between two people; natural turns, idioms, and subtle attitude cues.",
    example:
      '"Two co-workers chatting in the break room about switching from driving to cycling to work and the new bike lockers."',
  },
  celpip_l3: {
    exam: "celpip",
    taskCode: "celpip_l3",
    targetLength: "350–440 word informative interview/presentation (6 MCQ items)",
    styleRules:
      "Clear host/guest interview or expert briefing with concrete numbers, steps, and practical takeaways.",
    example:
      '"Local radio host interviews a municipal urban forester about the city\'s free backyard tree-planting program."',
  },
  celpip_l4: {
    exam: "celpip",
    taskCode: "celpip_l4",
    targetLength: "300–380 word Canadian radio news report monologue (5 MCQ items)",
    styleRules:
      "Crisp broadcast journalism tone reporting a local civic event, quotes from residents/officials, and next steps.",
    example:
      '"Good evening. Residents in Halifax gathered today to celebrate the reopening of the historic waterfront boardwalk after a six-month restoration..."',
  },
  celpip_l5: {
    exam: "celpip",
    taskCode: "celpip_l5",
    targetLength: "375–515 word 3-speaker workplace discussion (8 MCQ items)",
    styleRules:
      "Three colleagues debating a practical plan with distinct viewpoints and a final compromise.",
    example:
      '"Three office committee members debating whether to host the annual staff picnic at the lakeside park or book an indoor bowling venue."',
  },
  celpip_l6: {
    exam: "celpip",
    taskCode: "celpip_l6",
    targetLength: "360–460 word analytical viewpoints report monologue (6 MCQ items)",
    styleRules:
      "Neutral narrator summarizing two or more contrasting stakeholder perspectives on a Canadian social/policy issue.",
    example:
      '"As more Canadian cities consider banning gas-powered leaf blowers, landscaping firms cite equipment costs while health advocates point to noise and air quality."',
  },
};

const PTE_CORE_GOLD_EXAMPLES: Record<string, OfficialGoldExample> = {
  ra: {
    exam: "pte",
    taskCode: "ra",
    targetLength: "1 short paragraph, 45–60 words (strictly <= 60 words)",
    styleRules:
      "Practical everyday/workplace/informational prose with natural phrasing and clear punctuation. Never exceed 60 words.",
    example:
      '"Community libraries have evolved far beyond quiet rooms filled with printed books. Today, many branches offer free digital media labs, career workshops, and small business support for local residents. By adapting to changing community needs, public libraries remain vital spaces for lifelong learning and neighbourhood connection."',
  },
  rs: {
    exam: "pte",
    taskCode: "rs",
    targetLength: "1 natural spoken sentence (9–15 words)",
    styleRules:
      "Single grammatical everyday or workplace sentence; natural rhythm, no tongue-twisters or archaic vocabulary.",
    example:
      '"Please remember to submit your travel expense receipts before five o\'clock on Friday."',
  },
  di: {
    exam: "pte",
    taskCode: "di",
    targetLength: "Clean visual chart/diagram + 3 concise key_points",
    styleRules:
      "Practical everyday/workplace chart, table, map, or process with 3–6 clearly readable data points.",
    example:
      '"Bar chart: Weekly Commute Modes in Vancouver (2018 vs 2024) — Public Transit 42%, Car 35%, Cycling 14%, Walking 9%."',
  },
  rts: {
    exam: "pte",
    taskCode: "rts",
    targetLength: "2–3 sentences, 40–60 words (strictly <= 60 words)",
    styleRules:
      "Clear everyday/workplace scenario stating who you are speaking to and what you need to say. Do NOT pad with unnecessary backstory or hints.",
    example:
      '"You borrowed a colleague\'s portable projector for a client meeting yesterday, and you accidentally left the power cable at the client\'s office. You need to return the projector today. Call your colleague to explain what happened and how you will replace or retrieve the cable."',
  },
  asq: {
    exam: "pte",
    taskCode: "asq",
    targetLength: "1 short question (8–16 words), 1–3 word answer",
    styleRules: "Unambiguous general-knowledge question with one clear everyday answer.",
    example:
      'Q: "What do we call the document that lists the dishes and prices at a restaurant?" | A: "menu"',
  },
  swt: {
    exam: "pte",
    taskCode: "swt",
    targetLength: "130–195 words (strictly <= 200 words), 2–3 short paragraphs",
    styleRules:
      "Clear practical/informational text summarizing cleanly into 25–50 words. No dense academic jargon.",
    example:
      '"Flexible work schedules have become a standard benefit across many mid-sized companies... Employees report lower commuting stress, while managers emphasize clear core hours to keep team collaboration strong."',
  },
  we: {
    exam: "pte",
    taskCode: "we",
    targetLength: "Prompt 60–100 words + 3 concise email_bullets (NO academic essay)",
    styleRules:
      "Realistic workplace or community email prompt (target response 80–120w, 9 min) with exactly 3 clear bullet points. Never frame as an essay.",
    example:
      'Prompt: "You recently attended a half-day customer service workshop organized by your company\'s training coordinator, Sarah Lin. Write an email to Sarah giving feedback on the session. In your email, include:" | email_bullets: ["which part of the workshop was most useful to your role", "one issue with the schedule or materials", "a suggestion for future training sessions"]',
  },
  fib_rw: {
    exam: "pte",
    taskCode: "fib_rw",
    targetLength: "120–185 words (<= 200w) with 5 inline [[BLANK:N]] dropdowns",
    styleRules:
      "Natural informational text testing collocations, grammar, and context; 4 plausible options per blank with 1 unambiguous answer.",
    example:
      '"Urban rooftop gardens are becoming [[BLANK:1]] popular in dense cities because they [[BLANK:2]] building cooling costs..."',
  },
  mcm_r: {
    exam: "pte",
    taskCode: "mcm_r",
    targetLength: "160–240 words (<= 275w) + 5 options (2–3 correct)",
    styleRules: "Clear informational passage with 5 distinct options where 2 or 3 are directly supported.",
    example:
      '"Which of the following benefits of local farmers\' markets are mentioned in the passage?"',
  },
  ro: {
    exam: "pte",
    taskCode: "ro",
    targetLength: "4 paragraphs totaling 90–110 words (strictly <= 110 words)",
    styleRules:
      "4 concise sentences/short paragraphs with unmistakable chronological or pronoun-reference links so only one order works.",
    example:
      '"A: In 2019, the town converted an abandoned rail line into a bike path. B: At first, local shop owners worried it would reduce street parking. C: Within a year, however, weekend foot traffic along Main Street rose by thirty percent. D: Encouraged by this success, the council approved funding to extend the trail."',
  },
  fib_r: {
    exam: "pte",
    taskCode: "fib_r",
    targetLength: "80–120 words with 4 inline [[BLANK:N]] blanks + 7-word word_bank",
    styleRules: "Concise practical text; 4 correct words + 3 grammatically plausible distractors.",
    example:
      '"Before signing a residential lease, tenants should [[BLANK:1]] the inspection checklist carefully..."',
  },
  mcs_r: {
    exam: "pte",
    taskCode: "mcs_r",
    targetLength: "110–180 words (<= 200w) + 4 options (1 correct)",
    styleRules: "Concise practical passage with 1 clear main-idea or detail question.",
    example: '"What is the main purpose of the notice posted by the transit authority?"',
  },
  sst: {
    exam: "pte",
    taskCode: "sst",
    targetLength: "110–160 word spoken briefing (45–75s audio); 20–30 word summary (8 min)",
    styleRules:
      "Natural workplace/community talk with 2–3 clear main points; sample_answer strictly 20–30 words.",
    example:
      '"Good morning everyone. Starting next Monday, our warehouse will switch to digital barcode scanners to speed up inventory checks and cut paper waste..."',
  },
  mcm_l: {
    exam: "pte",
    taskCode: "mcm_l",
    targetLength: "100–150 word spoken clip + 5 options (2–3 correct)",
    styleRules: "Everyday/workplace spoken recording with 5 concise options and 2–3 clearly supported answers.",
    example: '"Which two changes to the community pool schedule does the speaker announce?"',
  },
  fib_l: {
    exam: "pte",
    taskCode: "fib_l",
    targetLength: "90–130 word spoken text with 5 single-word [[BLANK:N]] blanks",
    styleRules: "Spoken workplace/public announcement; blanks are common clearly-spelled content words.",
    example:
      '"Volunteers are asked to arrive at the main [[BLANK:1]] thirty minutes before the [[BLANK:2]] opens..."',
  },
  mcs_l: {
    exam: "pte",
    taskCode: "mcs_l",
    targetLength: "85–130 word spoken clip + 4 options (1 correct)",
    styleRules: "Practical spoken clip with 1 unambiguous comprehension question.",
    example: '"Why is the speaker calling the dental clinic?"',
  },
  smw: {
    exam: "pte",
    taskCode: "smw",
    targetLength: "80–120 word spoken clip stopping right before the missing ending + 4 options",
    styleRules:
      "Build clear contextual anticipation for the final word/phrase; NEVER include the answer or '[BEEP]' at the end of audio_script.",
    example:
      '"After checking the weather forecast and seeing heavy snow expected overnight, the school board decided to cancel..." | correct_answer: "morning classes"',
  },
  hiw: {
    exam: "pte",
    taskCode: "hiw",
    targetLength: "80–115 word spoken script + display passage with 5 swapped single words",
    styleRules:
      "Replace exactly 5 content words in passage_text with plausible wrong words of the same part of speech.",
    example:
      'audio_script: "...the ferry departs every thirty minutes..." | passage_text: "...the ferry arrives every thirty minutes..." | wrong word: "arrives"',
  },
  wfd: {
    exam: "pte",
    taskCode: "wfd",
    targetLength: "1 natural spoken sentence (8–14 words)",
    styleRules: "Single grammatical everyday/workplace sentence with standard Canadian/British/US spelling.",
    example: '"The regional museum will stay open late on Thursday evenings."',
  },
};

const TCF_CANADA_GOLD_EXAMPLES: Record<string, OfficialGoldExample> = {
  tcf_co: {
    exam: "tcf",
    taskCode: "tcf_co",
    targetLength: "90–140 word authentic French audio script + 3 MCQ items (4 options each)",
    styleRules: "Natural spoken French (dialogue or announcement), concise unambiguous stems and options.",
    example:
      '"Bonjour, je vous appelle au sujet de mon rendez-vous de jeudi matin. Serait-il possible de le décaler à vendredi après-midi ?"',
  },
  tcf_ce: {
    exam: "tcf",
    taskCode: "tcf_ce",
    targetLength: "140–220 word authentic French document + 3 MCQ items (4 options each)",
    styleRules: "Authentic French notice, email, or short press article with 3 clear comprehension questions.",
    example:
      '"Avis aux résidents : la bibliothèque municipale ouvrira désormais le dimanche de 10 h à 17 h à compter du 1er mai..."',
  },
  tcf_ee_t1: {
    exam: "tcf",
    taskCode: "tcf_ee_t1",
    targetLength: "2–3 crisp French sentences (~30–50 words) for a 60–120 word response",
    styleRules:
      "Official FEI Tâche 1 style: friendly/practical message to a friend, neighbour, or colleague with 2–3 clear elements to mention.",
    example:
      '"Vous organisez un dîner chez vous samedi soir pour fêter votre nouvel appartement. Écrivez un message à votre ami(e) pour l\'inviter, lui indiquer l\'heure et lui expliquer comment venir. (60 à 120 mots)"',
  },
  tcf_ee_t2: {
    exam: "tcf",
    taskCode: "tcf_ee_t2",
    targetLength: "2–3 crisp French sentences (~35–55 words) for a 120–150 word response",
    styleRules:
      "Official FEI Tâche 2 style: blog post, review, or personal account addressed to readers/community.",
    example:
      '"Vous avez récemment participé à un atelier de cuisine dans votre quartier. Écrivez un article sur votre blog pour raconter cette expérience et dire si vous la recommandez. (120 à 150 mots)"',
  },
  tcf_ee_t3: {
    exam: "tcf",
    taskCode: "tcf_ee_t3",
    targetLength: "2-sentence French instruction + 2 contrasting short opinion docs (~65–85 words each)",
    styleRules:
      "Official FEI Tâche 3 style: ask to summarize both viewpoints (40–60 words) then give a justified opinion (80–120 words).",
    example:
      '"À partir des deux documents suivants sur le télétravail, présentez les deux points de vue puis exprimez votre opinion personnelle de manière argumentée. (120 à 180 mots)"',
  },
  tcf_eo_t1: {
    exam: "tcf",
    taskCode: "tcf_eo_t1",
    targetLength: "2 short French sentences (~20–35 words)",
    styleRules: "Guided interview prompt (2 min, no prep) inviting the candidate to introduce themselves/habits.",
    example:
      '"Parlez-moi de votre quartier actuel : ce que vous appréciez dans votre vie quotidienne et ce que vous aimeriez y améliorer."',
  },
  tcf_eo_t2: {
    exam: "tcf",
    taskCode: "tcf_eo_t2",
    targetLength: "3 crisp French sentences (~35–55 words)",
    styleRules:
      "Interactive role-play (2 min prep, 3m30s speaking) where the candidate asks questions to gather information from the examiner.",
    example:
      '"Je suis employé(e) dans un centre sportif municipal. Vous souhaitez vous inscrire à un cours de natation. Posez-moi des questions pour connaître les horaires, les tarifs et les conditions d\'inscription."',
  },
  tcf_eo_t3: {
    exam: "tcf",
    taskCode: "tcf_eo_t3",
    targetLength: "1–2 crisp French sentences (~20–35 words)",
    styleRules:
      "Open debatable question (4m30s speaking, no prep) inviting a structured opinion with examples.",
    example:
      '"Pensez-vous que les transports en commun devraient être gratuits dans les grandes villes ? Justifiez votre point de vue."',
  },
};

export const OFFICIAL_GOLD_EXAMPLES: Record<AdminExamKey, Record<string, OfficialGoldExample>> = {
  celpip: CELPIP_GOLD_EXAMPLES,
  pte: PTE_CORE_GOLD_EXAMPLES,
  tcf: TCF_CANADA_GOLD_EXAMPLES,
};

export function getOfficialGoldExample(
  examKey: AdminExamKey | string,
  taskCode: string
): OfficialGoldExample | null {
  const ex = String(examKey || "").toLowerCase();
  const tc = String(taskCode || "").trim().toLowerCase().replace(/-/g, "_");
  const normalizedExam: AdminExamKey | null =
    ex === "celpip"
      ? "celpip"
      : ex === "pte" || ex === "pte_core" || ex === "pte-core"
      ? "pte"
      : ex === "tcf" || ex === "tcf_canada" || ex === "tcf-canada"
      ? "tcf"
      : null;

  if (normalizedExam && OFFICIAL_GOLD_EXAMPLES[normalizedExam]?.[tc]) {
    return OFFICIAL_GOLD_EXAMPLES[normalizedExam][tc];
  }
  for (const map of Object.values(OFFICIAL_GOLD_EXAMPLES)) {
    if (map[tc]) return map[tc];
  }
  return null;
}

/**
 * Compact few-shot calibration block injected into generator & repair LLM prompts
 * so generated/expanded items match authentic official exam brevity and structure.
 */
export function formatGoldCalibrationBlock(
  examKey: AdminExamKey | string,
  taskCode: string
): string {
  const gold = getOfficialGoldExample(examKey, taskCode);
  if (!gold) return "";
  return [
    `\nOFFICIAL STYLE & LENGTH CALIBRATION (${gold.exam.toUpperCase()} / ${gold.taskCode}):`,
    `- Target length: ${gold.targetLength}`,
    `- Style rule: ${gold.styleRules}`,
    `- Brevity rule: Match exact official brevity and tone. Do NOT over-explain, pad with extra backstory, or pre-list hints/criteria that the candidate is supposed to invent.`,
    `- Authentic gold anchor (match style/length, NEVER copy topic): ${gold.example}`,
  ].join("\n");
}
