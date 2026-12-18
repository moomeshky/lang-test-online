"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  Mic,
  PenTool,
  BookOpen,
  Headphones,
  ChevronRight,
  Clock,
  ShieldAlert,
  Sliders,
} from "lucide-react";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import {
  getQuestionCountForTask,
  fetchRemoteTaskCounts,
  canonicalTaskCode,
  normTaskCode,
} from "@/lib/questionsRepo";
import { usePlatform } from "@/components/PlatformContext";

const PTE_ACRONYMS: Record<string, string> = {
  read_aloud: "RA",
  repeat_sentence: "RS",
  describe_image: "DI",
  respond_situation: "RTS",
  answer_short_question: "ASQ",
  summarize_written_text: "SWT",
  write_email: "WE",
  fib_rw: "FIB-RW",
  mcm_r: "MCM-R",
  reorder: "RO",
  fib_r: "FIB-R",
  mcs_r: "MCS-R",
  sst: "SST",
  mcm_l: "MCM-L",
  fib_l: "FIB-L",
  mcs_l: "MCS-L",
  smw: "SMW",
  hiw: "HIW",
  wfd: "WFD",
};

interface PteTask {
  code: string;
  name: string;
  faName: string;
  badge?: string;
  faBadge?: string;
  duration: string;
  description: string;
  faDesc: string;
  href: string;
}

interface PteSkillSection {
  id: "speaking" | "writing" | "reading" | "listening";
  title: string;
  faTitle: string;
  durationBadge: string;
  totalTasks: string;
  icon: React.ComponentType<{ className?: string }>;
  tasks: PteTask[];
}

