import { getSupabaseClient } from "@/lib/supabase";

export type GhostLevel = "standard" | "advanced" | "custom";

export interface WritingHistoryEntry {
  id: string;
  text: string;
  createdAt: string;
  source: "cloud" | "local";
  scoreLabel?: string;
  goldenRewrite?: string;
}

const PARAGRAPH_TRANSITION_RE =
  /^(?:To begin with,|First,|Firstly,|First of all,|First and foremost,|To start with,|Second,|Secondly,|Thirdly,|Furthermore,|Moreover,|In addition,|Additionally,|Another\s+(?:major|key|important|significant|reason|issue|concern|benefit|advantage)\b|On the other hand,|Admittedly,|To address\b|To resolve\b|To fix\b|To remedy\b|In conclusion,|All things considered,|Overall,|To sum up,|In summary,|Finally,|Thank you for your\b|Thanks for your\b|I appreciate your\b)/i;

function splitIntoSentences(body: string): string[] {
  // Protect common abbreviations before splitting on sentence-ending punctuation
  const protectedText = body.replace(
    /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)\./gi,
    "$1\u0000"
  );
  const raw = protectedText.match(/[^.!?]+(?:[.!?]+["”’)]*)?/g) || [protectedText];
  return raw.map((s) => s.replace(/\u0000/g, ".").trim()).filter(Boolean);
}

/**
 * Adds clean `\n\n` paragraph breaks to flat single-line essay/email strings
 * (such as crawled CELPIP `sample_answer` entries that contain zero `\n` characters).
 * Texts that ALREADY contain `\n` (e.g. custom user templates or built-in templates)
 * are returned untouched.
 */
function formatFlatEssayIntoParagraphs(text: string): string {
  if (!text || text.includes("\n")) return text;
  if (text.split(/\s+/).filter(Boolean).length < 45) return text;

  let remaining = text;
  let salutation = "";
  let signOff = "";

  // 1. Extract leading email salutation (e.g. "Dear Restaurant Manager,")
  const salMatch = remaining.match(
    /^((?:Dear|Hi|Hello|Hey|Good\s+(?:morning|afternoon|evening)|To\s+Whom\s+It\s+May\s+Concern)[^.!?\n]{0,60},)\s+/
  );
  if (salMatch) {
    salutation = salMatch[1].trim();
    remaining = remaining.slice(salMatch[0].length).trim();
  }

  // 2. Extract trailing email sign-off (e.g. "Sincerely, Sarah Anderson" / "Yours faithfully, [Your Name]")
  const signMatch = remaining.match(
    /\s+((?:Yours\s+(?:sincerely|faithfully|truly)|Sincerely|Best\s+regards|Warm\s+regards|Kind\s+regards|Regards|Best\s+wishes|Warmly|Take\s+care|Respectfully|Cordially|Best|Cheers),)\s+([A-Z\[][^.\n]{1,50})$/
  );
  if (signMatch) {
    signOff = `${signMatch[1].trim()}\n${signMatch[2].trim()}`;
    remaining = remaining.slice(0, signMatch.index).trim();
  }

  // 3. Break flat body into logical paragraphs at discourse transition cues
  const sentences = splitIntoSentences(remaining);
  const paragraphs: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (let i = 0; i < sentences.length; i++) {
    const sent = sentences[i];
    const sentWords = sent.split(/\s+/).filter(Boolean).length;
    const isTransition = i > 0 && PARAGRAPH_TRANSITION_RE.test(sent);

    if (isTransition && (current.length >= 2 || currentWords >= 22)) {
      paragraphs.push(current.join(" "));
      current = [sent];
      currentWords = sentWords;
    } else {
      current.push(sent);
      currentWords += sentWords;
    }
  }
  if (current.length > 0) {
    paragraphs.push(current.join(" "));
  }

  // Fallback: if still a single wall of >= 6 sentences, split into balanced 3-sentence paragraphs
  const finalBodyParagraphs =
    paragraphs.length === 1 && sentences.length >= 6
      ? Array.from({ length: Math.ceil(sentences.length / 3) }, (_, idx) =>
          sentences.slice(idx * 3, idx * 3 + 3).join(" ")
        )
      : paragraphs;

  const blocks: string[] = [];
  if (salutation) blocks.push(salutation);
  blocks.push(...finalBodyParagraphs);
  if (signOff) blocks.push(signOff);

  return blocks.join("\n\n");
}

/**
 * Shared newline-preserving normalization pipeline used by ALL سایه‌نویسی sources
 * (built-in suggested templates, question sample answers, golden rewrites, previous drafts,
 * and custom templates). Preserves `\n` and `\n\n` paragraph breaks cleanly and restores
 * paragraph breaks on flat single-line sample answers that lack `\n`.
 */
export function normalizeTemplateFormatting(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return formatFlatEssayIntoParagraphs(cleaned);
}

export interface GhostBlueprint {
  id: string;
  exam: string;
  taskId: string;
  level: GhostLevel;
  title: string;
  templateText: string;
  wordCount: number;
  highlightPatterns?: string[]; // key phrases or discourse markers
}

export interface CustomTemplate {
  id: string;
  exam: string;
  taskId: string;
  questionId?: string | null;
  title: string;
  template_text: string;
  level?: string;
  created_at?: string;
}

/**
 * Scopes custom templates to a specific exercise (`questionId`) when present,
 * falling back to `taskId` only when `questionId` is empty/undefined.
 * Encoded cleanly inside `task_id` so Supabase `user_custom_templates` (which has no
 * `question_id` column) filters strictly per exercise without requiring a DB migration.
 */
export function buildTemplateScopeKey(taskId: string, questionId?: string | null): string {
  const cleanTask = String(taskId || "").trim();
  const cleanQ = String(questionId || "").trim();
  return cleanQ ? `${cleanTask}::q::${cleanQ}` : cleanTask;
}

/**
 * Pre-defined blueprints for official exams (Standard / CLB 7-8 vs. Advanced / CLB 9-10 / C1).
 */
export const BUILTIN_GHOST_TEMPLATES: Record<string, Record<"standard" | "advanced", GhostBlueprint[]>> = {
  // CELPIP Writing Task 1 (Email)
  "celpip_1": {
    standard: [
      {
        id: "celpip_w1_std_1",
        exam: "celpip",
        taskId: "1",
        level: "standard",
        title: "Standard Formal Email Blueprint (CLB 7-8)",
        templateText: `Dear Mr. Smith,

I am writing this email to bring to your attention a problem regarding our apartment maintenance. Over the past week, the heating system in unit 402 has not been working properly, causing uncomfortable temperatures.

Firstly, my family has had to rely on space heaters, which are inefficient and increase our electricity costs. Secondly, we noticed a strange noise coming from the radiators whenever the system attempts to turn on. 

To resolve this issue promptly, could you please arrange for a certified HVAC technician to inspect our unit this Thursday afternoon? Furthermore, please let me know when we can expect a permanent repair.

Thank you for your time and understanding. I look forward to hearing from you soon.

Sincerely,
Alex Taylor`,
        wordCount: 125,
      },
      {
        id: "celpip_w1_std_2",
        exam: "celpip",
        taskId: "1",
        level: "standard",
        title: "Standard Formal Workplace Request (CLB 7-8)",
        templateText: `Dear Ms. Davis,

I am writing to formally request approval to adjust my working hours for the upcoming fall semester. As part of my professional development, I have enrolled in an evening project management certification course.

Starting next month, the lectures will take place on Tuesday and Thursday afternoons. Therefore, I would like to propose starting my work day one hour earlier, at 7:30 a.m., so that I can complete all my daily obligations without falling behind on team deadlines.

Could we schedule a brief 10-minute meeting this Wednesday morning to review this proposal in person? I am confident this arrangement will not disrupt our team workflow.

Thank you very much for considering my request.

Best regards,
Jordan Lee`,
        wordCount: 121,
      },
      {
        id: "celpip_w1_std_informal_1",
        exam: "celpip",
        taskId: "1",
        level: "standard",
        title: "Standard Informal Email Blueprint (CLB 7-8)",
        templateText: `Hi Alex,

I hope things are going well with you! I'm writing because I heard you're still looking for a great weekend getaway for your family gathering, and I thought of a spot you'd really love.

Have you ever checked out Pinewood Lake Cabins? My family stayed there last summer, and it honestly exceeded all our expectations. We spent most of our mornings kayaking across the calm water and our evenings grilling around the fire pit while the kids played board games on the porch.

There is something for every age group there—from easy forest walking trails for your parents to a safe sandy beach for the little ones. The cabins also come with full kitchens, which makes cooking big group meals super easy and relaxing.

Let me know if you'd like me to send you the booking link or share a few photos from our trip!

Take care,
Sam`,
        wordCount: 154,
      },
    ],
    advanced: [
      {
        id: "celpip_w1_adv_1",
        exam: "celpip",
        taskId: "1",
        level: "advanced",
        title: "Official Band 9+ Formal Email (CLB 9-10)",
        templateText: `Dear Property Management Team,

I am writing to register an urgent complaint regarding the persistent failure of our central heating infrastructure in building 45 Maple Avenue. Despite previous verbal assurances from the on-site superintendent, the ambient temperature in unit 1204 has repeatedly dropped below acceptable municipal standards over the preceding fortnight.

This ongoing outage poses several tangible difficulties for our household. Most critically, my elderly mother, who suffers from chronic arthritis, cannot withstand prolonged exposure to sub-standard indoor temperatures. Furthermore, our reliance on auxiliary electric heaters has led to a steep, unwarranted increase in our monthly utility expenditure.

To rectify this unacceptable situation, I request that you dispatch a licensed technician within forty-eight hours to thoroughly overhaul the heating furnace. Additionally, given the disruption and personal expense incurred, a modest twenty percent abatement on this month's maintenance fee would represent a fair gesture of goodwill.

I appreciate your prompt attention to this urgent matter and anticipate your written response by Friday morning.

Yours sincerely,
Marcus Vance`,
        wordCount: 168,
      },
      {
        id: "celpip_w1_adv_2",
        exam: "celpip",
        taskId: "1",
        level: "advanced",
        title: "Official Band 9+ Formal Workplace Dilemma (CLB 9-10)",
        templateText: `Dear Ms. Henderson,

I am writing to formally propose an operational update to our current hybrid work policy. Following extensive consultations with senior team members across product development, it has become evident that our current fixed three-day in-office requirement is inadvertently impeding productivity and employee retention.

Firstly, team members report substantial disruptions when conducting cross-regional sprint planning meetings amidst our open-plan office acoustics. Secondly, affording employees greater scheduling autonomy would significantly alleviate peak-hour transit stress, thereby enhancing daily focus during core delivery hours.

To establish a mutually advantageous balance, I suggest introducing a trial period wherein teams can autonomously select two designated collaborative anchor days per week. Could we allocate fifteen minutes during tomorrow's executive briefing to discuss the transition metrics outlined in the attached proposal?

Thank you for your receptive leadership and continuous support of team wellness.

Warm regards,
Elena Rostova`,
        wordCount: 151,
      },
      {
        id: "celpip_w1_adv_informal_1",
        exam: "celpip",
        taskId: "1",
        level: "advanced",
        title: "Official Band 9+ Informal Email (CLB 9-10)",
        templateText: `Hey Jordan,

Hope you're having a fantastic week so far! I wanted to reach out right away after hearing the exciting news about your university scholarship offer—congratulations, that is truly well deserved.

Honestly, I completely understand why taking on a student loan feels daunting right now, especially with the cost of living climbing. However, having watched several close friends wrestle with that exact dilemma, I'm convinced that earning an accredited degree opens far more doors over the long haul. It doesn't just bump up your starting salary; it gives you specialized skills and a professional network you simply can't replicate in an entry-level job.

Think of a modest student loan as an investment in your future rather than a burden. Since government-backed loans usually keep interest low until after graduation, pairing this generous scholarship with part-time summer work will keep your debt surprisingly manageable.

Feel free to give me a call tonight if you'd like to talk it through over coffee!

Warmly,
Taylor`,
        wordCount: 171,
      },
    ],
  },

  // CELPIP Writing Task 2 (Survey Response)
  "celpip_2": {
    standard: [
      {
        id: "celpip_w2_std_1",
        exam: "celpip",
        taskId: "2",
        level: "standard",
        title: "Standard Survey Response (Option A / Green Park)",
        templateText: `In response to the city council's survey regarding the vacant downtown land, I strongly support Option A: developing an open-air public green park. While I acknowledge the commercial benefits of building another shopping plaza, I believe a public park would offer superior long-term advantages for our residents.

First and foremost, our downtown core already has numerous commercial retail centers, but it suffers from a noticeable shortage of recreational green spaces. A well-designed park would give families, office workers, and senior citizens a peaceful sanctuary to exercise and unwind outdoors.

Secondly, preserving natural greenery improves urban air quality and provides crucial cooling during summer heatwaves. This environmental consideration is vital for promoting healthy, sustainable community living.

In conclusion, constructing a welcoming public park will significantly enrich the overall quality of life for everyone in our neighbourhood.

Thank you for seeking citizen input on this important decision.`,
        wordCount: 153,
      },
    ],
    advanced: [
      {
        id: "celpip_w2_adv_1",
        exam: "celpip",
        taskId: "2",
        level: "advanced",
        title: "Official Band 9+ Survey Response (Option A vs B)",
        templateText: `In response to the municipal council's survey regarding the redevelopment of the waterfront parcel, I firmly advocate for Option A: constructing an open-air public park and community recreation pavilion. While developing a multi-level commercial complex would admittedly augment short-term municipal tax revenues, a public park yields far greater social, environmental, and civic dividends for the general populace.

First and foremost, our downtown sector is already saturated with corporate retail malls, yet it suffers from an acute deficit of accessible, low-impact green spaces. Establishing a vibrant public park would provide urban families, remote professionals, and elderly citizens with an inclusive sanctuary for physical exercise and psychological rejuvenation.

Furthermore, integrating natural wetlands and native tree canopies into our urban core plays an indispensable role in combating the urban heat island effect and mitigating rainwater runoff. Investing in sustainable civic infrastructure ultimately enhances long-term property values and fosters civic pride far more effectively than another commercial shopping plaza.

Taking these compelling arguments into consideration, I wholeheartedly urge council members to endorse Option A. Thank you for welcoming resident perspectives on this critical municipal initiative.`,
        wordCount: 178,
      },
    ],
  },

  // PTE Core Summarize Written Text (SWT)
  "pte_summarize_written_text": {
    standard: [
      {
        id: "pte_swt_std_1",
        exam: "pte",
        taskId: "summarize_written_text",
        level: "standard",
        title: "Standard Single-Sentence Summary (30-40 words)",
        templateText: `The passage explains the main benefits of its subject and notes the key challenges that remain, concluding that careful planning is needed to address them effectively.`,
        wordCount: 27,
      },
    ],
    advanced: [
      {
        id: "pte_swt_adv_1",
        exam: "pte",
        taskId: "summarize_written_text",
        level: "advanced",
        title: "Flawless PTE Core Complex Compound Sentence (40-48 words)",
        templateText: `While the passage highlights several clear advantages of its central subject, it also stresses significant practical challenges; consequently, careful planning and balanced long-term decisions are essential to achieve lasting benefits.`,
        wordCount: 34,
      },
    ],
  },

  // PTE Core Write Email
  "pte_write_email": {
    standard: [
      {
        id: "pte_we_std_1",
        exam: "pte",
        taskId: "write_email",
        level: "standard",
        title: "PTE Core Concise 100-Word Email",
        templateText: `Dear Mr. Robinson,

I am writing to inquire about the upcoming training workshop on workplace communication scheduled for next Tuesday. 

Firstly, could you please clarify whether training materials will be provided digitally or in hard copy? Secondly, I would appreciate confirmation regarding the exact room number and whether remote attendance via videoconference is permissible. Finally, please let me know if any preparatory reading is required prior to the opening session.

Thank you for your guidance. I look forward to your response.

Sincerely,
Jordan Reed`,
        wordCount: 88,
      },
    ],
    advanced: [
      {
        id: "pte_we_adv_1",
        exam: "pte",
        taskId: "write_email",
        level: "advanced",
        title: "PTE Core Band 90 Flawless Business Email",
        templateText: `Dear Ms. Montgomery,

I am writing regarding the upcoming regional client symposium scheduled for next Thursday morning. 

Firstly, I would be grateful if you could confirm the exact schedule and whether audiovisual projection facilities will be available for our department's keynote presentation. Secondly, could you inform me of the anticipated attendee headcount so that we can prepare sufficient briefing dossiers? Finally, please let me know if special dietary accommodations have been finalized for our visiting corporate guests.

Thank you for your assistance, and I anticipate your prompt clarification.

Kind regards,
Alex Mercer`,
        wordCount: 92,
      },
    ],
  },

  // PTE Core Summarize Spoken Text (SST)
  "pte_sst": {
    standard: [
      {
        id: "pte_sst_std_1",
        exam: "pte",
        taskId: "sst",
        level: "standard",
        title: "PTE Core SST Concise Summary (20–30 words)",
        templateText: `The speaker explains the main cause behind the topic and highlights its key practical impact, concluding with a clear recommendation for future action.`,
        wordCount: 23,
      },
    ],
    advanced: [
      {
        id: "pte_sst_adv_1",
        exam: "pte",
        taskId: "sst",
        level: "advanced",
        title: "PTE Core Band 90 SST Summary (24–29 words)",
        templateText: `The talk outlines the primary factors driving recent changes in this field and emphasizes their measurable outcomes, while stressing that coordinated planning remains essential for sustained progress.`,
        wordCount: 27,
      },
    ],
  },

  // TCF Canada Expression Écrite - Tâche 1 (Message court)
  "tcf_1": {
    standard: [
      {
        id: "tcf_ee1_std_1",
        exam: "tcf",
        taskId: "1",
        level: "standard",
        title: "Modèle TCF Tâche 1 : Invitation & Remerciement (Niveau B1/B2)",
        templateText: `Salut Thomas,

J'espère que tu vas très bien ! Je t'écris pour te remercier chaleureusement pour ton aide précieuse lors de mon déménagement le week-end dernier.

Pour fêter mon installation dans mon nouvel appartement, j'organise une petite crémaillère ce samedi 15 novembre à partir de 19h00. Il y aura plusieurs amis de l'université, de la bonne musique et un buffet canadien où chacun apporte un plat typique.

Dis-moi si tu es disponible avant jeudi afin que je puisse m'organiser pour les courses. N'hésite pas à venir avec ta conjointe !

Au plaisir de te revoir très bientôt,
Amicalement,
Marc`,
        wordCount: 99,
      },
    ],
    advanced: [
      {
        id: "tcf_ee1_adv_1",
        exam: "tcf",
        taskId: "1",
        level: "advanced",
        title: "Modèle TCF Tâche 1 : Expression raffinée (Niveau B2/C1)",
        templateText: `Chère Sophie,

Je tiens tout d'abord à t'exprimer ma sincère gratitude pour ta chaleureuse carte de félicitations reçue à l'occasion de ma récente promotion professionnelle.

Afin de célébrer cette heureuse étape comme il se doit, j'ai le grand plaisir de te convier à un dîner convivial chez moi le samedi 22 novembre dès 19h30. Ce sera l'occasion idéale de nous retrouver en toute simplicité et d'échanger autour d'un savoureux repas fait maison.

Pourrais-tu avoir l'amabilité de me confirmer ta présence avant la fin de semaine afin que je peaufine les préparatifs culinaires ?

En attendant la joie de te recevoir, reçois mes pensées les plus affectueuses.

Bien à toi,
Julien`,
        wordCount: 111,
      },
    ],
  },

  // TCF Canada Expression Écrite - Tâche 3 (Essai argumentatif)
  "tcf_3": {
    standard: [
      {
        id: "tcf_ee3_std_1",
        exam: "tcf",
        taskId: "3",
        level: "standard",
        title: "TCF Tâche 3 : Essai argumentatif structuré (Niveau B2)",
        templateText: `De nos jours, la question du télétravail suscite de vifs débats au sein de notre société. Alors que certains privilégient la présence physique au bureau, d'autres vantent la flexibilité du travail à distance.

D'une part, les détracteurs soulignent que le télétravail peut entraîner un sentiment d'isolement social et nuire à la cohésion d'équipe. De surcroît, la frontière entre vie privée et vie professionnelle a tendance à s'estomper, provoquant un stress accru chez certains employés.

D'autre part, les partisans de cette pratique rappellent que la suppression des trajets quotidiens permet d'économiser un temps précieux et de réduire considérablement l'empreinte carbone. En outre, une plus grande autonomie favorise souvent une meilleure concentration et une productivité accrue.

En conclusion, il me semble indispensable de trouver un compromis équilibré en adoptant un modèle hybride, combinant efficacité personnelle et collaboration collective.`,
        wordCount: 139,
      },
    ],
    advanced: [
      {
        id: "tcf_ee3_adv_1",
        exam: "tcf",
        taskId: "3",
        level: "advanced",
        title: "TCF Tâche 3 : Essai dialectique magistral (Niveau C1)",
        templateText: `À l'ère de la transformation numérique, la démocratisation du travail à distance soulève des interrogations fondamentales quant à l'organisation future du monde professionnel. Si cette mutation offre des perspectives d'émancipation indéniables, elle n'est pas exempte d'écueils majeurs.

D'un côté, il convient de reconnaître que le télétravail généralisé comporte des dérives non négligeables. L'effritement du sentiment d'appartenance institutionnelle et la raréfaction des interactions informelles menacent la dynamique d'innovation collective. De surcroît, la porosité grandissante entre sphère intime et impératifs professionnels engendre un risque avéré de surmenage intellectuel.

D'un autre côté, cette flexibilité organisationnelle confère aux salariés une autonomie hautement émancipatrice. L'éradication des temps de transport pendulaire allège le fardeau mental des travailleurs tout en participant activement à la décarbonation urbaine. Par ailleurs, les entreprises bénéficient d'un vivier de compétences élargi, s'affranchissant des contraintes géographiques traditionnelles.

En somme, loin d'opposer stérilement présentiel et distanciel, l'enjeu réside désormais dans l'instauration d'un modèle hybride concerté, garantissant à la fois l'épanouissement individuel et la pérennité du collectif.`,
        wordCount: 168,
      },
    ],
  },

  // TEF Canada Section A (Fait divers — 80 mots minimum)
  "tef_1": {
    standard: [
      {
        id: "tef_a_std_1",
        exam: "tef",
        taskId: "1",
        level: "standard",
        title: "TEF Section A : Suite d'un fait divers (Niveau B2 / NCLC 7–8)",
        templateText: `Tout a commencé lorsque le gardien de nuit, qui effectuait sa ronde habituelle vers deux heures du matin, a entendu un bruit suspect provenant de la salle principale. Alors qu'il s'approchait prudemment, il a découvert qu'une fenêtre avait été brisée et qu'un individu masqué tentait d'emporter une œuvre de grande valeur.

Sans perdre son sang-froid, l'employé a immédiatement déclenché l'alarme silencieuse avant de verrouiller les issues de secours. Pris au piège, le malfaiteur a essayé de prendre la fuite par les toits, mais les policiers, alertés en quelques minutes, l'ont rapidement encerclé et interpellé sans incident.

« J'ai simplement accompli mon devoir », a déclaré le vigile ému aux journalistes, tandis que la direction du musée l'a chaleureusement félicité pour son courage exemplaire.`,
        wordCount: 128,
      },
    ],
    advanced: [
      {
        id: "tef_a_adv_1",
        exam: "tef",
        taskId: "1",
        level: "advanced",
        title: "TEF Section A : Récit journalistique magistral (Niveau C1 / NCLC 9–10)",
        templateText: `Les faits se sont déroulés aux alentours de minuit alors qu'une violente tempête de neige paralysait la circulation sur l'autoroute métropolitaine. Alertés par des automobilistes médusés, les services d'urgence ont été dépêchés sur les lieux où un camion-remorque, qui avait dérapé sur la chaussée verglacée, venait de perdre sa cargaison insolite.

À leur arrivée, les patrouilleurs n'en ont pas cru leurs yeux : des centaines de colis destinés aux fêtes de fin d'année jonchaient la voie rapide, tandis que les passagers des véhicules bloqués s'étaient spontanément mobilisés pour prêter main-forte au chauffeur indemne mais sous le choc.

Grâce à cette solidarité citoyenne inattendue, la totalité des marchandises a pu être récupérée avant l'aube. « Jamais nous n'avions assisté à un tel élan d'entraide en pleine nuit glaciale », a confié le capitaine des pompiers à notre rédaction.`,
        wordCount: 144,
      },
    ],
  },

  // TEF Canada Section B (Lettre argumentative — 200 mots minimum)
  "tef_2": {
    standard: [
      {
        id: "tef_b_std_1",
        exam: "tef",
        taskId: "2",
        level: "standard",
        title: "TEF Section B : Lettre d'opinion formelle (Niveau B2 • 210+ mots)",
        templateText: `Monsieur le Rédacteur en chef,

Ayant pris connaissance avec le plus grand intérêt de votre récent article affirmant que la gratuité des transports publics urbains serait une mesure financièrement irréaliste, je me permets de vous adresser ce courrier afin d'exprimer mon désaccord et de partager un point de vue complémentaire avec vos lecteurs.

En premier lieu, la gratuité des transports collectifs constitue un levier d'équité sociale incontestable. En effet, elle offre aux étudiants, aux personnes âgées ainsi qu'aux ménages à revenus modestes une mobilité garantie au quotidien, favorisant ainsi leur pleine insertion professionnelle et culturelle au sein de la métropole.

En second lieu, sur le plan environnemental, cette mesure incite directement les automobilistes à renoncer à leur véhicule personnel lors des déplacements pendulaires. Par exemple, plusieurs municipalités ayant adopté ce modèle ont constaté une baisse rapide des embouteillages et une diminution notable des émissions de gaz à effet de serre.

Enfin, d'un point de vue économique, le dynamisme accru des commerces de centre-ville et la réduction des coûts liés à la pollution compensent largement l'investissement public initial.

Espérant que ces réflexions sauront nourrir le débat dans vos colonnes, je vous prie d'agréer, Monsieur le Rédacteur en chef, mes salutations distinguées.

Alexandre Tremblay`,
        wordCount: 208,
      },
    ],
    advanced: [
      {
        id: "tef_b_adv_1",
        exam: "tef",
        taskId: "2",
        level: "advanced",
        title: "TEF Section B : Plaidoyer éloquent (Niveau C1 • 225+ mots)",
        templateText: `Monsieur le Rédacteur en chef,

C'est avec une vive perplexité que j'ai parcouru la tribune publiée dans votre dernière édition, laquelle stigmatise l'éventuelle instauration de la gratuité des transports en commun dans notre agglomération. En tant que lecteur fidèle et citoyen engagé, je me fais un devoir de nuancer, voire de réfuter, ces assertions qui me semblent réductrices.

D'emblée, affirmer que la gratuité compromettrait la pérennité budgétaire des réseaux relève d'une vision purement comptable à court terme. Loin de représenter une dépense dispendieuse, l'accessibilité universelle aux mobilités collectives doit être appréhendée comme un investissement structurant en faveur de la cohésion sociale, permettant aux citoyens les plus vulnérables de s'émanciper des contraintes tarifaires.

En outre, sur le plan écologique, force est de constater que cette incitation audacieuse constitue l'unique alternative crédible à l'hégémonie automobile qui asphyxie nos artères urbaines. À titre d'illustration, les métropoles européennes et nord-américaines ayant expérimenté des réseaux gratuits ont enregistré un report modal spectaculaire dès la première année.

Enfin, bien qu'une telle réforme exige une fiscalité locale adaptée, les retombées positives en matière de santé publique et d'attractivité commerciale surpassent amplement les coûts d'exploitation.

Confiant dans votre volonté d'animer un débat pluraliste, je vous saurais gré d'accorder à cette contribution l'hospitalité de vos colonnes et vous prie d'agréer, Monsieur le Rédacteur en chef, l'expression de ma considération distinguée.

Julien Beaulieu`,
        wordCount: 233,
      },
    ],
  },
};

/**
 * Normalizes exam and taskId keys to match blueprint lookup.
 */
export function getBlueprintLookupKey(exam: string, taskId: string): string {
  const normExam = exam.toLowerCase().replace(/[-_]/g, "");
  const rawTask = taskId.toLowerCase().trim();
  const normTask = rawTask.replace(/[-_]/g, "").replace(/\D/g, "");

  if (normExam.includes("celpip")) {
    return normTask === "2" || normTask.includes("survey") ? "celpip_2" : "celpip_1";
  }
  if (normExam.includes("pte")) {
    if (rawTask.includes("email") || normTask === "2" || rawTask.includes("we")) {
      return "pte_write_email";
    }
    return "pte_summarize_written_text";
  }
  if (normExam.includes("tcf")) {
    if (normTask === "3") return "tcf_3";
    if (normTask === "2") return "tcf_3"; // fallback or general
    return "tcf_1";
  }
  if (normExam.includes("tef")) {
    if (normTask === "1" || rawTask === "a" || rawTask.endsWith("_a") || rawTask.includes("fait")) {
      return "tef_1";
    }
    return "tef_2";
  }

  return "celpip_1";
}

/**
 * Builds a dynamic summary or response directly from the question's passage/prompt text
 * when a specific sample_answer is not stored on the question record.
 */
export function buildDynamicSummaryFromPassage(
  passageText: string,
  taskId: string
): string {
  const clean = (passageText || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";

  const lowerTask = (taskId || "").toLowerCase();
  const isSwt =
    lowerTask === "swt" ||
    lowerTask.includes("summarize_written_text") ||
    lowerTask.includes("summarize-written-text") ||
    lowerTask === "sst" ||
    lowerTask.includes("summarize_spoken_text");

  if (!isSwt) {
    return "";
  }

  // Split passage into sentences
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  if (sentences.length === 0) return clean;

  const firstClause = sentences[0]
    .replace(/[.!?]+$/, "")
    .split(/[,;—–]/)[0]
    .trim();
  const lastSentence =
    sentences.length > 1
      ? sentences[sentences.length - 1].replace(/[.!?]+$/, "").trim()
      : "";

  const lowerLastCleaned = lastSentence
    .replace(/^(however|nevertheless|nonetheless|nonetheless|moreover|furthermore|in conclusion|overall|despite[^,]+),\s*/i, "")
    .trim();

  const lowerLast = lowerLastCleaned
    ? lowerLastCleaned.charAt(0).toLowerCase() + lowerLastCleaned.slice(1)
    : "";

  let combined = lowerLast
    ? `${firstClause}, although ${lowerLast}.`
    : `${firstClause}.`;

  const words = combined.split(/\s+/).filter(Boolean);
  if (words.length > 48) {
    combined = words.slice(0, 44).join(" ").replace(/[,;:]$/, "") + ".";
  } else if (words.length < 25 && sentences.length > 1) {
    const midClause = sentences[0].replace(/[.!?]+$/, "").trim();
    const fullCombined = lowerLast
      ? `${midClause}; however, ${lowerLast}.`
      : `${midClause}.`;
    const fullWords = fullCombined.split(/\s+/).filter(Boolean);
    combined =
      fullWords.length > 48
        ? fullWords.slice(0, 45).join(" ").replace(/[,;:]$/, "") + "."
        : fullCombined;
  }

  return combined;
}

/**
 * Builds 2-3 summary variations per level that are derived ONLY from the current
 * question's passage (and its sample answer), never from an unrelated topic.
 *  - standard: direct 25-45 word summaries of the passage
 *  - advanced: sampleAnswer first (if any), then "While ..., ...; consequently, ..." syntheses
 */
export function buildQuestionSpecificTemplates(
  passageText: string,
  sampleAnswer?: string
): { standard: string[]; advanced: string[] } {
  const clean = (passageText || "").replace(/\s+/g, " ").trim();
  const sample = (sampleAnswer || "").trim();
  const standard: string[] = [];
  const advanced: string[] = [];
  if (sample.length > 15) advanced.push(sample);

  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/[.!?]+$/, "").trim())
    .filter((s) => s.split(/\s+/).length >= 5);

  if (sentences.length > 0) {
    const lc = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
    // Shorten a sentence to at most `max` words, preferring a clause boundary
    const shorten = (s: string, max: number) => {
      const w = s.split(/\s+/);
      if (w.length <= max) return s;
      const cut = w.slice(0, max).join(" ");
      const idx = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(";"));
      return (idx > cut.length * 0.5 ? cut.slice(0, idx) : cut).replace(/[,;:]$/, "");
    };
    const stripLead = (s: string) =>
      s.replace(/^(however|nevertheless|nonetheless|moreover|furthermore|in conclusion|overall|therefore|thus|in addition),\s*/i, "");
    const first = sentences[0];
    const mid = sentences[Math.floor(sentences.length / 2)];
    const last = sentences[sentences.length - 1];
    const hasMulti = sentences.length > 1;
    const cap = (s: string) => {
      const w = s.split(/\s+/);
      return (w.length > 48 ? w.slice(0, 46).join(" ").replace(/[,;:]$/, "") : s) + ".";
    };

    if (!hasMulti) {
      standard.push(cap(shorten(first, 45)));
      advanced.push(cap(shorten(first, 45)));
    } else {
      standard.push(cap(`${shorten(first, 20)}, and ${lc(shorten(stripLead(last), 22))}`));
      standard.push(cap(`${shorten(first, 20)}; furthermore, ${lc(shorten(stripLead(mid), 20))}`));
      advanced.push(
        cap(
          `While ${lc(shorten(first, 16))}, ${lc(shorten(stripLead(mid), 14))}; consequently, ${lc(shorten(stripLead(last), 14))}`
        )
      );
      advanced.push(
        cap(`Although ${lc(shorten(first, 16))}, ${lc(shorten(stripLead(last), 24))}`)
      );
    }
  }

  const uniq = (arr: string[]) => Array.from(new Set(arr)).slice(0, 3);
  return { standard: uniq(standard), advanced: uniq(advanced) };
}

/**
 * Retrieves blueprints for the specified exam, task, and level.
 * Prioritizes the current question's sampleAnswer (or a dynamic summary built from its passage)
 * so Ghost Mode always matches the exact topic of the active question.
 */
export function getAvailableBlueprints(
  exam: string,
  taskId: string,
  level: "standard" | "advanced",
  sampleAnswerFallback?: string,
  passageFallback?: string
): GhostBlueprint[] {
  const cleanSample = normalizeTemplateFormatting(sampleAnswerFallback || "");

  // Summarize Written Text: always question-specific variations (never built-in other-topic text)
  const lowerTaskId = (taskId || "").toLowerCase();
  const isSwtTask =
    lowerTaskId === "swt" ||
    lowerTaskId.includes("summarize_written_text") ||
    lowerTaskId.includes("summarize-written-text");
  if (isSwtTask && ((passageFallback || "").trim() || cleanSample)) {
    const tpl = buildQuestionSpecificTemplates(passageFallback || "", cleanSample);
    const texts = tpl[level].length > 0 ? tpl[level] : tpl.standard.length ? tpl.standard : tpl.advanced;
    if (texts.length > 0) {
      return texts.map((t, i) => ({
        id: `question_specific_${exam}_${taskId}_${level}_${i}`,
        exam,
        taskId,
        level,
        title:
          level === "advanced"
            ? `Advanced Summary Variation ${i + 1} (CLB 9+)`
            : `Standard Summary Variation ${i + 1}`,
        templateText: t,
        wordCount: t.split(/\s+/).filter(Boolean).length,
      }));
    }
  }

  if (cleanSample.length > 15) {
    return [
      {
        id: `question_sample_${exam}_${taskId}_${level}`,
        exam,
        taskId,
        level,
        title:
          level === "advanced"
            ? "Official Model Response for This Question (CLB 9+)"
            : "Standard Sample Response for This Question",
        templateText: cleanSample,
        wordCount: cleanSample.split(/\s+/).filter(Boolean).length,
      },
    ];
  }

  const dynamicFromPassage = buildDynamicSummaryFromPassage(
    passageFallback || "",
    taskId
  );
  if (dynamicFromPassage.length > 15) {
    return [
      {
        id: `dynamic_passage_${exam}_${taskId}_${level}`,
        exam,
        taskId,
        level,
        title: "Dynamic Summary for Current Passage (25–50 words)",
        templateText: dynamicFromPassage,
        wordCount: dynamicFromPassage.split(/\s+/).filter(Boolean).length,
      },
    ];
  }

  // Never show another topic's built-in template when a real question is on screen:
  // only use built-ins if there is no question context at all.
  const hasQuestionContext = ((passageFallback || "").trim().length > 0) || cleanSample.length > 0;
  const key = getBlueprintLookupKey(exam, taskId);
  const found = hasQuestionContext ? [] : BUILTIN_GHOST_TEMPLATES[key]?.[level] || [];

  if (found.length > 0) {
    return found.map((bp) => ({
      ...bp,
      templateText: normalizeTemplateFormatting(bp.templateText),
    }));
  }

  const isFrenchExam = /tcf|tef/i.test(exam);
  if (isFrenchExam) {
    return [
      {
        id: "generic_sample_fr",
        exam,
        taskId,
        level,
        title: "Cadre d'écriture universel",
        templateText: `En réponse au sujet proposé, je souhaite exposer mon point de vue avec clarté et précision.

Tout d'abord, il convient de souligner que le sujet soulève des enjeux importants. De plus, plusieurs arguments concrets permettent d'étayer cette position.

En conclusion, une approche réfléchie et équilibrée apporte les meilleurs résultats. Je vous remercie de votre attention.`,
        wordCount: 60,
      },
    ];
  }

  // Generic universal fallback
  return [
    {
      id: "generic_sample",
      exam,
      taskId,
      level,
      title: "Universal Writing Framework",
      templateText: `In response to the prompt, I am writing to outline my perspective with clarity and precision.

First and foremost, it is important to emphasize that structured communication directly fosters alignment and progress. Furthermore, providing concrete rationale ensures all stakeholders understand the underlying objectives.

In conclusion, adopting a measured and proactive approach produces the most beneficial outcomes. Thank you for your consideration.`,
      wordCount: 65,
    },
  ];
}

/* ============================================================================
   Custom Template Storage Helpers (Supabase + localStorage fallback)
   ============================================================================ */

const LOCAL_STORAGE_KEY = "lang_user_custom_templates";

export function getLocalTemplates(
  exam: string,
  taskId: string,
  questionId?: string | null
): CustomTemplate[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed: CustomTemplate[] = JSON.parse(raw);
    const cleanExam = exam.toLowerCase();
    const scopeKey = buildTemplateScopeKey(taskId, questionId);
    const cleanQ = String(questionId || "").trim();
    return parsed.filter((t) => {
      if (t.exam.toLowerCase() !== cleanExam) return false;
      if (cleanQ) {
        return String(t.taskId) === scopeKey || String(t.questionId || "").trim() === cleanQ;
      }
      return String(t.taskId) === scopeKey && !t.questionId;
    });
  } catch {
    return [];
  }
}

