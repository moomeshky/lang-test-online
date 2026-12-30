"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  Mic,
  PenTool,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  PTE_CORE_CLB_ALIGNMENT,
  PTE_CORE_LISTENING_SECTION_TIMER,
  PTE_CORE_LISTENING_SPECS,
  PTE_CORE_READING_SECTION_TIMER,
  PTE_CORE_READING_SPECS,
  PTE_CORE_SPEAKING_SPECS,
  PTE_CORE_WRITING_SUMMARY_SPECS,
  PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS,
} from "@/data/pteCoreOfficialSpec";

type PartFilter = "all" | "part1" | "part2" | "part3";

interface TaskGuideEntry {
  code: string;
  acronym: string;
  name: string;
  part: "part1" | "part2" | "part3";
  skillLabel: string;
  href: string;
  timing: string;
  badges: Array<{ label: string; tone: "indigo" | "rose" | "amber" | "slate" }>;
  tips: string[];
}

const SCORING_TRAPS = [
  {
    title: "قانون سکوت ۳ ثانیه در Speaking",
    badge: "3s Auto-Stop",
    body: `در هر ۵ تسک گفتاری، اگر پس از شروع ضبط بیش از ${PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS} ثانیه سکوت کنید، میکروفون به‌صورت خودکار بسته شده و وضعیت به Completed تغییر می‌کند.`,
  },
  {
    title: "نمره منفی (+1 / -1، حداقل ۰)",
    badge: "فقط ۳ تسک",
    body: "نمره منفی فقط در MCM-R، MCM-L و HIW اعمال می‌شود. در سایر تسک‌ها (مثل MCS-R، MCS-L و SMW) هیچ نمره منفی وجود ندارد.",
  },
  {
    title: "قانون صفرشدن کل نمره (Zero-Score Gating)",
    badge: "WE & SST",
    body: "در Write Email و Summarize Spoken Text اگر نمره Content یا Form صفر شود (مثلاً خروج شدید از بازه کلمات یا بی‌ربط بودن)، کل نمره تسک صفر می‌شود.",
  },
  {
    title: "بدون Write Essay در PTE Core",
    badge: "Write Email",
    body: "برخلاف PTE Academic، در PTE Core هیچ تسک Essay وجود ندارد و به‌جای آن باید یک ایمیل کاری/روزمره (Write Email) در ۹ دقیقه و ۸۰ تا ۱۲۰ کلمه بنویسید.",
  },
];