const PTE_SKILLS: PteSkillSection[] = [
  {
    id: "speaking",
    title: "Speaking",
    faTitle: "مهارت گفتاری",
    durationBadge: "~30–35 min",
    totalTasks: "5 Task Types",
    icon: Mic,
    tasks: [
      {
        code: "read_aloud",
        name: "Read Aloud",
        faName: "روخوانی متن با تلفظ صحیح",
        badge: "Speaking & Reading",
        faBadge: "گفتاری + خواندن",
        duration: "35s prep • 40s • 6–7 items",
        description:
          "Read a short passage (up to 60 words) aloud naturally with proper pronunciation and oral fluency.",
        faDesc:
          "روخوانی متن کوتاه (تا ۶۰ کلمه) با تلفظ صحیح، تکیه صوتی مناسب و روانی کلام طبیعی پس از ۳۵ ثانیه آمادگی (۶ الی ۷ آیتم).",
        href: "/practice/pte-core/speaking/read_aloud",
      },
      {
        code: "repeat_sentence",
        name: "Repeat Sentence",
        faName: "تکرار جمله بلافاصله پس از شنیدن",
        badge: "High Weight",
        faBadge: "ضریب نمره بسیار بالا",
        duration: "15s • 10–12 items",
        description:
          "Listen to a 3–9 second recording and repeat the exact sentence with matching rhythm and intonation.",
        faDesc:
          "شنیدن فایل صوتی ۳ تا ۹ ثانیه‌ای و تکرار کلمه‌به‌کلمه جمله با همان لحن و ریتم در ۱۵ ثانیه (۱۰ تا ۱۲ آیتم).",
        href: "/practice/pte-core/speaking/repeat_sentence",
      },
      {
        code: "describe_image",
        name: "Describe Image",
        faName: "توصیف نمودار یا تصویر",
        badge: "Speaking",
        faBadge: "مهارت گفتاری",
        duration: "25s prep • 40s • 3–4 items",
        description:
          "Analyze a chart, graph, map, or process illustration (25s prep) and describe its key trends within 40 seconds.",
        faDesc:
          "تحلیل نمودار ستونی، خطی، نقشه یا فرآیند (۲۵ ثانیه آمادگی) و بیان روندهای اصلی، بالاترین و پایین‌ترین نقاط در ۴۰ ثانیه.",
        href: "/practice/pte-core/speaking/describe_image",
      },
      {
        code: "respond_situation",
        name: "Respond to a Situation",
        faName: "پاسخ گفتاری به موقعیت کاری/روزمره",
        badge: "Core Only",
        faBadge: "اختصاصی PTE Core",
        duration: "20s prep • 40s • 2–3 items",
        description:
          "Listen to and read a real-life workplace or everyday situation (20s prep) and speak your response into the mic (40s).",
        faDesc:
          "خواندن و شنیدن موقعیتی روزمره یا کاری (۲۰ ثانیه آمادگی) و ارائه پاسخ حرفه‌ای، کاربردی و محترمانه در میکروفون (۴۰ ثانیه).",
        href: "/practice/pte-core/speaking/respond_situation",
      },
      {
        code: "answer_short_question",
        name: "Answer Short Question",
        faName: "پاسخ کوتاه تک‌کلمه‌ای به پرسش",
        badge: "Speaking & Listening",
        faBadge: "گفتاری + شنیداری",
        duration: "10s • 5–6 items",
        description:
          "Listen to a simple question and provide a direct, single-word or few-word accurate response within 10 seconds.",
        faDesc:
          "شنیدن پرسشی درباره دانش عمومی روزمره و پاسخ سریع در قالب یک یا چند کلمه دقیق در ۱۰ ثانیه (۵ تا ۶ آیتم).",
        href: "/practice/pte-core/speaking/answer_short_question",
      },
    ],
  },
  {
    id: "writing",
    title: "Writing",
    faTitle: "مهارت نگارش",
    durationBadge: "~28 min",
    totalTasks: "2 Task Types",
    icon: PenTool,
    tasks: [
      {
        code: "summarize_written_text",
        name: "Summarize Written Text",
        faName: "خلاصه‌سازی متن نوشتاری (۲۵ تا ۵۰ کلمه)",
        badge: "Writing & Reading",
        faBadge: "نگارش + خواندن",
        duration: "10 min • 25–50 words",
        description:
          "Read a passage of up to 200 words and summarize its main points in 25 to 50 words within 10 minutes.",
        faDesc:
          "خواندن متنی تا ۲۰۰ کلمه و خلاصه کردن نکات اصلی در ۲۵ تا ۵۰ کلمه (استاندارد رسمی PTE Core در تایمر مستقل ۱۰ دقیقه‌ای).",
        href: "/practice/pte-core/writing/summarize_written_text",
      },
      {
        code: "write_email",
        name: "Write Email",
        faName: "نگارش ایمیل در ۹ دقیقه",
        badge: "Core Only",
        faBadge: "اختصاصی PTE Core",
        duration: "9 min • 50–120 words",
        description:
          "Write a situational email (50–120 words; optimal 80–120 words) addressing all three bullet prompts thoroughly in 9 minutes.",
        faDesc:
          "نوشتن ایمیل ساختارمند بر اساس سناریوی کاری/روزمره با پوشش هر ۳ نکته خواسته‌شده در ۹ دقیقه (بازه رسمی ۵۰ تا ۱۲۰ کلمه — هدف ایده‌آل ۸۰ تا ۱۲۰ کلمه).",
        href: "/practice/pte-core/writing/write_email",
      },
    ],
  },
  {
    id: "reading",
    title: "Reading",
    faTitle: "مهارت درک مطلب",
    durationBadge: "27–37 min",
    totalTasks: "5 Task Types",
    icon: BookOpen,
    tasks: [
      {
        code: "fib_rw",
        name: "Reading & Writing FIB",
        faName: "جای خالی کشویی (خواندن و نگارش)",
        badge: "High Weight",
        faBadge: "ضریب نمره بالا",
        duration: "2–3 min • 5–6 items",
        description:
          "Select the most appropriate contextual word from in-line dropdown blanks in a reading passage (up to 200 words).",
        faDesc:
          "انتخاب دقیق‌ترین واژه متناسب با متن از منوهای کشویی درون متن بر اساس کالوکیشن و گرامر (مؤثر بر Reading و Writing).",
        href: "/practice/pte-core/reading/fib_rw",
      },
      {
        code: "mcm_r",
        name: "Multiple Choice (Multiple)",
        faName: "چندگزینه‌ای چندپاسخی (نمره منفی)",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1.5 min • 1–2 items",
        description:
          "Read a passage and select all correct response options. Incorrect selections deduct 1 point (minimum score 0).",
        faDesc:
          "انتخاب تمام گزینه‌های درست؛ هر انتخاب درست +۱ و هر انتخاب غلط -۱ نمره دارد (حداقل نمره ۰).",
        href: "/practice/pte-core/reading/mcm_r",
      },
      {
        code: "reorder",
        name: "Re-order Paragraphs",
        faName: "مرتب‌سازی پاراگراف‌ها",
        badge: "Reading",
        faBadge: "نمره‌دهی جفتی",
        duration: "2 min • 2–3 items",
        description:
          "Restore the original logical order of randomized text boxes. Scored +1 for each correct adjacent pair.",
        faDesc:
          "چیدن جملات به‌هم‌ریخته با تشخیص جمله آغازین و روابط منطقی ضمایر (یک نمره به ازای هر جفت مجاور صحیح).",
        href: "/practice/pte-core/reading/reorder",
      },
      {
        code: "fib_r",
        name: "Reading: Fill in the Blanks",
        faName: "پر کردن جای خالی از بانک کلمات",
        badge: "High Weight",
        faBadge: "ضریب نمره بالا",
        duration: "1.5 min • 4–5 items",
        description:
          "Drag or click words from the word bank below the passage into the appropriate missing gaps.",
        faDesc:
          "انتخاب و جای‌گذاری کلمات مناسب از بانک واژگان پایین صفحه در جاهای خالی متن کوتاه (تا ۸۰ کلمه).",
        href: "/practice/pte-core/reading/fib_r",
      },
      {
        code: "mcs_r",
        name: "Multiple Choice (Single)",
        faName: "چندگزینه‌ای با تک‌پاسخ صحیح",
        badge: "Reading",
        faBadge: "مهارت خواندن",
        duration: "1 min • 1–2 items",
        description:
          "Read a short text and choose the single best answer from four choices (no negative marking).",
        faDesc:
          "خواندن متن کوتاه و انتخاب فقط یک گزینه پاسخ درست (بدون نمره منفی).",
        href: "/practice/pte-core/reading/mcs_r",
      },
    ],
  },
  {
    id: "listening",
    title: "Listening",
    faTitle: "مهارت شنیداری",
    durationBadge: "22–37 min",
    totalTasks: "7 Task Types",
    icon: Headphones,
    tasks: [
      {
        code: "sst",
        name: "Summarize Spoken Text",
        faName: "خلاصه‌سازی متن گفتاری در ۸ دقیقه",
        badge: "8 min Dedicated",
        faBadge: "تایمر مستقل ۸ دقیقه",
        duration: "8 min • 20–30 words",
        description:
          "Listen to an audio recording (45–75s) and write a 20–30 word summary within an 8-minute dedicated timer.",
        faDesc:
          "شنیدن فایل صوتی و نوشتن خلاصه ۲۰ تا ۳۰ کلمه‌ای از نکات کلیدی در تایمر مجزای ۸ دقیقه‌ای (استاندارد رسمی PTE Core).",
        href: "/practice/pte-core/listening/sst",
      },
      {
        code: "mcm_l",
        name: "Multiple Choice (Multiple)",
        faName: "چندگزینه‌ای شنیداری چندپاسخی",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1 min • 1–2 items",
        description:
          "Listen to audio and select multiple answers. Incorrect choices deduct 1 mark (minimum 0).",
        faDesc:
          "گوش دادن به صوت و انتخاب تمام گزینه‌های صحیح؛ هر انتخاب غلط ۱ نمره کسر می‌کند (حداقل ۰).",
        href: "/practice/pte-core/listening/mcm_l",
      },
      {
        code: "fib_l",
        name: "Fill in the Blanks",
        faName: "پر کردن جای خالی متن از روی صوت",
        badge: "High Weight",
        faBadge: "ضریب نمره بالا",
        duration: "1 min • 2–3 items",
        description:
          "Listen to an audio clip and type the missing words directly into blanks in the transcript.",
        faDesc:
          "گوش دادن به فایل صوتی و تایپ هم‌زمان واژه‌های جاافتاده با املای دقیق در جاهای خالی متن (مؤثر بر Listening و Writing).",
        href: "/practice/pte-core/listening/fib_l",
      },
      {
        code: "mcs_l",
        name: "Multiple Choice (Single)",
        faName: "چندگزینه‌ای شنیداری تک‌پاسخی",
        badge: "Listening",
        faBadge: "مهارت شنیداری",
        duration: "1 min • 1–2 items",
        description:
          "Listen to a short recording and select the single best option that answers the question.",
        faDesc:
          "گوش دادن به فایل صوتی و انتخاب تنها یک گزینه صحیح از بین چهار گزینه (بدون نمره منفی).",
        href: "/practice/pte-core/listening/mcs_l",
      },
      {
        code: "smw",
        name: "Select Missing Word",
        faName: "انتخاب کلمه/عبارت پایانی جایگزین بوق",
        badge: "Listening",
        faBadge: "حدس ادامه صوت",
        duration: "45s • 1–2 items",
        description:
          "The last word or group of words in the recording is replaced by a beep. Select the most appropriate option to complete it.",
        faDesc:
          "واژه یا عبارت پایانی فایل صوتی با صدای بوق (Beep) جایگزین شده است؛ گزینه منطقی تکمیل‌کننده جمله را انتخاب کنید.",
        href: "/practice/pte-core/listening/smw",
      },
      {
        code: "hiw",
        name: "Highlight Incorrect Words",
        faName: "یافتن کلمات مغایر با متن صوتی",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1 min • 2–3 items",
        description:
          "Follow along with the audio and click words in the transcript that differ from the recording (+1 correct, -1 wrong).",
        faDesc:
          "هم‌گام شدن چشم با صوت گوینده و کلیک روی کلماتی که گوینده متفاوت از متن مکتوب ادا می‌کند (دارای نمره منفی).",
        href: "/practice/pte-core/listening/hiw",
      },
      {
        code: "wfd",
        name: "Write from Dictation",
        faName: "املا و نگارش جمله از فایل صوتی",
        badge: "Highest Weight",
        faBadge: "بالاترین وزن نمره در PTE",
        duration: "30s • 3–4 items",
        description:
          "Listen to a sentence spoken once and type every word accurately. Critical score yield for Listening & Writing.",
        faDesc:
          "شنیدن یک جمله کوتاه و تایپ املای دقیق هر واژه؛ حیاتی‌ترین تسک کل آزمون با تاثیر مستقیم بر Listening و Writing.",
        href: "/practice/pte-core/listening/wfd",
      },
    ],
  },
];

function PteCoreDashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { practiceMode, setPracticeMode, setExamMode, setActiveExam } = usePlatform();
  const [activeSkill, setActiveSkill] = useState<
    "speaking" | "writing" | "reading" | "listening"
  >("speaking");
  const [liveCounts, setLiveCounts] = useState<Record<string, number> | null>(null);

  const platformMode: "practice" | "simulator" =
    practiceMode === "simulator" ? "simulator" : "practice";

  useEffect(() => {
    let alive = true;
    fetchRemoteTaskCounts("pte").then((counts) => {
      if (alive && counts && Object.keys(counts).length > 0) {
        setLiveCounts(counts);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setActiveExam("PTE Core");
    const querySkill = searchParams?.get("skill");
    if (
      querySkill === "speaking" ||
      querySkill === "writing" ||
      querySkill === "reading" ||
      querySkill === "listening"
    ) {
      setActiveSkill(querySkill);
    }

    const queryMode = searchParams?.get("mode");
    if (queryMode === "simulator" || queryMode === "simulation") {
      setPracticeMode("simulator");
      setExamMode("simulation");
      try {
        localStorage.setItem("celpip_platform_mode", "simulator");
      } catch {
        // ignore
      }
      return;
    }
    if (queryMode === "practice") {
      setPracticeMode("practice");
      setExamMode("practice");
      try {
        localStorage.setItem("celpip_platform_mode", "practice");
      } catch {
        // ignore
      }
      return;
    }
  }, [searchParams, setActiveExam, setPracticeMode, setExamMode]);

  const handleModeSwitch = (nextMode: "practice" | "simulator") => {
    if (nextMode === "simulator") {
      setPracticeMode("simulator");
      setExamMode("simulation");
    } else {
      setPracticeMode("practice");
      setExamMode("practice");
    }
    try {
      localStorage.setItem("celpip_platform_mode", nextMode);
    } catch {
      // ignore
    }
    if (pathname) {
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("mode", nextMode);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };

  const currentSection =
    PTE_SKILLS.find((s) => s.id === activeSkill) || PTE_SKILLS[0];

  return (
    <div
      data-exam="pte-core"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5"
    >
      {/* 1. Compact 3-Column Personalized Study Planner Widget */}
      <StudyPaceWidget overrideExam="pte-core" />

      {/* 1.5 Official Simulator vs. Open Practice Mode Bar */}
      <div
        className={`ui-card p-3.5 border transition-all flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 ${
          platformMode === "simulator"
            ? "border-rose-500/40 bg-rose-500/5"
            : "border-emerald-500/35 bg-emerald-500/5"
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              platformMode === "simulator"
                ? "bg-rose-600 text-white"
                : "bg-emerald-600 text-white"
            }`}
          >
            {platformMode === "simulator" ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <Sliders className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-black text-text-main">
                {platformMode === "simulator" ? (
                  <>
                    محیط شبیه‌ساز رسمی آزمون{" "}
                    <span dir="ltr" className="font-en">(Pearson PTE Core Exam Simulator)</span>
                  </>
                ) : (
                  <>
                    حالت تمرین آزاد و آموزشی{" "}
                    <span dir="ltr" className="font-en">(Flexible Practice Mode)</span>
                  </>
                )}
              </span>
              <span
                dir="ltr"
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-en uppercase ${
                  platformMode === "simulator"
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {platformMode === "simulator" ? "Strict Exam Rules" : "Open Learning"}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
              {platformMode === "simulator" ? (
                "تایمرهای رسمی غیرقابل توقف، پخش تک‌بار فایل صوتی، حذف دکمه‌های رد کردن آمادگی و قفل بودن متن/نمونه پاسخ تا پایان تسک — عیناً مشابه جلسه آزمون پیرسون."
              ) : (
                <>
                  دست شما کاملاً باز است: امکان مکث یا رد کردن تایمر، پخش چندباره صوت، مشاهده متن مخفی، نمونه پاسخ استاندارد{" "}
                  <span dir="ltr" className="font-en font-bold">CLB 9+</span>، ترجمه فارسی و قالب‌های آماده نگارش در هر لحظه.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-surface p-1 rounded-xl border border-card-border shrink-0 self-end md:self-center">
          <button
            type="button"
            onClick={() => handleModeSwitch("practice")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              platformMode === "practice"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "text-text-muted hover:text-text-main"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>حالت تمرین آزاد</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch("simulator")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              platformMode === "simulator"
                ? "bg-rose-600 text-white shadow-2xs"
                : "text-text-muted hover:text-text-main"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>شبیه‌ساز رسمی آزمون</span>
          </button>
        </div>
      </div>

      {/* 2. Skills Filter Bar + Active Skill Summary */}
      <div className="ui-card p-2 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1">
          {PTE_SKILLS.map((skill) => {
            const Icon = skill.icon;
            const isActive = activeSkill === skill.id;

            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => setActiveSkill(skill.id)}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-primary text-white shadow-xs"
                    : "bg-surface hover:bg-surface-hover text-text-muted hover:text-text-main"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-white" : "text-text-muted"
                  }`}
                />
                <span dir="ltr" className="font-en truncate">{skill.title}</span>
                <span className="text-[11px] font-normal opacity-85 hidden xl:inline">
                  ({skill.faTitle})
                </span>
              </button>
            );
          })}
        </div>

        {/* Section Summary Pill */}
        <div className="flex items-center justify-between lg:justify-end gap-2 px-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-card-border shrink-0">
          <span className="text-xs font-bold text-text-main">
            {currentSection.faTitle}
          </span>
          <span
            dir="ltr"
            className="text-[11px] font-en font-semibold px-2.5 py-1 rounded-lg bg-surface text-primary border border-primary/20"
          >
            {currentSection.totalTasks} • {currentSection.durationBadge}
          </span>
        </div>
      </div>

      {/* 3. Task Types Grid */}
      <AutoGrid minItemWidth="280px" gap="3.5">
        {currentSection.tasks.map((task) => {
          const canonical = canonicalTaskCode(task.code, "pte", currentSection.id);
          const liveCount = liveCounts
            ? (liveCounts[normTaskCode(canonical)] ?? liveCounts[normTaskCode(task.code)] ?? 0)
            : 0;
          const questionCount =
            liveCount > 0
              ? liveCount
              : getQuestionCountForTask("pte", currentSection.id, task.code);
          const acronym = PTE_ACRONYMS[task.code] || task.code.toUpperCase();
          const targetHref = `${task.href}?mode=${platformMode}`;

          return (
            <div
              key={task.code}
              className="ui-card p-4 hover:border-primary/50 hover:shadow-sm transition-all flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-2.5">
                {/* Top Meta Badges */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-surface text-primary font-bold text-xs border border-primary/20">
                      <span dir="ltr" className="font-en">{questionCount}</span> تمرین
                    </span>
                    <div dir="ltr" className="flex items-center gap-1 text-[11px] font-en text-text-muted">
                      <Clock className="w-3 h-3" />
                      <span>{task.duration}</span>
                    </div>
                  </div>

                  {task.badge && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        task.badge === "Negative Marking"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                          : task.badge === "Highest Weight" ||
                            task.badge === "High Weight"
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                          : "bg-surface text-primary border-primary/20"
                      }`}
                    >
                      {task.faBadge || task.badge}
                    </span>
                  )}
                </div>

                {/* Acronym + Title */}
                <div>
                  <h3
                    className="text-sm font-bold text-text-main truncate font-en"
                    dir="ltr"
                    title={`${acronym} · ${task.name}`}
                  >
                    <span className="font-extrabold text-primary">
                      {acronym}
                    </span>
                    <span className="text-text-muted mx-1.5">·</span>
                    <span>{task.name}</span>
                  </h3>
                  <span className="text-xs font-semibold text-text-main/90 block truncate mt-0.5">
                    {task.faName}
                  </span>
                </div>

                {/* Concise Persian Description */}
                <p
                  className="text-xs text-text-muted line-clamp-2 leading-relaxed"
                  title={task.faDesc || task.description}
                >
                  {task.faDesc || task.description}
                </p>
              </div>

              {/* Action CTA */}
              <div className="pt-2.5 border-t border-card-border">
                <Link
                  href={targetHref}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-2xs transition cursor-pointer ${
                    platformMode === "simulator"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-primary hover:opacity-95"
                  }`}
                >
                  <span>
                    {platformMode === "simulator"
                      ? "ورود به شبیه‌ساز رسمی این تسک"
                      : "مشاهده و شروع تمرین آزاد"}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                </Link>
              </div>
            </div>
          );
        })}
      </AutoGrid>
    </div>
  );
}

export default function PteCoreDashboard() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-text-muted">در حال بارگذاری...</div>}>
      <PteCoreDashboardContent />
    </Suspense>
  );
}
