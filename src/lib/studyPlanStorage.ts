"use client";

import { getSupabaseClient } from "@/lib/supabase";

export type TargetExamId = "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
export type SkillId = "speaking" | "writing" | "reading" | "listening";

export interface MilestoneTask {
    id: string;
    skill: SkillId;
    title: string;
    faTitle: string;
    durationMinutes: number;
    href: string;
    isWeakArea: boolean;
}

export interface UserStudyPlan {
    targetExam: TargetExamId;
    targetDate: string; // ISO date string (YYYY-MM-DD) or "unregistered"
    targetCLB: string; // e.g. "CLB 7", "CLB 9", "CLB 10+", "NCLC 7", "NCLC 8+"
    dailyMinutes: number; // 30, 60, 120
    weakSkills: SkillId[];
    onboardingCompleted: boolean;
    completedMilestones: string[]; // task IDs completed today
    lastActiveDate: string; // YYYY-MM-DD
}

const STORAGE_KEY = "lang_user_study_plan";

export const DEFAULT_STUDY_PLAN: UserStudyPlan = {
    targetExam: "celpip",
    targetDate: "2026-12-15",
    targetCLB: "CLB 9",
    dailyMinutes: 60,
    weakSkills: ["speaking", "writing"],
    onboardingCompleted: false,
    completedMilestones: [],
    lastActiveDate: "2026-10-31",
};

/**
 * Loads the current study plan from localStorage or defaults.
 * Resets completedMilestones if date has changed (new day).
 */
export function loadStudyPlan(): UserStudyPlan {
    if (typeof window === "undefined") return DEFAULT_STUDY_PLAN;

    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_STUDY_PLAN;

        const parsed = JSON.parse(raw) as UserStudyPlan;
        const today = new Date().toISOString().split("T")[0];

        // If today is a new day, clear daily completed checklist
        if (parsed.lastActiveDate !== today) {
            parsed.completedMilestones = [];
            parsed.lastActiveDate = today;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        }

        return { ...DEFAULT_STUDY_PLAN, ...parsed };
    } catch {
        return DEFAULT_STUDY_PLAN;
    }
}

/**
 * Saves study plan to localStorage and syncs with Supabase if session exists.
 */
export async function saveStudyPlan(plan: UserStudyPlan): Promise<void> {
    if (typeof window === "undefined") return;

    try {
        const today = new Date().toISOString().split("T")[0];
        const updatedPlan: UserStudyPlan = {
            ...plan,
            lastActiveDate: today,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedPlan));

        // Also sync primary exam to active exam key if changed
        const examKeyMap: Record<TargetExamId, string> = {
            "celpip": "celpip",
            "pte-core": "pte",
            "tcf-canada": "tcf",
            "tef-canada": "tef",
        };
        localStorage.setItem("activeExam", examKeyMap[plan.targetExam] || "celpip");

        // Sync with Supabase user metadata / table if connected
        const supabase = getSupabaseClient();
        if (supabase) {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    await supabase.from("user_study_plans").upsert({
                        user_id: user.id,
                        target_exam: plan.targetExam,
                        target_date: plan.targetDate,
                        target_clb: plan.targetCLB,
                        daily_minutes: plan.dailyMinutes,
                        weak_skills: plan.weakSkills,
                        onboarding_completed: plan.onboardingCompleted,
                        updated_at: new Date().toISOString(),
                    });
                }
            } catch {
                // Ignore remote network/auth errors in development
            }
        }
    } catch {
        // Ignore localStorage quota errors
    }
}

/**
 * Attempts to load study plan from Supabase for the authenticated user and syncs to localStorage.
 */
export async function fetchRemoteStudyPlan(): Promise<UserStudyPlan | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;
        const { data, error } = await supabase
            .from("user_study_plans")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle();

        if (error || !data) return null;

        const remotePlan: UserStudyPlan = {
            targetExam: (data.target_exam as TargetExamId) || "celpip",
            targetDate: data.target_date || "unregistered",
            targetCLB: data.target_clb || "CLB 9",
            dailyMinutes: data.daily_minutes || 60,
            weakSkills: Array.isArray(data.weak_skills) ? (data.weak_skills as SkillId[]) : ["speaking", "writing"],
            onboardingCompleted: data.onboarding_completed ?? true,
            completedMilestones: [],
            lastActiveDate: new Date().toISOString().split("T")[0],
        };
        if (typeof window !== "undefined") {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(remotePlan));
        }
        return remotePlan;
    } catch {
        return null;
    }
}

/**
 * Checks whether user has completed onboarding / has a defined study plan.
 */
export async function checkHasStudyPlan(): Promise<boolean> {
    const local = loadStudyPlan();
    if (local.onboardingCompleted) return true;

    const remote = await fetchRemoteStudyPlan();
    if (remote && remote.onboardingCompleted) return true;

    return false;
}

/**
 * Computes remaining days until target exam.
 */
export function getDaysRemaining(targetDate: string): number | null {
    if (!targetDate || targetDate === "unregistered") return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const target = new Date(targetDate);
    target.setHours(0, 0, 0, 0);

    const diffTime = target.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
}

/**
 * Generates tailored daily milestones based on exam, weak skills, and daily minutes.
 */