export function saveLocalTemplate(template: Omit<CustomTemplate, "id"> & { id?: string }): CustomTemplate {
  const id = template.id || `custom_tpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const record: CustomTemplate = {
    ...template,
    id,
    created_at: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      const list: CustomTemplate[] = raw ? JSON.parse(raw) : [];
      const filtered = list.filter((x) => x.id !== id);
      filtered.unshift(record);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
    } catch (e) {
      console.warn("[saveLocalTemplate error]:", e);
    }
  }

  return record;
}

export function deleteLocalTemplate(id: string): void {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const list: CustomTemplate[] = JSON.parse(raw);
      const filtered = list.filter((x) => x.id !== id);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
    } catch {}
  }
}

/**
 * In-memory local state cache for custom user templates
 * Prevents redundant database queries when candidates switch blueprints or shuffle
 */
const userTemplatesCache = new Map<string, { data: CustomTemplate[]; timestamp: number }>();
export const USER_TEMPLATES_STALE_TIME = 1000 * 60 * 15; // 15 minutes

export function invalidateUserTemplatesCache(
  exam?: string,
  taskId?: string,
  questionId?: string | null
) {
  if (exam && taskId) {
    const scopeKey = buildTemplateScopeKey(taskId, questionId);
    const key = `${(exam || "").toLowerCase()}:${scopeKey.toLowerCase()}`;
    userTemplatesCache.delete(key);
  } else {
    userTemplatesCache.clear();
  }
}

/**
 * Fetches user custom templates scoped strictly to `questionId` (falling back to `taskId`
 * when `questionId` is absent), with in-memory caching and fallback to localStorage.
 */
export async function fetchUserTemplates(
  exam: string,
  taskId: string,
  options?: { force?: boolean; questionId?: string | null }
): Promise<CustomTemplate[]> {
  const questionId = options?.questionId ?? null;
  const scopeKey = buildTemplateScopeKey(taskId, questionId);
  const localList = getLocalTemplates(exam, taskId, questionId);
  const cacheKey = `${(exam || "").toLowerCase()}:${scopeKey.toLowerCase()}`;

  // Return fresh in-memory cached templates if available
  if (!options?.force) {
    const cached = userTemplatesCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < USER_TEMPLATES_STALE_TIME) {
      return cached.data;
    }
  }

  if (typeof window === "undefined") return localList;

  try {
    let token: string | undefined;
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data: { session } } = await sb.auth.getSession();
        token = session?.access_token;
      } catch {}
    }

    const res = await fetch(
      `/api/user/templates?exam=${encodeURIComponent(exam)}&taskId=${encodeURIComponent(scopeKey)}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      }
    );

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.templates) && data.templates.length > 0) {
        // Merge with local avoiding duplicates
        const map = new Map<string, CustomTemplate>();
        data.templates.forEach((t: any) => {
          map.set(t.id, {
            id: t.id,
            exam: t.exam,
            taskId: t.task_id,
            questionId: questionId || undefined,
            title: t.title,
            template_text: t.template_text,
            level: t.level,
            created_at: t.created_at,
          });
        });
        localList.forEach((t) => {
          if (!map.has(t.id)) map.set(t.id, t);
        });
        const result = Array.from(map.values());
        userTemplatesCache.set(cacheKey, { data: result, timestamp: Date.now() });
        return result;
      }
    }
  } catch (err) {
    console.warn("[fetchUserTemplates error, using local]:", err);
  }

  userTemplatesCache.set(cacheKey, { data: localList, timestamp: Date.now() });
  return localList;
}

