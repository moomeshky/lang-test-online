"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Compass,
  Calendar,
  Target,
  Clock,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Check,
  Award,
  Zap,
  BookOpen,
  Headphones,
  Mic,
  PenTool,
  ShieldCheck,
  ChevronRight,
} from "lucide-react";
import {
  type TargetExamId,
  type SkillId,
  type UserStudyPlan,
  loadStudyPlan,
  saveStudyPlan,
  generateDailyMilestones,
  getDaysRemaining,
  DEFAULT_STUDY_PLAN,
} from "@/lib/studyPlanStorage";
import { FlagIcon } from "@/components/FlagIcon";
import { ENABLED_EXAMS, type EnabledExamSlug } from "@/lib/examConfig";
import { usePlatform } from "@/components/PlatformContext";

const EXAM_OPTIONS: {
  id: TargetExamId;
  title: string;
  faTitle: string;
  lang: "en" | "fr";
  badge: string;
  desc: string;
  gradient: string;
  flag: "ca" | "gb" | "fr";
  features: string[];
}[] = [
  {
    id: "celpip",
    title: "CELPIP General",
    faTitle: "سلپیپ جنرال کانادا",
    lang: "en",
    badge: "CLB 4–12",
    desc: "آزمون ۱۰۰٪ کانادایی ویژه اقامت دائم اکسپرس انتری با لهجه و موضوعات روزمره کانادا",
    gradient: "from-red-500/10 via-red-500/5 to-transparent border-red-500/30 hover:border-red-500",
    flag: "ca",
    features: ["تلفظ و لیسنینگ بومی کانادایی", "بخش اسپیکینگ بدون مصاحبه‌گر حضوری", "سیستم نگارش ایمیل و نظرسنجی"],
  },
  {
    id: "pte-core",
    title: "PTE Core™",
    faTitle: "پی‌تی‌ای کور پیرسون",
    lang: "en",
    badge: "Pearson Scale",
    desc: "سریع‌ترین آزمون کامپیوتری پذیرفته‌شده توسط اداره مهاجرت کانادا با تصحیح هوش مصنوعی در ۲ روز",
    gradient: "from-teal-500/10 via-teal-500/5 to-transparent border-teal-500/30 hover:border-teal-500",
    flag: "gb",
    features: ["تطبیق فوری نمرات متقاطع (Integrated)", "تسریع در اعلام کارنامه در ۴۸ ساعت", "تسک‌های متنوع کوتاه‌مدت"],
  },
  {
    id: "tcf-canada",
    title: "TCF Canada",
    faTitle: "تی‌سی‌اف کانادا (FEI)",
    lang: "fr",
    badge: "NCLC 4–12",
    desc: "آزمون رسمی زبان فرانسه با ۳۹ سوال تستی بدون نمره منفی و ۵۰ امتیاز بونوس اکسپرس انتری",
    gradient: "from-blue-500/10 via-blue-500/5 to-transparent border-blue-500/30 hover:border-blue-500",
    flag: "fr",
    features: ["بدون نمره منفی در بخش چندگزینه‌ای", "کسب ۵۰ امتیاز اضافی CRS با سطح B2", "اعتبار کامل در فدرال و استان‌ها"],
  },
  {
    id: "tef-canada",
    title: "TEF Canada",
    faTitle: "تف کانادا (CCIP)",
    lang: "fr",
    badge: "NCLC 4–12",
    desc: "سنجش بین‌المللی اتاق بازرگانی پاریس ویژه مهاجرت به کانادا و برنامه‌های استانی کبک",
    gradient: "from-rose-500/10 via-rose-500/5 to-transparent border-rose-500/30 hover:border-rose-500",
    flag: "fr",
    features: ["پذیرفته‌شده در تمام برنامه‌های مهاجرتی", "شامل بخش‌های درک مطلب و بیان شفاهی", "تسک‌های استاندارد محیط کار"],
  },
];