export function generateDailyMilestones(plan: UserStudyPlan): MilestoneTask[] {
    const isWeak = (skill: SkillId) => plan.weakSkills.includes(skill);
    const { targetExam } = plan;

    const taskPool: Record<TargetExamId, MilestoneTask[]> = {
        celpip: [
            {
                id: "celpip-speaking-1",
                skill: "speaking",
                title: "Speaking Task 1: Giving Advice",
                faTitle: "تمرین گفتاری تسک ۱: مشاوره به دوست",
                durationMinutes: 15,
                href: "/practice/celpip/speaking/1",
                isWeakArea: isWeak("speaking"),
            },
            {
                id: "celpip-writing-1",
                skill: "writing",
                title: "Writing Task 1: Formal Email",
                faTitle: "نگارش تسک ۱: ایمیل اداری در ۲۷ دقیقه",
                durationMinutes: 25,
                href: "/practice/celpip/writing/1",
                isWeakArea: isWeak("writing"),
            },
            {
                id: "celpip-reading-1",
                skill: "reading",
                title: "Reading Part 1: Correspondence",
                faTitle: "درک مطلب بخش ۱: مکاتبات و نامه‌ها",
                durationMinutes: 15,
                href: "/practice/celpip/reading/1",
                isWeakArea: isWeak("reading"),
            },
            {
                id: "celpip-listening-1",
                skill: "listening",
                title: "Listening Part 1: Problem Solving",
                faTitle: "شنیداری بخش ۱: حل مسئله روزمره",
                durationMinutes: 15,
                href: "/practice/celpip/listening/1",
                isWeakArea: isWeak("listening"),
            },
            {
                id: "celpip-writing-2",
                skill: "writing",
                title: "Writing Task 2: Survey Response",
                faTitle: "نگارش تسک ۲: پاسخ به نظرسنجی شهری",
                durationMinutes: 25,
                href: "/practice/celpip/writing/2",
                isWeakArea: isWeak("writing"),
            },
        ],
        "pte-core": [
            {
                id: "pte-read-aloud",
                skill: "speaking",
                title: "Speaking: Read Aloud (5 items)",
                faTitle: "روخوانی ۵ متن با تلفظ و روانی کلام",
                durationMinutes: 15,
                href: "/practice/pte-core/speaking/read_aloud",
                isWeakArea: isWeak("speaking"),
            },
            {
                id: "pte-write-email",
                skill: "writing",
                title: "Writing: Write Email in 9 mins",
                faTitle: "نگارش ایمیل موقعیتی در ۹ دقیقه",
                durationMinutes: 15,
                href: "/practice/pte-core/writing/write_email",
                isWeakArea: isWeak("writing"),
            },
            {
                id: "pte-wfd",
                skill: "listening",
                title: "Listening: Write from Dictation",
                faTitle: "املا و نگارش جمله از فایل صوتی (نمره بالا)",
                durationMinutes: 15,
                href: "/practice/pte-core/listening/wfd",
                isWeakArea: isWeak("listening"),
            },
            {
                id: "pte-fib-rw",
                skill: "reading",
                title: "Reading: Fill in the Blanks (R&W)",
                faTitle: "جاهای خالی کشویی خواندن و گرامر",
                durationMinutes: 15,
                href: "/practice/pte-core/reading/fib_rw",
                isWeakArea: isWeak("reading"),
            },
        ],
        "tcf-canada": [
            {
                id: "tcf-ee-1",
                skill: "writing",
                title: "Expression Écrite: Tâche 1 (Message court)",
                faTitle: "نگارش فرانسوی: پیام کوتاه دوستانه",
                durationMinutes: 20,
                href: "/practice/tcf-canada/writing/1",
                isWeakArea: isWeak("writing"),
            },
            {
                id: "tcf-eo-1",
                skill: "speaking",
                title: "Expression Orale: Tâche 1 (Entretien)",
                faTitle: "مکالمه فرانسوی: مصاحبه هدایت‌شده ۲ دقیقه‌ای",
                durationMinutes: 15,
                href: "/practice/tcf-canada/speaking/1",
                isWeakArea: isWeak("speaking"),
            },
            {
                id: "tcf-co-1",
                skill: "listening",
                title: "Compréhension Orale: Niveau A1-B2",
                faTitle: "شنیداری فرانسوی: مکالمات و پیام‌های روزمره",
                durationMinutes: 20,
                href: "/practice/tcf-canada/listening/1",
                isWeakArea: isWeak("listening"),
            },
        ],
        "tef-canada": [
            {
                id: "tef-ee-1",
                skill: "writing",
                title: "Expression Écrite: Section A (Fait divers)",
                faTitle: "نگارش فرانسوی: تکمیل خبر حادثه روزنامه",
                durationMinutes: 20,
                href: "/practice/tef-canada/writing/1",
                isWeakArea: isWeak("writing"),
            },
            {
                id: "tef-eo-1",
                skill: "speaking",
                title: "Expression Orale: Section A (10 questions)",
                faTitle: "مکالمه فرانسوی: طرح ۱۰ سوال از ممتحن",
                durationMinutes: 15,
                href: "/practice/tef-canada/speaking/1",
                isWeakArea: isWeak("speaking"),
            },
            {
                id: "tef-ce-1",
                skill: "reading",
                title: "Compréhension Écrite: Section A & B",
                faTitle: "درک متن فرانسوی: آگهی‌ها و مقالات کوتاه",
                durationMinutes: 20,
                href: "/practice/tef-canada/reading/1",
                isWeakArea: isWeak("reading"),
            },
        ],
    };

    const pool = taskPool[targetExam] || taskPool.celpip;

    // Prioritize weak skills first, then fill up to 2-3 items matching daily minutes
    const sorted = [...pool].sort((a, b) => (b.isWeakArea ? 1 : 0) - (a.isWeakArea ? 1 : 0));

    const maxItems = plan.dailyMinutes <= 30 ? 2 : plan.dailyMinutes <= 60 ? 3 : 4;
    return sorted.slice(0, maxItems);
}