/**
 * Persists a user custom template scoped to `questionId` (or `taskId` if omitted)
 * to Supabase `user_custom_templates` and saves local mirror.
 */
export async function persistCustomTemplate(
  exam: string,
  taskId: string,
  title: string,
  templateText: string,
  questionId?: string | null
): Promise<CustomTemplate> {
  const scopeKey = buildTemplateScopeKey(taskId, questionId);
  const savedLocal = saveLocalTemplate({
    exam,
    taskId: scopeKey,
    questionId: questionId || undefined,
    title,
    template_text: templateText,
  });

  try {
    let token: string | undefined;
    let userId: string | undefined;
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data: { session } } = await sb.auth.getSession();
        token = session?.access_token;
        userId = session?.user?.id;
      } catch {}
    }

    const res = await fetch("/api/user/templates", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        id: savedLocal.id.startsWith("custom_tpl_") ? undefined : savedLocal.id,
        user_id: userId,
        exam,
        skill: "writing",
        task_id: scopeKey,
        title,
        template_text: templateText,
        level: "custom",
      }),
    });

    if (res.ok) {
      const json = await res.json();
      if (json.template) {
        const remoteTemplate: CustomTemplate = {
          id: json.template.id,
          exam: json.template.exam,
          taskId: json.template.task_id,
          questionId: questionId || undefined,
          title: json.template.title,
          template_text: json.template.template_text,
          created_at: json.template.created_at,
        };
        saveLocalTemplate(remoteTemplate);
        invalidateUserTemplatesCache(exam, taskId, questionId);
        return remoteTemplate;
      }
    }
  } catch (err) {
    console.warn("[persistCustomTemplate remote error, saved locally]:", err);
  }

  invalidateUserTemplatesCache(exam, taskId, questionId);
  return savedLocal;
}