const ALL_19_TASK_GUIDES: TaskGuideEntry[] = [
  // Part 1: Speaking (5)
  {
    code: "ra",
    acronym: "RA",
    name: PTE_CORE_SPEAKING_SPECS.ra.title,
    part: "part1",
    skillLabel: "Speaking + Reading",
    href: "/practice/pte-core/speaking/read_aloud",
    timing: "30–40s prep • 30–40s rec",
    badges: [
      { label: "بوق شروع: دارد", tone: "indigo" },
      { label: "توقف خودکار ۳s سکوت", tone: "amber" },
    ],
    tips: [
      "در زمان آماده‌سازی، کلمات سخت را زیر لب بخوانید و مکث‌های کوتاه روی ویرگول و نقطه را مشخص کنید.",
      "روانی کلام (Oral Fluency) از سرعت بالا مهم‌تر است؛ هرگز برای اصلاح یک کلمه به عقب برنگردید.",
    ],
  },
  {
    code: "rs",
    acronym: "RS",
    name: PTE_CORE_SPEAKING_SPECS.rs.title,
    part: "part1",
    skillLabel: "Speaking + Listening",
    href: "/practice/pte-core/speaking/repeat_sentence",
    timing: "Single play • 40s max rec",
    badges: [
      { label: "بدون بوق شروع", tone: "slate" },
      { label: "توقف خودکار ۳s سکوت", tone: "amber" },
    ],
    tips: [
      "بلافاصله پس از پایان جمله صوتی صحبت کنید؛ این تسک بوق شروع ندارد و سکوت ۳ ثانیه‌ای میکروفون را می‌بندد.",
      "جمله را به جای حفظ تک‌تک کلمات، به ۲ تا ۳ خوشه معنایی تقسیم کنید و با همان ریتم تکرار کنید.",
    ],
  },
  {
    code: "di",
    acronym: "DI",
    name: PTE_CORE_SPEAKING_SPECS.di.title,
    part: "part1",
    skillLabel: "Speaking",
    href: "/practice/pte-core/speaking/describe_image",
    timing: "25s prep • 40s rec",
    badges: [
      { label: "بوق شروع: دارد", tone: "indigo" },
      { label: "توقف خودکار ۳s سکوت", tone: "amber" },
    ],
    tips: [
      "عنوان تصویر، بیشترین و کمترین مقدار، روند کلی و یک نتیجه‌گیری کوتاه را در ۲۵ تا ۳۵ ثانیه روان بیان کنید.",
      "از مکث‌های طولانی برای محاسبه اعداد بپرهیزید؛ تسلط و پیوستگی گفتار بیشترین سهم نمره را دارد.",
    ],
  },
  {
    code: "rts",
    acronym: "RTS",
    name: PTE_CORE_SPEAKING_SPECS.rts.title,
    part: "part1",
    skillLabel: "Speaking + Listening",
    href: "/practice/pte-core/speaking/respond_situation",
    timing: "20s prep • 40s rec",
    badges: [
      { label: "بوق شروع: دارد", tone: "indigo" },
      { label: "توقف خودکار ۳s سکوت", tone: "amber" },
    ],
    tips: [
      "در ۲۰ ثانیه آماده‌سازی، لحن مناسب (رسمی یا صمیمی) و هدف پاسخ (عذرخواهی، درخواست، پیشنهاد) را مشخص کنید.",
      "پاسخ را مستقیم و خطاب به مخاطب سناریو بگویید (گویی واقعاً روبه‌روی او ایستاده‌اید).",
    ],
  },
  {
    code: "asq",
    acronym: "ASQ",
    name: PTE_CORE_SPEAKING_SPECS.asq.title,
    part: "part1",
    skillLabel: "Speaking + Listening",
    href: "/practice/pte-core/speaking/answer_short_question",
    timing: "3–9s audio • 10s rec",
    badges: [
      { label: "بدون بوق شروع", tone: "slate" },
      { label: "توقف خودکار ۳s سکوت", tone: "amber" },
    ],
    tips: [
      "پاسخ معمولاً ۱ تا ۳ کلمه کوتاه است؛ بلافاصله پس از پایان سوال پاسخ دهید.",
      "اگر جواب دقیق را نمی‌دانید، مرتبط‌ترین کلمه را بگویید و روی این تسک کم‌وزن استرس نگیرید.",
    ],
  },
  // Part 1: Writing (2)
  {
    code: "swt",
    acronym: "SWT",
    name: PTE_CORE_WRITING_SUMMARY_SPECS.swt.title,
    part: "part1",
    skillLabel: "Writing + Reading",
    href: "/practice/pte-core/writing/summarize_written_text",
    timing: "10 min • 25–50 words",
    badges: [
      { label: "Form 2: 25–50w (1+ جمله)", tone: "indigo" },
      { label: "Form 1: 5–24 / 51–60w", tone: "slate" },
    ],
    tips: [
      "برخلاف PTE Academic، در PTE Core می‌توانید خلاصه را در یک یا چند جمله کامل (با حرف بزرگ و نقطه) بین ۲۵ تا ۵۰ کلمه بنویسید.",
      "ایده اصلی هر پاراگراف را استخراج کنید و با حروف ربط دقیق به هم پیوند دهید؛ از ALL CAPS یا بولت‌پوینت پرهیز کنید.",
    ],
  },
  {
    code: "we",
    acronym: "WE",
    name: PTE_CORE_WRITING_SUMMARY_SPECS.we.title,
    part: "part1",
    skillLabel: "Writing (بدون Essay)",
    href: "/practice/pte-core/writing/write_email",
    timing: "9 min • 80–120 words",
    badges: [
      { label: "Form 2: 50–120w", tone: "indigo" },
      { label: "Gating: Content/Form=0 ⇒ 0", tone: "rose" },
    ],
    tips: [
      "بازه طلایی ۸۰ تا ۱۲۰ کلمه را هدف بگیرید (Form 2: ۵۰–۱۲۰ کلمه؛ کمتر از ۳۰ یا بیشتر از ۱۴۰ کلمه نمره کل را صفر می‌کند).",
      "سلام مناسب، پوشش کامل هر ۳ بولت‌پوینت سناریو، پاراگراف‌بندی روشن و امضای پایانی الزامی است؛ تا ۲ خطای املایی همچنان نمره کامل Spelling می‌گیرد.",
    ],
  },
  // Part 2: Reading (5)
  {
    code: "fib_rw",
    acronym: "FIB-RW",
    name: PTE_CORE_READING_SPECS.fib_rw.title,
    part: "part2",
    skillLabel: "Reading + Writing",
    href: "/practice/pte-core/reading/fib_rw",
    timing: "Shared 27–37 min • +1/blank",
    badges: [{ label: "بدون نمره منفی", tone: "indigo" }],
    tips: [
      "پروزن‌ترین تسک بخش ریدینگ است؛ حدود ۲ دقیقه برای هر سوال وقت بگذارید.",
      "به کلوکیشن‌ها، حروف اضافه بعد از جای خالی و نقش دستوری (اسم/فعل/صفت) دقت کنید.",
    ],
  },
  {
    code: "mcm_r",
    acronym: "MCM-R",
    name: PTE_CORE_READING_SPECS.mcm_r.title,
    part: "part2",
    skillLabel: "Reading",
    href: "/practice/pte-core/reading/mcm_r",
    timing: "Shared 27–37 min • +1 / -1",
    badges: [{ label: "نمره منفی (+1 / -1، حداقل ۰)", tone: "rose" }],
    tips: [
      "فقط گزینه‌هایی را انتخاب کنید که ۱۰۰٪ در متن تأیید شده‌اند؛ انتخاب غلط امتیاز گزینه درست را می‌سوزاند.",
      "اگر فقط از ۱ گزینه کاملاً مطمئن هستید، همان ۱ گزینه را بزنید و ریسک نکنید.",
    ],
  },
  {
    code: "ro",
    acronym: "RO",
    name: PTE_CORE_READING_SPECS.ro.title,
    part: "part2",
    skillLabel: "Reading",
    href: "/practice/pte-core/reading/ro",
    timing: "Shared 27–37 min • +1/pair",
    badges: [{ label: "امتیاز جفت متوالی (+1 Pair)", tone: "indigo" }],
    tips: [
      "ابتدا جمله مستقل (Topic Sentence بدون ضمیر ارجاعی) را پیدا کنید.",
      "روی ساختن جفت‌های متوالی مطمئن (ضمیر، سال‌های متوالی، حروف ربط مثل However/Therefore) تمرکز کنید.",
    ],
  },
  {
    code: "fib_r",
    acronym: "FIB-R",
    name: PTE_CORE_READING_SPECS.fib_r.title,
    part: "part2",
    skillLabel: "Reading",
    href: "/practice/pte-core/reading/fib_r",
    timing: "Shared 27–37 min • +1/blank",
    badges: [{ label: "بدون نمره منفی", tone: "indigo" }],
    tips: [
      "در بانک کلمات، گزینه‌های اضافی وجود دارد؛ ابتدا جای خالی‌های ساده را پر کنید تا انتخاب‌های باقی‌مانده محدودتر شوند.",
      "برای لغو انتخاب، می‌توانید کلمه را به بانک کلمات برگردانید یا روی آن کلیک کنید.",
    ],
  },
  {
    code: "mcs_r",
    acronym: "MCS-R",
    name: PTE_CORE_READING_SPECS.mcs_r.title,
    part: "part2",
    skillLabel: "Reading",
    href: "/practice/pte-core/reading/mcs_r",
    timing: "Shared 27–37 min • +1 / 0",
    badges: [{ label: "بدون نمره منفی", tone: "slate" }],
    tips: [
      "وزن پایینی دارد؛ بیش از ۱ تا ۱.۵ دقیقه روی آن صرف نکنید تا زمان FIBها کم نیاید.",
      "با حذف گزینه‌های افراطی یا خارج از متن، سریع‌ترین پاسخ دقیق را انتخاب کنید.",
    ],
  },
  // Part 3: Listening (7)
  {
    code: "sst",
    acronym: "SST",
    name: PTE_CORE_LISTENING_SPECS.sst.title,
    part: "part3",
    skillLabel: "Listening + Writing",
    href: "/practice/pte-core/listening/sst",
    timing: "8 min dedicated • 20–30 words",
    badges: [
      { label: "تایمر مستقل ۸ دقیقه", tone: "indigo" },
      { label: "Gating: Content/Form=0 ⇒ 0", tone: "rose" },
    ],
    tips: [
      "در PTE Core زمان SST دقیقاً ۸ دقیقه و بازه طلایی ۲۰ تا ۳۰ کلمه است (Form 1: ۵–۱۹ یا ۳۱–۴۰ کلمه).",
      "حین پخش صوت، کلیدواژه‌ها و عبارات اسمی را یادداشت کنید؛ املا را در ۲ دقیقه آخر چک کنید (حداکثر ۱ غلط برای نمره کامل Spelling).",
    ],
  },
  {
    code: "mcm_l",
    acronym: "MCM-L",
    name: PTE_CORE_LISTENING_SPECS.mcm_l.title,
    part: "part3",
    skillLabel: "Listening",
    href: "/practice/pte-core/listening/mcm_l",
    timing: "Shared 22–37 min • +1 / -1",
    badges: [{ label: "نمره منفی (+1 / -1، حداقل ۰)", tone: "rose" }],
    tips: [
      "در ۷ ثانیه پیش از پخش، صورت سوال و کلمات کلیدی گزینه‌ها را سریع اسکن کنید.",
      "به‌خاطر نمره منفی، هرگز گزینه‌ای را صرفاً به‌دلیل شنیدن یک کلمه مشترک انتخاب نکنید.",
    ],
  },
  {
    code: "fib_l",
    acronym: "FIB-L",
    name: PTE_CORE_LISTENING_SPECS.fib_l.title,
    part: "part3",
    skillLabel: "Listening + Writing",
    href: "/practice/pte-core/listening/fib_l",
    timing: "Shared 22–37 min • +1/word",
    badges: [{ label: "بدون نمره منفی", tone: "indigo" }],
    tips: [
      "با کلید Tab سریع بین جاهای خالی حرکت کنید و حین پخش، املای اولیه را تایپ کنید.",
      "پس از پایان صوت، جمع/مفرد (s) و زمان افعال (ed) و املا را حتماً بازبینی کنید.",
    ],
  },
  {
    code: "mcs_l",
    acronym: "MCS-L",
    name: PTE_CORE_LISTENING_SPECS.mcs_l.title,
    part: "part3",
    skillLabel: "Listening",
    href: "/practice/pte-core/listening/mcs_l",
    timing: "Shared 22–37 min • +1 / 0",
    badges: [{ label: "بدون نمره منفی", tone: "slate" }],
    tips: [
      "در ۵ ثانیه پیش از پخش، سوال را بخوانید و حین گوش دادن دنبال ایده اصلی گوینده بگردید.",
      "زمان را مدیریت کنید تا حداقل ۵ تا ۷ دقیقه برای Write from Dictation در پایان باقی بماند.",
    ],
  },
  {
    code: "smw",
    acronym: "SMW",
    name: PTE_CORE_LISTENING_SPECS.smw.title,
    part: "part3",
    skillLabel: "Listening",
    href: "/practice/pte-core/listening/smw",
    timing: "Shared 22–37 min • +1 / 0",
    badges: [{ label: "پایان صوت با بوق", tone: "slate" }],
    tips: [
      "در ۱۰ ثانیه پایانی فایل صوتی تمرکز کامل روی لحن و معنای آخرین جمله داشته باشید.",
      "نوار پیشرفت سبز را دنبال کنید تا لحظه نزدیک‌شدن به صدای بوق را دقیق تشخیص دهید.",
    ],
  },
  {
    code: "hiw",
    acronym: "HIW",
    name: PTE_CORE_LISTENING_SPECS.hiw.title,
    part: "part3",
    skillLabel: "Listening + Reading",
    href: "/practice/pte-core/listening/hiw",
    timing: "Shared 22–37 min • +1 / -1",
    badges: [{ label: "نمره منفی (+1 / -1، حداقل ۰)", tone: "rose" }],
    tips: [
      "مکان‌نما را همگام با صدای گوینده روی کلمات متن حرکت دهید و روی کلمات مغایر کلیک کنید.",
      "فقط روی کلماتی کلیک کنید که مطمئنید با صدای گوینده فرق داشتند؛ کلیک اضافی ۱- امتیاز کم می‌کند.",
    ],
  },
  {
    code: "wfd",
    acronym: "WFD",
    name: PTE_CORE_LISTENING_SPECS.wfd.title,
    part: "part3",
    skillLabel: "Listening + Writing",
    href: "/practice/pte-core/listening/wfd",
    timing: "Shared 22–37 min • +1/word",
    badges: [{ label: "پروزن‌ترین تسک آزمون", tone: "indigo" }],
    tips: [
      "حتماً ۵ تا ۷ دقیقه از تایمر اشتراکی بخش ۳ را برای این تسک نگه دارید.",
      "به حروف اضافه، جمع/مفرد و املای دقیق کلمات توجه کنید؛ هر کلمه صحیح ۱ امتیاز کامل دارد.",
    ],
  },
];