const TIMELINE_OPTIONS = [
  { id: "1m", label: "کمتر از ۱ ماه (فشرده)", enLabel: "< 1 Month", days: 25, hint: "توصیه: روزانه ۶۰ تا ۹۰ دقیقه تمرین هدفمند" },
  { id: "2m", label: "۱ تا ۲ ماه (پیشنهادی)", enLabel: "1-2 Months", days: 45, hint: "سرعت استاندارد برای جهش نمره بین دو سطح" },
  { id: "3m", label: "بیش از ۳ ماه (بلندمدت)", enLabel: "3+ Months", days: 90, hint: "برنامه پایه‌ای تقویت مهارت‌ها از پایه" },
  { id: "unregistered", label: "هنوز ثبت‌نام نکرده‌ام", enLabel: "Not yet registered", days: 0, hint: "تنظیم بر اساس هدف زمانی تقریبی" },
];

const ENGLISH_BENCHMARKS = [
  {
    id: "CLB 7",
    title: "CLB 7 (سطح متوسط B2)",
    badge: "حداقل اکسپرس انتری",
    desc: "کف امتیاز لازم برای ورود به حوضچه اکسپرس انتری با سابقه کار و سن مناسب",
    pointsBonus: "کسب امتیاز پایه FSW",
  },
  {
    id: "CLB 8",
    title: "CLB 8 (سطح پیشرفته کاری)",
    badge: "امتیاز رقابتی",
    desc: "جهش نمرات در بخش‌های مهارتی بدون نیاز به جاب‌آفر",
    pointsBonus: "افزایش ۵۰+ امتیاز CRS",
  },
  {
    id: "CLB 9",
    title: "CLB 9 (سطح طلایی اقامت دائم)",
    badge: "حداکثر جهش CRS",
    desc: "سطح هدف ایده‌آل برای کسب حداکثر ضریب مهارت‌های دوگانه (Skill Transferability)",
    pointsBonus: "بیش از ۱۰۰+ امتیاز CRS",
    recommended: true,
  },
  {
    id: "CLB 10+",
    title: "CLB 10+ — پیشرفته (C1)",
    badge: "بالاترین سطح سنجش",
    desc: "حداکثر نمره ممکن زبان انگلیسی در اکسپرس انتری و قبولی در دراوهای عمومی",
    pointsBonus: "حداکثر سقف ممکن زبان",
  },
];

const FRENCH_BENCHMARKS = [
  {
    id: "NCLC 7",
    title: "NCLC 7 (Niveau B2 Avancé)",
    badge: "بونوس طلایی فرانسه",
    desc: "آستانه کسب ۵۰ امتیاز بونوس زبان فرانسه + واجد شرایط شدن در دسته‌بندی دراوهای فرانسوی‌زبان کانادا",
    pointsBonus: "۵۰+ امتیاز بونوس فرانسه در اکسپرس انتری",
    recommended: true,
  },
  {
    id: "NCLC 8+",
    title: "NCLC 8+ (Niveau C1 Maîtrise)",
    badge: "تسلط حرفه‌ای عالی",
    desc: "بالاترین امتیاز زبانی و شانس قطعی قبولی در دراوهای فدرال و نامزدی‌های استانی انتاریو و آلبرتا",
    pointsBonus: "حداکثر امتیاز فرانسوی‌زبانان",
  },
];

const DAILY_TIME_OPTIONS: Array<{
  minutes: number;
  label: React.ReactNode;
  enLabel: string;
  desc: string;
  recommended?: boolean;
}> = [
  {
    minutes: 30,
    label: "30 دقیقه در روز",
    enLabel: "30 mins / day",
    desc: "سبک — مناسب افراد شاغل",
  },
  {
    minutes: 60,
    label: "1 ساعت در روز",
    enLabel: "1 hour / day",
    desc: "پیشنهادی و بهینه",
    recommended: true,
  },
  {
    minutes: 120,
    label: "2 ساعت در روز",
    enLabel: "2 hours / day",
    desc: "متمرکز و جدی",
  },
  {
    minutes: 210,
    label: (
      <>
        <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
          3–4+
        </span>{" "}
        ساعت در روز
      </>
    ),
    enLabel: "3–4+ hours / day",
    desc: "فشرده — کمپ قبل از آزمون",
  },
];