/**
 * Deletes custom template from remote and local.
 */
export async function removeCustomTemplate(id: string): Promise<void> {
  deleteLocalTemplate(id);
  invalidateUserTemplatesCache();

  try {
    let token: string | undefined;
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data: { session } } = await sb.auth.getSession();
        token = session?.access_token;
      } catch {}
    }

    await fetch(`/api/user/templates?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {}
}

/* ============================================================================
   Per-Question Local Writing Draft History (Fallback for Guests / Drafts)
   ============================================================================ */

const WRITING_HISTORY_STORAGE_KEY = "lang_writing_draft_history_v1";
const MAX_LOCAL_HISTORY_PER_QUESTION = 8;

function buildWritingHistoryKey(exam: string, taskId: string, questionId?: string | null): string {
  const e = String(exam || "celpip").toLowerCase().trim();
  const t = String(taskId || "default").toLowerCase().trim();
  const q = String(questionId || "default").trim();
  return `${e}::${t}::${q}`;
}

export function getLocalWritingHistory(
  exam: string,
  taskId: string,
  questionId?: string | null
): WritingHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(WRITING_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, WritingHistoryEntry[]>;
    const key = buildWritingHistoryKey(exam, taskId, questionId);
    const list = Array.isArray(map?.[key]) ? map[key] : [];
    return list
      .filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
      .map((item) => ({
        ...item,
        text: normalizeTemplateFormatting(item.text),
      }));
  } catch {
    return [];
  }
}

export function saveLocalWritingDraftHistory(
  exam: string,
  taskId: string,
  questionId: string | null | undefined,
  text: string,
  options?: { scoreLabel?: string; goldenRewrite?: string }
): WritingHistoryEntry[] {
  const normalized = normalizeTemplateFormatting(text);
  const wordCount = normalized ? normalized.split(/\s+/).filter(Boolean).length : 0;
  if (typeof window === "undefined" || wordCount < 10) {
    return getLocalWritingHistory(exam, taskId, questionId);
  }
  try {
    const raw = localStorage.getItem(WRITING_HISTORY_STORAGE_KEY);
    const map: Record<string, WritingHistoryEntry[]> = raw ? JSON.parse(raw) : {};
    const key = buildWritingHistoryKey(exam, taskId, questionId);
    const existing = Array.isArray(map[key]) ? map[key] : [];

    // Deduplicate exact normalized text
    const filtered = existing.filter(
      (item) => normalizeTemplateFormatting(item.text) !== normalized
    );

    const nextEntry: WritingHistoryEntry = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: normalized,
      createdAt: new Date().toISOString(),
      source: "local",
      scoreLabel: options?.scoreLabel,
      goldenRewrite: options?.goldenRewrite
        ? normalizeTemplateFormatting(options.goldenRewrite)
        : undefined,
    };

    const updated = [nextEntry, ...filtered].slice(0, MAX_LOCAL_HISTORY_PER_QUESTION);
    map[key] = updated;
    localStorage.setItem(WRITING_HISTORY_STORAGE_KEY, JSON.stringify(map));
    return updated;
  } catch {
    return getLocalWritingHistory(exam, taskId, questionId);
  }
}

