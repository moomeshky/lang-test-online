import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase";
import { normalizeExamSlug, type PracticeSubmissionRecord } from "@/lib/submissionsRepo";


export interface MistakeBankItem {
  id: string;
  original: string;
  corrected: string;
  explanation: string;
  type: "grammar" | "vocabulary" | "spelling" | "fluency" | "punctuation" | "other";
  date: string;
  task_name: string;
  exam?: string;
  skill?: string;
}

export interface SkillScoreSummary {
  skill: "speaking" | "writing" | "reading" | "listening";
  labelFa: string;
  icon: string;
  averageScore: number;
  maxScore: number;
  scorePercentage: number;
  completedCount: number;
  benchmarkLabel: string;
  targetScore: number;
  status: "needs_work" | "on_track" | "mastered";
}

export interface AnalyticsSummaryResponse {
  targetBenchmark: string; // e.g. "CLB 8", "CLB 9"
  targetScoreNumber: number; // e.g. 8 or 9
  currentEstimatedBenchmark: string | null; // e.g. "CLB 7.5" or null if 0 practices
  currentEstimatedScoreNumber: number | null; // e.g. 7.5 or null if 0 practices
  totalCompletedPractices: number;
  studyStreakDays: number;
  skillBreakdown: Record<"speaking" | "writing" | "reading" | "listening", SkillScoreSummary>;
  chartData: Array<{
    skill: string;
    skillFa: string;
    currentScore: number;
    targetScore: number;
    maxScore: number;
    completedCount: number;
  }>;
  mistakeBank: MistakeBankItem[];
  recentSubmissions: PracticeSubmissionRecord[];
  isSampleData: boolean;
}