export default function PteCoreLearningGuide() {
  const [partFilter, setPartFilter] = useState<PartFilter>("all");

  const filteredTasks =
    partFilter === "all"
      ? ALL_19_TASK_GUIDES
      : ALL_19_TASK_GUIDES.filter((t) => t.part === partFilter);

  const badgeToneClass = (tone: "indigo" | "rose" | "amber" | "slate") => {
    if (tone === "rose") {
      return "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70";
    }
    if (tone === "amber") {
      return "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70";
    }
    if (tone === "indigo") {
      return "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70";
    }
    return "bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  };

  return (
    <div dir="rtl" className="space-y-6">
      {/* 1. Test Structure Overview (3 Parts) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
            <span>ساختار رسمی آزمون <bdi dir="ltr">PTE Core</bdi> (۱۹ تسک در ۳ بخش)</span>
          </h2>
          <span
            dir="ltr"
            className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[11px] font-bold font-en"
          >
            Official Jan 2026 Spec • No Essay
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="glass-card rounded-2xl p-4 space-y-2 border-indigo-200/70 dark:border-indigo-500/25">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                <Mic className="w-4 h-4" />
                <bdi dir="ltr">Part 1: Speaking &amp; Writing</bdi>
              </span>
              <span dir="ltr" className="text-[11px] font-mono font-bold text-slate-500">
                ~50 min
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ۷ تسک با تایمر مستقل: <bdi dir="ltr">RA, RS, DI, RTS, ASQ, SWT, WE</bdi>. در <bdi dir="ltr">PTE Core</bdi> تسک <bdi dir="ltr">Write Essay</bdi> وجود ندارد.
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 space-y-2 border-indigo-200/70 dark:border-indigo-500/25">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                <BookOpen className="w-4 h-4" />
                <bdi dir="ltr">Part 2: Reading</bdi>
              </span>
              <span dir="ltr" className="text-[11px] font-mono font-bold text-slate-500">
                {PTE_CORE_READING_SECTION_TIMER.sharedSectionTimerMinutes.min}–{PTE_CORE_READING_SECTION_TIMER.sharedSectionTimerMinutes.max} min
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ۵ تسک با تایمر اشتراکی کل بخش: <bdi dir="ltr">FIB-RW, MCM-R, RO, FIB-R, MCS-R</bdi> (بدون تایمر تکی برای هر سوال).
            </p>
          </div>

          <div className="glass-card rounded-2xl p-4 space-y-2 border-indigo-200/70 dark:border-indigo-500/25">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                <Headphones className="w-4 h-4" />
                <bdi dir="ltr">Part 3: Listening</bdi>
              </span>
              <span dir="ltr" className="text-[11px] font-mono font-bold text-slate-500">
                {PTE_CORE_LISTENING_SECTION_TIMER.sharedSectionTimerMinutes.min}–{PTE_CORE_LISTENING_SECTION_TIMER.sharedSectionTimerMinutes.max} min
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ۷ تسک: <bdi dir="ltr">SST</bdi> با تایمر مستقل <strong>۸ دقیقه‌ای</strong> + ۶ تسک بعدی (<bdi dir="ltr">MCM-L, FIB-L, MCS-L, SMW, HIW, WFD</bdi>) با تایمر اشتراکی.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Quick-Reference "تله‌های نمره‌دهی" (Scoring Traps) */}
      <section id="scoring-traps" className="scroll-mt-24 space-y-3">
        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldAlert className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
          <span>تله‌های نمره‌دهی <bdi dir="ltr">PTE Core</bdi> (حتماً قبل از آزمون بخوانید)</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SCORING_TRAPS.map((trap) => (
            <div
              key={trap.title}
              className="rounded-2xl border border-indigo-200/75 dark:border-indigo-500/25 bg-white/85 dark:bg-slate-900/80 p-4 space-y-2 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                  {trap.title}
                </span>
                <span
                  dir="ltr"
                  className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800 text-[10px] font-bold shrink-0 font-en"
                >
                  {trap.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {trap.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Official Jan 2026 PTE Core <-> CLB Alignment Table */}
      <section id="clb-table" className="scroll-mt-24 rounded-2xl border border-indigo-200/75 dark:border-indigo-500/25 bg-white/90 dark:bg-slate-900/85 p-4 sm:p-5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              جدول رسمی معادل‌سازی <bdi dir="ltr">PTE Core ↔ CLB</bdi> (نسخه ژانویه ۲۰۲۶)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              نکته مهم: نمره کل (<bdi dir="ltr">Overall 10–90</bdi>) در <bdi dir="ltr">PTE Core</bdi> میانگین ساده چهار مهارت نیست و به‌صورت جداگانه محاسبه می‌شود.
            </p>
          </div>
          <span
            dir="ltr"
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-mono font-bold"
          >
            Pearson Score Guide (p. 9)
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-center divide-y divide-slate-200 dark:divide-slate-800" dir="ltr">
            <thead className="bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-950 dark:text-indigo-200 font-bold">
              <tr>
                <th className="py-2.5 px-3">CLB Level</th>
                <th className="py-2.5 px-3">Listening</th>
                <th className="py-2.5 px-3">Reading</th>
                <th className="py-2.5 px-3">Speaking</th>
                <th className="py-2.5 px-3">Writing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 bg-white dark:bg-slate-900">
              {PTE_CORE_CLB_ALIGNMENT.map((row) => (
                <tr
                  key={row.clb}
                  className={
                    row.clb >= 9
                      ? "bg-indigo-50/35 dark:bg-indigo-950/20 font-semibold"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }
                >
                  <td className="py-2 px-3 font-extrabold text-indigo-700 dark:text-indigo-300">
                    CLB {row.clb}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-200">
                    {row.listening.min}–{row.listening.max}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-200">
                    {row.reading.min}–{row.reading.max}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-200">
                    {row.speaking.min}–{row.speaking.max}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-200">
                    {row.writing.min === row.writing.max
                      ? String(row.writing.min)
                      : `${row.writing.min}–${row.writing.max}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. All 19 Task Guide Cards */}
      <section id="tasks-guide" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <PenTool className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
            <span>راهنمای کامل هر ۱۹ تسک <bdi dir="ltr">PTE Core</bdi></span>
          </h2>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/70 overflow-x-auto max-w-full">
            {(
              [
                { id: "all", label: "همه (۱۹)" },
                { id: "part1", label: "Part 1: S & W (۷)" },
                { id: "part2", label: "Part 2: Reading (۵)" },
                { id: "part3", label: "Part 3: Listening (۷)" },
              ] as const
            ).map((tab) => {
              const active = partFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPartFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTasks.map((task) => (
            <div
              key={task.code}
              className="rounded-2xl border border-indigo-200/75 dark:border-indigo-500/25 bg-white/90 dark:bg-slate-900/85 p-4 flex flex-col justify-between gap-3 shadow-2xs hover:border-indigo-400/70 transition"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        dir="ltr"
                        className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-mono font-extrabold"
                      >
                        {task.acronym}
                      </span>
                      <span
                        dir="ltr"
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 font-en"
                      >
                        {task.skillLabel}
                      </span>
                    </div>
                    <h3
                      dir="ltr"
                      className="text-sm font-black text-slate-900 dark:text-white font-en mt-1 leading-snug"
                    >
                      {task.name}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    dir="ltr"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono font-semibold"
                  >
                    <Clock className="w-3 h-3 text-indigo-500" />
                    {task.timing}
                  </span>
                  {task.badges.map((b) => (
                    <span
                      key={b.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeToneClass(b.tone)}`}
                    >
                      {b.label.includes("بدون بوق") ? (
                        <VolumeX className="w-3 h-3" />
                      ) : b.label.includes("بوق شروع") ? (
                        <Volume2 className="w-3 h-3" />
                      ) : b.tone === "rose" ? (
                        <AlertOctagon className="w-3 h-3" />
                      ) : null}
                      <span>{b.label}</span>
                    </span>
                  ))}
                </div>

                <ul className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {task.tips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <Link
                  href={`${task.href}?mode=practice`}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition"
                >
                  <span>شروع تمرین</span>
                  <span>←</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