const SKILL_ITEMS: { id: SkillId; title: string; faTitle: string; icon: React.ReactNode }[] = [
  { id: "speaking", title: "Speaking", faTitle: "بیان شفاهی و مکالمه", icon: <Mic className="w-5 h-5 text-rose-500" /> },
  { id: "writing", title: "Writing", faTitle: "نگارش و ایمیل‌نویسی", icon: <PenTool className="w-5 h-5 text-indigo-500" /> },
  { id: "reading", title: "Reading", faTitle: "درک مطلب متون", icon: <BookOpen className="w-5 h-5 text-teal-500" /> },
  { id: "listening", title: "Listening", faTitle: "مهارت شنیداری صوتی", icon: <Headphones className="w-5 h-5 text-amber-500" /> },
];

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setActiveExam, setActiveLanguage } = usePlatform();

  const [step, setStep] = useState<number>(1);
  const [isSaving, setIsSaving] = useState(false);

  // Form selections
  const [targetExam, setTargetExam] = useState<TargetExamId>("celpip");
  const [selectedTimeline, setSelectedTimeline] = useState<string>("2m");
  const [targetDate, setTargetDate] = useState<string>("");
  const [targetCLB, setTargetCLB] = useState<string>("CLB 9");
  const [dailyMinutes, setDailyMinutes] = useState<number>(60);
  const [weakSkills, setWeakSkills] = useState<SkillId[]>(["speaking", "writing"]);

  // Load existing plan if previously set (normalize to enabled exams if French is hidden)
  const visibleExamOptions = EXAM_OPTIONS.filter((e) =>
    ENABLED_EXAMS.includes(e.id as EnabledExamSlug)
  );

  useEffect(() => {
    const existing = loadStudyPlan();
    const isAllowed = ENABLED_EXAMS.includes(existing.targetExam as EnabledExamSlug);
    if (existing.targetExam && isAllowed) {
      setTargetExam(existing.targetExam);
      if (existing.targetCLB) setTargetCLB(existing.targetCLB);
    } else {
      setTargetExam("celpip");
      setTargetCLB("CLB 9");
    }
    if (existing.dailyMinutes) setDailyMinutes(existing.dailyMinutes);
    if (existing.weakSkills && existing.weakSkills.length > 0) setWeakSkills(existing.weakSkills);

    if (existing.targetDate && existing.targetDate !== "unregistered") {
      setTargetDate(existing.targetDate);
      setSelectedTimeline("custom");
    } else {
      applyTimelineSelection("2m", 45);
    }
  }, []);

  const isFrench = targetExam === "tcf-canada" || targetExam === "tef-canada";
  const benchmarkOptions = isFrench ? FRENCH_BENCHMARKS : ENGLISH_BENCHMARKS;

  const applyTimelineSelection = (id: string, days: number) => {
    setSelectedTimeline(id);
    if (id === "unregistered") {
      setTargetDate("unregistered");
    } else {
      const d = new Date();
      d.setDate(d.getDate() + days);
      setTargetDate(d.toISOString().split("T")[0]);
    }
  };

  const toggleWeakSkill = (skill: SkillId) => {
    if (weakSkills.includes(skill)) {
      if (weakSkills.length > 1) {
        setWeakSkills(weakSkills.filter((s) => s !== skill));
      }
    } else {
      setWeakSkills([...weakSkills, skill]);
    }
  };

  const handleNextStep = () => {
    if (step < 4) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      handleFinalSave();
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      setStep(step - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleFinalSave = async () => {
    setIsSaving(true);
    const finalPlan: UserStudyPlan = {
      targetExam,
      targetDate: targetDate || "unregistered",
      targetCLB,
      dailyMinutes,
      weakSkills,
      onboardingCompleted: true,
      completedMilestones: [],
      lastActiveDate: new Date().toISOString().split("T")[0],
    };

    await saveStudyPlan(finalPlan);

    // Sync chosen exam into PlatformContext and localStorage, then route directly to its hub
    const normalizedExam = String(targetExam || "celpip").toLowerCase().replace(/_/g, "-");
    let platformExam: "CELPIP" | "PTE Core" | "TCF" | "TEF" = "CELPIP";
    let examKeyShort: "celpip" | "pte" | "tcf" | "tef" = "celpip";
    let examLang: "en" | "fr" = "en";
    let targetHub = "/practice/celpip";

    if (normalizedExam === "pte-core" || normalizedExam === "pte") {
      platformExam = "PTE Core";
      examKeyShort = "pte";
      examLang = "en";
      targetHub = "/practice/pte-core";
    } else if (normalizedExam === "tcf-canada" || normalizedExam === "tcf") {
      platformExam = "TCF";
      examKeyShort = "tcf";
      examLang = "fr";
      targetHub = "/practice/tcf-canada";
    } else if (normalizedExam === "tef-canada" || normalizedExam === "tef") {
      platformExam = "TEF";
      examKeyShort = "tef";
      examLang = "fr";
      targetHub = "/practice/tef-canada";
    }

    setActiveExam(platformExam);
    setActiveLanguage(examLang);
    try {
      localStorage.setItem("lang_active_exam", platformExam);
      localStorage.setItem("activeExam", examKeyShort);
    } catch {}

    setIsSaving(false);
    router.push(targetHub);
  };

  // Build preview of daily milestones for Step 4
  const previewPlan: UserStudyPlan = {
    targetExam,
    targetDate: targetDate || "unregistered",
    targetCLB,
    dailyMinutes,
    weakSkills,
    onboardingCompleted: true,
    completedMilestones: [],
    lastActiveDate: new Date().toISOString().split("T")[0],
  };
  const plannedTasks = generateDailyMilestones(previewPlan);
  const remainingDays = getDaysRemaining(targetDate);
  const activeExamData = visibleExamOptions.find((e) => e.id === targetExam) || visibleExamOptions[0] || EXAM_OPTIONS[0];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 sm:py-12" dir="rtl">
      {/* Top Header Card */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold mb-3">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>تنظیم برنامه هوشمند مطالعاتی (AI Study Onboarding)</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
          طراحی نقشه راه هوشمند آمادگی آزمون شما
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto mt-2 leading-relaxed">
          تنها با ۳ گام ساده، هوش مصنوعی برنامه‌ای شخصی‌سازی‌شده متناسب با تاریخ آزمون و نقاط ضعف شما تدوین می‌کند.
        </p>

        {/* Step Progress Tracker */}
        <div className="mt-8 max-w-2xl mx-auto w-full">
          <div className="flex items-center justify-between relative w-full">
            <div className="absolute top-1/2 -translate-y-1/2 start-0 end-0 h-1 bg-slate-200 dark:bg-slate-800 z-0" />
            <div
              className="absolute top-1/2 -translate-y-1/2 start-0 h-1 bg-indigo-600 transition-all duration-500 z-0"
              style={{ width: `${((step - 1) / 3) * 100}%` }}
            />

            {[
              { num: 1, title: "انتخاب آزمون" },
              { num: 2, title: "زمان و نمره هدف" },
              { num: 3, title: "زمان روزانه و مهارت‌ها" },
              { num: 4, title: "برنامه پیشنهادی" },
            ].map((s) => {
              const isDone = s.num < step;
              const isCurrent = s.num === step;
              return (
                <div key={s.num} className="relative z-10 flex flex-col items-center">
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center font-bold text-xs transition-all duration-300 shadow-sm ${
                      isDone
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                        ? "bg-indigo-600 text-white ring-4 ring-indigo-500/20 shadow-indigo-500/30"
                        : "bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 text-slate-400"
                    }`}
                  >
                    {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : s.num}
                  </div>
                  <span
                    className={`text-[11px] font-bold mt-2 whitespace-nowrap hidden sm:block ${
                      isCurrent
                        ? "text-indigo-600 dark:text-indigo-400"
                        : isDone
                        ? "text-slate-700 dark:text-slate-300"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {s.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Form Container */}
      <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden p-6 sm:p-8 transition-all">
        {/* STEP 1: TARGET EXAM SELECTION */}
        {step === 1 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>🎯</span>
                <span>گام اول: کدام آزمون زبان را برای پرونده مهاجرتی خود انتخاب کرده‌اید؟</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                تمامی منابع تمرینی، شبیه‌سازها، زمان‌بندی‌ها و تصحیح‌کننده‌های هوشمند بر اساس این آزمون تنظیم خواهند شد.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
              {visibleExamOptions.map((exam) => {
                const isSelected = targetExam === exam.id;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      setTargetExam(exam.id);
                      if (exam.lang === "fr" && !targetCLB.startsWith("NCLC")) {
                        setTargetCLB("NCLC 7");
                      } else if (exam.lang === "en" && !targetCLB.startsWith("CLB")) {
                        setTargetCLB("CLB 9");
                      }
                    }}
                    className={`p-5 rounded-2xl border text-start transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between gap-4 ${
                      isSelected
                        ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-600 ring-2 ring-indigo-500/20 shadow-md"
                        : `bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 ${exam.gradient}`
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <FlagIcon country={exam.flag} className="w-5 h-3.5 rounded-xs shadow-xs" />
                          <h3 className="font-extrabold text-base text-slate-900 dark:text-white" dir="ltr">
                            {exam.title}
                          </h3>
                        </div>
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {exam.badge}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
                        {exam.faTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                        {exam.desc}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                      {exam.features.map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>

                    {isSelected && (
                      <div className="absolute top-3 end-3 w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: TIMELINE & TARGET BENCHMARK */}
        {step === 2 && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Section A: Timeline */}
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>📅</span>
                  <span>گام دوم (الف): تاریخ آزمون یا زمان باقیمانده تا روز امتحان</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  شمارش معکوس زنده و سرعت مطالعه روزانه بر اساس این تاریخ تدوین خواهد شد.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TIMELINE_OPTIONS.map((item) => {
                  const isSelected = selectedTimeline === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => applyTimelineSelection(item.id, item.days)}
                      className={`p-4 rounded-2xl border text-start transition cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? "bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-600 ring-2 ring-indigo-500/20 text-indigo-900 dark:text-indigo-200"
                          : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span className="font-extrabold text-sm">{item.label}</span>
                        <bdi
                          dir="ltr"
                          className="text-xs font-mono text-slate-400 inline-block [unicode-bidi:isolate] shrink-0"
                        >
                          {item.enLabel}
                        </bdi>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{item.hint}</span>
                    </button>
                  );
                })}
              </div>

              {/* Exact Calendar Date Option */}
              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  یا تعیین تاریخ دقیق میلادی آزمون:
                </label>
                <div className="relative max-w-sm">
                  <input
                    type="date"
                    min={new Date().toISOString().split("T")[0]}
                    value={targetDate === "unregistered" ? "" : targetDate}
                    onChange={(e) => {
                      setTargetDate(e.target.value);
                      setSelectedTimeline("custom");
                    }}
                    className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    dir="ltr"
                  />
                  <Calendar className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Section B: Target Benchmark Score */}
            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🏆</span>
                  <span>گام دوم (ب): سطح نمره هدف شما بر پایه استاندارد کانادا ({isFrench ? "NCLC" : "CLB"})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  سیستم هوشمند ارزیابی، بازخوردها و نمونه پاسخ‌ها را متناسب با این سطح معیار بهینه‌سازی می‌کند.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {benchmarkOptions.map((bench) => {
                  const isSelected = targetCLB === bench.id;
                  return (
                    <button
                      key={bench.id}
                      type="button"
                      onClick={() => setTargetCLB(bench.id)}
                      className={`p-4 rounded-2xl border text-start transition cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? "bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-600 ring-2 ring-indigo-500/20"
                          : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1 gap-2">
                          <span className="font-extrabold text-sm text-slate-900 dark:text-white" dir="rtl">
                            {bench.title}
                          </span>
                          {"recommended" in bench && bench.recommended && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              پیشنهادی اکسپرس انتری
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {bench.desc}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <Zap className="w-3.5 h-3.5" />
                        <span>{bench.pointsBonus}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: DAILY TIME & PRIORITY SKILLS */}
        {step === 3 && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Section A: Daily Time Commitment */}
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>⏱️</span>
                  <span>گام سوم (الف): زمان در دسترس شما برای مطالعه و حل تمرین در روز</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  تعداد ماموریت‌ها و تسک‌های روزانه به صورت هوشمند بر این اساس تقسیم خواهد شد.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {DAILY_TIME_OPTIONS.map((time) => {
                  const isSelected = dailyMinutes === time.minutes;
                  return (
                    <button
                      key={time.minutes}
                      type="button"
                      onClick={() => setDailyMinutes(time.minutes)}
                      className={`p-4 rounded-2xl border text-start transition cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 ring-2 ring-indigo-500/20 text-indigo-950 dark:text-indigo-200"
                          : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">{time.label}</span>
                        {time.recommended && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                            بهینه
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {time.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section B: Weak Skills / Priority Focus */}
            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>🎯</span>
                  <span>گام سوم (ب): مهارت‌هایی که نیاز به تقویت و تمرکز ویژه دارند (Weak Areas)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  می‌توانید یک یا چند مهارت را انتخاب کنید. منتور هوشمند تمرین‌های بیشتری از این بخش‌ها در چک‌لیست روزانه قرار می‌دهد.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {SKILL_ITEMS.map((skill) => {
                  const isSelected = weakSkills.includes(skill.id);
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() => toggleWeakSkill(skill.id)}
                      className={`p-4 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-center gap-2 ${
                        isSelected
                          ? "bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-2 ring-rose-500/20 text-rose-800 dark:text-rose-200 shadow-sm"
                          : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                      }`}
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        {skill.icon}
                      </div>
                      <span className="font-extrabold text-xs" dir="ltr">{skill.title}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{skill.faTitle}</span>
                      {isSelected ? (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          نیاز به تقویت ویژه
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">اولویت عادی</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: SUMMARY & AI ROADMAP CONFIRMATION */}
        {step === 4 && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div className="p-5 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-transparent border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                  <Sparkles className="w-4 h-4" />
                  <span>نقشه راه اختصاصی شما با هوش مصنوعی تدوین شد</span>
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  برنامه مطالعاتی جامع برای آزمون {activeExamData.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  هدف: کسب {targetCLB} با روزانه {dailyMinutes} دقیقه تمرین هدفمند
                </p>
              </div>

              <div className="text-center sm:text-end shrink-0">
                <span className="text-xs text-slate-400 block mb-0.5">شمارش معکوس آزمون</span>
                <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                  {remainingDays !== null ? `${remainingDays} روز` : "تعیین نشده"}
                </span>
              </div>
            </div>

            {/* Today's Proposed Mission Preview */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>🚀</span>
                <span>ماموریت روزانه نمونه (Today's Action Plan):</span>
              </h4>

              <div className="space-y-2.5">
                {plannedTasks.map((task, idx) => (
                  <div
                    key={task.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                        {idx + 1}
                      </div>
                      <div>
                        <h5 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {task.faTitle}
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                          {task.title}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.isWeakArea && (
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60">
                          اولویت تمرکز
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        ⏱️ {task.durationMinutes} دقیقه
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Profile sync note */}
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-xs flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                برنامه شما به صورت خودکار در فضای ابری حساب کاربری و حافظه دستگاه ذخیره شده و همواره از بخش بالای داشبورد قابل ویرایش خواهد بود.
              </span>
            </div>
          </div>
        )}

        {/* Navigation Buttons Footer */}
        <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>مرحله قبلی</span>
            </button>
          ) : (
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            >
              رد شدن و ورود به داشبورد
            </Link>
          )}

          <button
            type="button"
            onClick={handleNextStep}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{step === 4 ? "تأیید نهایی و ورود به داشبورد 🚀" : "مرحله بعدی"}</span>
                {step < 4 && <ArrowLeft className="w-4 h-4" />}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}