function calculateStreakDays(timestamps: string[]): number {
  if (!timestamps || timestamps.length === 0) return 0;

  const dateSet = new Set(
    timestamps
      .map((ts) => {
        try {
          const d = new Date(ts);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
            d.getDate()
          ).padStart(2, "0")}`;
        } catch {
          return null;
        }
      })
      .filter(Boolean) as string[]
  );

  if (dateSet.size === 0) return 0;

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate()
  ).padStart(2, "0")}`;

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(
    yesterday.getDate()
  ).padStart(2, "0")}`;

  const hasToday = dateSet.has(todayStr);
  const hasYesterday = dateSet.has(yesterdayStr);

  if (!hasToday && !hasYesterday) {
    return 0;
  }

  let streak = 0;
  const check = new Date(hasToday ? today : yesterday);

  while (true) {
    const s = `${check.getFullYear()}-${String(check.getMonth() + 1).padStart(2, "0")}-${String(
      check.getDate()
    ).padStart(2, "0")}`;

    if (dateSet.has(s)) {
      streak++;
      check.setDate(check.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

// Curated high-yield starter mistakes when user has fresh profile
const STARTER_MISTAKES: MistakeBankItem[] = [
  {
    id: "seed-err-1",
    original: "Despite of my repeated phone calls to the front desk",
    corrected: "Despite my repeated phone calls / In spite of my repeated phone calls",
    explanation: "بعد از واژه «Despite» هرگز از حرف اضافه «of» استفاده نمی‌شود؛ یا از «Despite» تنها یا «In spite of» استفاده کنید.",
    type: "grammar",
    date: new Date(Date.now() - 86400000).toISOString(),
    task_name: "CELPIP Writing Task 1 (Email)",
    exam: "celpip",
    skill: "writing",
  },
  {
    id: "seed-err-2",
    original: "Um, uh, the graph illustrates that, euh...",
    corrected: "According to the provided chart, we can clearly observe...",
    explanation: "تکرار صداهای پرکننده مکث مانند «um» و «uh» نمره Fluency را کسر می‌کند؛ از عبارات انتقالی استاندارد بهره ببرید.",
    type: "fluency",
    date: new Date(Date.now() - 172800000).toISOString(),
    task_name: "CELPIP Speaking Task 3 (Describing a Scene)",
    exam: "celpip",
    skill: "speaking",
  },
  {
    id: "seed-err-3",
    original: "He gave me a valuable advice regarding the immigration process.",
    corrected: "He gave me valuable advice / a piece of valuable advice regarding...",
    explanation: "کلمه «advice» یک اسم غیرقابل شمارش است و آوردن حرف تعریف «a» پیش از آن از خطاهای رایج آزمون‌های زبان است.",
    type: "vocabulary",
    date: new Date(Date.now() - 259200000).toISOString(),
    task_name: "PTE Core Respond to a Situation",
    exam: "pte_core",
    skill: "writing",
  },
  {
    id: "seed-err-4",
    original: "The goverment must accomodate transit requirements.",
    corrected: "The government must accommodate transit requirements.",
    explanation: "املای دقیق واژگان کلیدی: government (دارای حرف n قبل از m) و accommodate (با دو c و دو m).",
    type: "spelling",
    date: new Date(Date.now() - 345600000).toISOString(),
    task_name: "CELPIP Writing Task 2 (Survey Response)",
    exam: "celpip",
    skill: "writing",
  },
  {
    id: "seed-err-5",
    original: "I am agree with the first proposal presented by the council.",
    corrected: "I agree with the first proposal / I am in agreement with...",
    explanation: "فعل «agree» نیاز به فعل کمکی «am» ندارد؛ جمله مستقیم «I agree» صحیح است.",
    type: "grammar",
    date: new Date(Date.now() - 432000000).toISOString(),
    task_name: "CELPIP Writing Task 2",
    exam: "celpip",
    skill: "writing",
  },
];

export async function GET(req: NextRequest) {
  // Read request.headers outside try/catch so Next.js 16 Cache Components
  // dynamic bailout (NEXT_PRERENDER_INTERRUPTED) propagates cleanly during build.
  const authHeader = req.headers.get("authorization") || undefined;

  try {
    const token = authHeader?.replace(/^Bearer\s+/i, "");

    let userId: string | null = null;
    let targetCLB = "CLB 8";
    let targetScoreNumber = 8;
    let targetExam = "celpip";

    const supabase = getSupabaseServerClient(token);

    if (supabase && token) {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser(token);
        if (user?.id) {
          userId = user.id;
        }
      } catch {
        // Token error ignored
      }
    }

    let submissions: PracticeSubmissionRecord[] = [];

    if (supabase && userId) {
      // 1. Fetch user study plan preferences
      try {
        const { data: planData } = await supabase
          .from("user_study_plans")
          .select("target_clb, target_exam")
          .eq("user_id", userId)
          .single();

        if (planData) {
          if (planData.target_clb) {
            targetCLB = planData.target_clb;
            const match = targetCLB.match(/\d+(\.\d+)?/);
            if (match) targetScoreNumber = parseFloat(match[0]);
          }
          if (planData.target_exam) targetExam = planData.target_exam;
        }
      } catch {
        // Study plan query fallback
      }

      // 2. Fetch submissions for user
      const { data, error } = await supabase
        .from("practice_submissions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        submissions = data as PracticeSubmissionRecord[];
      }
    }

    const hasRealSubmissions = submissions.length > 0;

    // Calculate Streak (0 if no submissions)
    const timestamps = submissions.map((s) => s.created_at || "").filter(Boolean);
    const studyStreakDays = hasRealSubmissions ? calculateStreakDays(timestamps) : 0;

    // Skills definition
    const skillsList: Array<"speaking" | "writing" | "reading" | "listening"> = [
      "speaking",
      "writing",
      "reading",
      "listening",
    ];

    const skillMeta: Record<
      "speaking" | "writing" | "reading" | "listening",
      { labelFa: string; icon: string; defaultMax: number }
    > = {
      speaking: { labelFa: "گفتار (Speaking)", icon: "🎙️", defaultMax: 12 },
      writing: { labelFa: "نگارش (Writing)", icon: "✍️", defaultMax: 12 },
      reading: { labelFa: "خواندن (Reading)", icon: "📖", defaultMax: 12 },
      listening: { labelFa: "شنیدار (Listening)", icon: "🎧", defaultMax: 12 },
    };

    const skillBreakdown = {} as Record<
      "speaking" | "writing" | "reading" | "listening",
      SkillScoreSummary
    >;

    let totalScoreSum = 0;
    let totalScoreCount = 0;

    for (const skill of skillsList) {
      const skillSubs = submissions.filter((s) => s.skill === skill);
      const meta = skillMeta[skill];

      if (skillSubs.length > 0) {
        const avg =
          skillSubs.reduce((acc, curr) => acc + (Number(curr.overall_score) || 0), 0) /
          skillSubs.length;
        const roundedAvg = Math.round(avg * 10) / 10;
        const maxScore = meta.defaultMax;
        const percentage = Math.min(100, Math.round((roundedAvg / maxScore) * 100));

        totalScoreSum += roundedAvg;
        totalScoreCount++;

        let status: "needs_work" | "on_track" | "mastered" = "on_track";
        if (roundedAvg >= targetScoreNumber) status = "mastered";
        else if (roundedAvg < targetScoreNumber - 1.5) status = "needs_work";

        skillBreakdown[skill] = {
          skill,
          labelFa: meta.labelFa,
          icon: meta.icon,
          averageScore: roundedAvg,
          maxScore,
          scorePercentage: percentage,
          completedCount: skillSubs.length,
          benchmarkLabel: `CLB ${Math.floor(roundedAvg)}`,
          targetScore: targetScoreNumber,
          status,
        };
      } else {
        // Zero submissions for this skill
        skillBreakdown[skill] = {
          skill,
          labelFa: meta.labelFa,
          icon: meta.icon,
          averageScore: 0,
          maxScore: 12,
          scorePercentage: 0,
          completedCount: 0,
          benchmarkLabel: "—",
          targetScore: targetScoreNumber,
          status: "needs_work",
        };
      }
    }

    // Overall current benchmark calculation
    let currentEstimatedScoreNumber: number | null = null;
    let currentEstimatedBenchmark: string | null = null;

    if (totalScoreCount > 0) {
      currentEstimatedScoreNumber = Math.round((totalScoreSum / totalScoreCount) * 10) / 10;
      currentEstimatedBenchmark = `CLB ${currentEstimatedScoreNumber}`;
    }

    // Build Recharts data array (empty if zero practices)
    const chartData = hasRealSubmissions
      ? [
          {
            skill: "Speaking",
            skillFa: "گفتار",
            currentScore: skillBreakdown.speaking.averageScore,
            targetScore: targetScoreNumber,
            maxScore: skillBreakdown.speaking.maxScore,
            completedCount: skillBreakdown.speaking.completedCount,
          },
          {
            skill: "Writing",
            skillFa: "نگارش",
            currentScore: skillBreakdown.writing.averageScore,
            targetScore: targetScoreNumber,
            maxScore: skillBreakdown.writing.maxScore,
            completedCount: skillBreakdown.writing.completedCount,
          },
          {
            skill: "Reading",
            skillFa: "خواندن",
            currentScore: skillBreakdown.reading.averageScore,
            targetScore: targetScoreNumber,
            maxScore: skillBreakdown.reading.maxScore,
            completedCount: skillBreakdown.reading.completedCount,
          },
          {
            skill: "Listening",
            skillFa: "شنیدار",
            currentScore: skillBreakdown.listening.averageScore,
            targetScore: targetScoreNumber,
            maxScore: skillBreakdown.listening.maxScore,
            completedCount: skillBreakdown.listening.completedCount,
          },
        ]
      : [];

    // Extract and deduplicate Mistake Bank items
    const mistakeMap = new Map<string, MistakeBankItem>();

    submissions.forEach((sub) => {
      const fb = sub.feedback_data || {};
      const dateStr = sub.created_at || new Date().toISOString();
      const taskName = sub.task_id || "Practice Task";

      // Writing inline errors
      if (Array.isArray(fb.in_line_corrections)) {
        fb.in_line_corrections.forEach((err: any, idx: number) => {
          const orig = (err.original || "").trim();
          const corr = (err.corrected || "").trim();
          if (!orig || !corr) return;

          const key = `${orig.toLowerCase()}:::${corr.toLowerCase()}`;
          if (!mistakeMap.has(key)) {
            const rawType = (err.type || "grammar").toLowerCase();
            const type = rawType.includes("vocab")
              ? "vocabulary"
              : rawType.includes("spell")
              ? "spelling"
              : rawType.includes("punct")
              ? "punctuation"
              : "grammar";

            mistakeMap.set(key, {
              id: `mistake-${sub.id || "sub"}-w-${idx}`,
              original: orig,
              corrected: corr,
              explanation: err.explanation || "تصحیح خطای دستوری بر اساس سنجه‌های آزمون.",
              type,
              date: dateStr,
              task_name: taskName,
              exam: sub.exam,
              skill: "writing",
            });
          }
        });
      }

      // Speaking speech errors
      if (Array.isArray(fb.speech_errors)) {
        fb.speech_errors.forEach((err: any, idx: number) => {
          const orig = (err.phrase || "").trim();
          const corr = (err.correction || "").trim();
          if (!orig || !corr) return;

          const key = `${orig.toLowerCase()}:::${corr.toLowerCase()}`;
          if (!mistakeMap.has(key)) {
            const rawCat = (err.category || "").toLowerCase();
            const type = rawCat.includes("filler")
              ? "fluency"
              : rawCat.includes("vocab")
              ? "vocabulary"
              : "grammar";

            mistakeMap.set(key, {
              id: `mistake-${sub.id || "sub"}-s-${idx}`,
              original: orig,
              corrected: corr,
              explanation: err.explanation || "کاهش تکیه‌کلام‌های صوتی و ارتقای روانی کلام.",
              type,
              date: dateStr,
              task_name: taskName,
              exam: sub.exam,
              skill: "speaking",
            });
          }
        });
      }
    });

    // Deduplicated mistakes from real submissions (empty if 0 submissions)
    const deduplicatedMistakes = Array.from(mistakeMap.values());

    const payload: AnalyticsSummaryResponse = {
      targetBenchmark: targetCLB,
      targetScoreNumber,
      currentEstimatedBenchmark,
      currentEstimatedScoreNumber,
      totalCompletedPractices: submissions.length,
      studyStreakDays,
      skillBreakdown,
      chartData,
      mistakeBank: deduplicatedMistakes.slice(0, 50),
      recentSubmissions: submissions.slice(0, 10),
      isSampleData: false,
    };

    return NextResponse.json({ success: true, data: payload });
  } catch (error: any) {
    console.error("[Analytics Summary API] Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate analytics summary" },
      { status: 500 }
    );
  }
}

