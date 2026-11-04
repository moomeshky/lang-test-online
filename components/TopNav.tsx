"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { usePlatform } from "./PlatformContext";
import {
  EXAM_CATALOG,
  EXAM_LABEL,
  SKILL_KEYS,
  examKeyFromType,
  examTypeFromKey,
  getSkillMeta,
  isExamKey,
  isSkillKey,
  type ExamKey,
} from "@/lib/questionsRepo";
import { FlagIcon } from "@/components/FlagIcon";
import { checkIsAdmin, isWhitelistedAdminEmail } from "@/lib/adminAuth";
import { getSupabaseClient } from "@/lib/supabase";
import { ChevronDown, Cloud } from "lucide-react";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import { getGuestPendingCount } from "@/lib/guestStore";

// Official root practice hubs for each supported exam
export const EXAM_ROOT_HUBS: Record<ExamKey, string> = {
  celpip: "/practice/celpip",
  pte: "/practice/pte-core",
  tcf: "/practice/tcf-canada",
  tef: "/practice/tef-canada",
};

export function parseExamKeyFromPath(path: string): ExamKey | null {
  const match = path.match(/^\/practice\/([^/]+)/);
  if (!match) return null;
  const seg = match[1].toLowerCase();
  if (seg === "celpip") return "celpip";
  if (seg === "pte" || seg === "pte-core") return "pte";
  if (seg === "tcf" || seg === "tcf-canada") return "tcf";
  if (seg === "tef" || seg === "tef-canada") return "tef";
  return null;
}

// Visual brand themes for each exam
const BRAND_BY_EXAM: Record<ExamKey, {
  name: string;
  icon: string;
  pillClasses: string;
}> = {
  celpip: {
    name: "CELPIP General",
    icon: "🍁",
    pillClasses: "bg-[#1A365D] border border-red-500/50 text-white shadow-xs hover:border-red-400",
  },
  pte: {
    name: "PTE Core™",
    icon: "🎯",
    pillClasses: "bg-[#005A70] border border-teal-400/50 text-white shadow-xs hover:border-teal-300",
  },
  tcf: {
    name: "TCF Canada",
    icon: "🇫🇷",
    pillClasses: "bg-[#1D4ED8] border border-[#C5A059]/60 text-white shadow-xs hover:border-amber-300",
  },
  tef: {
    name: "TEF Canada",
    icon: "🔴",
    pillClasses: "bg-[#0F2042] border border-red-500/60 text-white shadow-xs hover:border-red-400",
  },
};

export default function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeExam,
    setActiveExam,
    setActiveLanguage,
    practiceMode,
    setPracticeMode,
    isDarkMode,
    toggleDarkMode,
    openAuthModal,
  } = usePlatform();

  // Hydration safety: render skeleton on server and initial client pass
  const [mounted, setMounted] = useState(false);
  const [guestPendingCount, setGuestPendingCount] = useState(0);
  const [examDropdownOpen, setExamDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id?: string;
    email: string;
    name?: string;
    role?: string;
  } | null>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isQuotaModalOpen, setIsQuotaModalOpen] = useState(false);
  const { quota, isLoading: quotaLoading } = useAIQuota();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;

    async function syncAuth() {
      const res = await checkIsAdmin();
      if (!isMounted) return;
      setIsAdminUser(res.isAdmin);
      if (res.user) {
        setCurrentUser(res.user);
      } else {
        // Fallback: check session or localStorage for general logged-in candidate
        const supabase = getSupabaseClient();
        if (supabase) {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user && isMounted) {
              const email = session.user.email || "";
              const admin = isWhitelistedAdminEmail(email);
              setIsAdminUser(admin);
              setCurrentUser({
                id: session.user.id,
                email,
                name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || email.split("@")[0],
                role: admin ? "admin" : "candidate",
              });
              return;
            }
          } catch {}
        }
        try {
          const raw = localStorage.getItem("lang_auth_user");
          if (raw && isMounted) {
            const parsed = JSON.parse(raw);
            if (parsed.email) {
              const admin = isWhitelistedAdminEmail(parsed.email) || parsed.role === "admin";
              setIsAdminUser(admin);
              setCurrentUser({
                id: parsed.id,
                email: parsed.email,
                name: parsed.name || parsed.email.split("@")[0],
                role: admin ? "admin" : (parsed.role || "candidate"),
              });
              return;
            }
          }
        } catch {}
        setCurrentUser(null);
      }
    }

    syncAuth();
    setGuestPendingCount(getGuestPendingCount());

    const updateGuestCount = () => {
      setGuestPendingCount(getGuestPendingCount());
    };

    if (typeof window !== "undefined") {
      window.addEventListener("guest_state_updated", updateGuestCount);
      window.addEventListener("guest_data_synced", updateGuestCount);
    }

    // Listen to real-time auth state changes (Google sign-in, token refresh, logout)
    const supabase = getSupabaseClient();
    let authSub: { unsubscribe: () => void } | null = null;
    if (supabase) {
      try {
        const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
          if (!isMounted) return;
          if (session?.user) {
            const email = session.user.email || "";
            const admin = isWhitelistedAdminEmail(email);
            setIsAdminUser(admin);
            setCurrentUser({
              id: session.user.id,
              email,
              name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || email.split("@")[0],
              role: admin ? "admin" : "candidate",
            });
            if (admin) {
              try {
                localStorage.setItem(
                  "lang_auth_user",
                  JSON.stringify({
                    id: session.user.id,
                    email,
                    role: "admin",
                    name: session.user.user_metadata?.full_name || email.split("@")[0],
                  })
                );
              } catch {}
            }
          } else {
            syncAuth();
    setGuestPendingCount(getGuestPendingCount());

    const updateGuestCount = () => {
      setGuestPendingCount(getGuestPendingCount());
    };

    if (typeof window !== "undefined") {
      window.addEventListener("guest_state_updated", updateGuestCount);
      window.addEventListener("guest_data_synced", updateGuestCount);
    }
          }
        });
        authSub = data.subscription;
      } catch {}
    }

    return () => {
      isMounted = false;
      if (authSub) authSub.unsubscribe();
    };
  }, [pathname]);

  // Click outside listener for dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userDropdownRef.current &&
        !userDropdownRef.current.contains(event.target as Node)
      ) {
        setUserDropdownOpen(false);
      }
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setExamDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setUserDropdownOpen(false);
    try {
      localStorage.removeItem("lang_auth_user");
      localStorage.removeItem("lang_admin_mode");
      const supabase = getSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch {}
    setCurrentUser(null);
    setIsAdminUser(false);
    if (!mounted) return;
    router.push("/auth/login");
  };

  useEffect(() => {
    setMounted(true);
    try {
      const savedExam = localStorage.getItem("activeExam");
      if (savedExam && isExamKey(savedExam.toLowerCase())) {
        const k = savedExam.toLowerCase() as ExamKey;
        setActiveExam(examTypeFromKey(k));
        setActiveLanguage(k === "tcf" || k === "tef" ? "fr" : "en");
      }
    } catch {}
  }, [setActiveExam, setActiveLanguage]);

  // Sync activeExam from route /practice/[exam]/...
  useEffect(() => {
    const pathExamKey = parseExamKeyFromPath(pathname);
    if (pathExamKey) {
      const urlExamType = examTypeFromKey(pathExamKey);
      if (urlExamType !== activeExam) {
        setActiveExam(urlExamType);
        setActiveLanguage(pathExamKey === "tcf" || pathExamKey === "tef" ? "fr" : "en");
      }
    }
  }, [pathname, activeExam, setActiveExam, setActiveLanguage]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setExamDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExamDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    }
    if (examDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [examDropdownOpen]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setExamDropdownOpen(false);
  }, [pathname]);

  if (!mounted) {
    return <div className="h-16 bg-slate-900 border-b border-slate-800" />;
  }

  const isRoot = pathname === "/";
  const pathExamKey = parseExamKeyFromPath(pathname);
  const examKey: ExamKey = pathExamKey ?? examKeyFromType(activeExam);
  const urlMatch = pathname.match(/^\/practice\/([^/]+)(?:\/([^/]+))?/);
  const currentSkill =
    urlMatch && urlMatch[2] && isSkillKey(urlMatch[2])
      ? urlMatch[2]
      : "speaking";

  const currentExamMeta =
    EXAM_CATALOG.find((e) => e.key === examKey) ?? EXAM_CATALOG[0];

  const switchExam = (key: ExamKey) => {
    const nextType = examTypeFromKey(key);
    setActiveExam(nextType);
    setActiveLanguage(key === "tcf" || key === "tef" ? "fr" : "en");
    try {
      localStorage.setItem("activeExam", key);
    } catch {}

    setExamDropdownOpen(false);
    setMobileMenuOpen(false);

    // Strictly navigate to the root practice hub of the selected exam
    const targetRoute = EXAM_ROOT_HUBS[key] ?? `/practice/${key}`;
    if (!mounted) return;
    router.push(targetRoute);
  };

  const englishExams = EXAM_CATALOG.filter((e) => e.lang === "en");
  const frenchExams = EXAM_CATALOG.filter((e) => e.lang === "fr");

  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md text-white shadow-md border-b border-slate-800 select-none w-full">
      <div className="max-w-7xl mx-auto px-4 min-h-16 flex flex-wrap items-center justify-between gap-2 sm:gap-3 py-1.5 sm:py-0">
        {/* START: Logo + Compact Exam Capsule Dropdown */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          {/* Brand Logo */}
          <Link
            href="/dashboard"
            className="flex items-center gap-2 shrink-0 group focus:outline-none"
            title="داشبورد اصلی LinguaPrep AI"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center font-black text-white shadow-md shadow-indigo-500/30 group-hover:scale-105 transition-transform">
              L
            </div>
            <span className="font-extrabold tracking-wide text-sm sm:text-base text-slate-100 hidden md:inline-block">
              LinguaPrep AI
            </span>
          </Link>

          {!isRoot && (
            /* Sticky Top Navigation Badge & Switcher */
            <div className="relative" ref={dropdownRef}>
              <div className="flex items-center rounded-xl bg-slate-800/90 border border-slate-700/80 p-0.5 shadow-sm">
                {/* Prominent Active Exam Pill */}
                <button
                  type="button"
                  onClick={() => setExamDropdownOpen((prev) => !prev)}
                  aria-expanded={examDropdownOpen}
                  aria-haspopup="true"
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                    (BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.celpip).pillClasses
                  }`}
                  title={`آزمون فعال: ${(BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.celpip).name}`}
                >
                  <span className="text-sm shrink-0">
                    {(BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.celpip).icon}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-slate-200 text-[11px] font-normal hidden lg:inline" dir="rtl">
                      در حال تمرین:
                    </span>
                    <span dir="ltr" className="tracking-wide font-extrabold text-white">
                      {(BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.celpip).name}
                    </span>
                  </span>
                </button>

                {/* Subtle Switch Trigger Button */}
                <button
                  type="button"
                  onClick={() => setExamDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-700/60 transition cursor-pointer select-none"
                  title="تغییر آزمون هدف"
                >
                  <span className="hidden xl:inline" dir="rtl">
                    تغییر آزمون
                  </span>
                  <svg
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      examDropdownOpen ? "rotate-180" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>
              </div>

              {/* Scalable Dropdown Menu */}
              {examDropdownOpen && (
                <div
                  className="absolute start-0 mt-2 w-72 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-2.5 space-y-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                  role="menu"
                >
                  <div className="px-2 pt-1 pb-1 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold">انتخاب آزمون هدف</span>
                    <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">
                      Esc بستن
                    </span>
                  </div>

                  {/* Group 1: English Exams */}
                  <div className="space-y-1">
                    <div className="px-2 py-0.5 text-[11px] font-bold text-blue-400 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1">
                        <FlagIcon country="gb" className="w-4 h-2.5 rounded-xs" />
                        <FlagIcon country="ca" className="w-4 h-2.5 rounded-xs" />
                      </span>
                      <span>آزمون‌های انگلیسی</span>
                    </div>
                    {englishExams.map((exam) => {
                      const isSelected = exam.key === examKey;
                      const hubHref = EXAM_ROOT_HUBS[exam.key] ?? `/practice/${exam.key}`;
                      return (
                        <Link
                          key={exam.key}
                          href={hubHref}
                          onClick={(e) => {
                            e.preventDefault();
                            switchExam(exam.key);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                            isSelected
                              ? "bg-indigo-600/20 text-white border border-indigo-500/40"
                              : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold ltr-box truncate">
                              {exam.fullTitle}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {exam.desc}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="text-indigo-400 font-bold shrink-0 ms-2">
                              ✓
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>

                  {/* Group 2: French Exams */}
                  <div className="space-y-1 pt-1 border-t border-slate-800/80">
                    <div className="px-2 py-0.5 text-[11px] font-bold text-rose-400 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1">
                        <FlagIcon country="fr" className="w-4 h-2.5 rounded-xs" />
                        <FlagIcon country="ca" className="w-4 h-2.5 rounded-xs" />
                      </span>
                      <span>آزمون‌های فرانسوی</span>
                    </div>
                    {frenchExams.map((exam) => {
                      const isSelected = exam.key === examKey;
                      const hubHref = EXAM_ROOT_HUBS[exam.key] ?? `/practice/${exam.key}`;
                      return (
                        <Link
                          key={exam.key}
                          href={hubHref}
                          onClick={(e) => {
                            e.preventDefault();
                            switchExam(exam.key);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                            isSelected
                              ? "bg-indigo-600/20 text-white border border-indigo-500/40"
                              : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold ltr-box truncate">
                              {exam.fullTitle}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {exam.desc}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="text-indigo-400 font-bold shrink-0 ms-2">
                              ✓
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>

                  {/* Group 3: Other Languages (German & Spanish) */}
                  <div className="space-y-1 pt-1.5 border-t border-slate-800/80">
                    <div className="px-2 py-0.5 text-[10px] font-bold text-slate-400 flex items-center justify-between">
                      <span>سایر زبان‌ها</span>
                      <span className="text-[9px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">
                        به‌زودی
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-xl bg-slate-800/30 text-slate-400 text-xs flex items-center justify-between">
                      <span dir="ltr" className="font-semibold text-[11px] text-slate-300">
                        Goethe / TestDaF
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <FlagIcon country="de" className="w-3.5 h-2.5 rounded-xs" />
                        <span>آلمانی</span>
                      </span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-xl bg-slate-800/30 text-slate-400 text-xs flex items-center justify-between">
                      <span dir="ltr" className="font-semibold text-[11px] text-slate-300">
                        DELE / SIELE
                      </span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <FlagIcon country="es" className="w-3.5 h-2.5 rounded-xs" />
                        <span>اسپانیایی</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CENTER / NAVIGATION: Dynamic 4-Skill Nav (Adapted by Language) */}
        {!isRoot && (
          <nav
            aria-label="Skill Navigation"
            className="hidden md:flex items-center gap-1 xl:gap-2 overflow-x-auto no-scrollbar py-1 max-w-full min-w-0"
          >
            {SKILL_KEYS.map((s) => {
              const href = `/practice/${examKey}/${s}`;
              const active = pathname.startsWith(`/practice/${examKey}/${s}`);
              const meta = getSkillMeta(s, examKey);

              return (
                <Link
                  key={s}
                  href={href}
                  className={`group px-2.5 xl:px-3 py-1.5 rounded-xl transition cursor-pointer text-start flex flex-col justify-center shrink-0 ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-400/30"
                      : "bg-slate-800/40 text-slate-300 hover:text-white hover:bg-slate-800/80 border border-slate-800/60"
                  }`}
                  title={`${meta.title} — ${meta.subFa}`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs">{meta.icon}</span>
                    <span className="ltr-box font-bold text-xs whitespace-nowrap">
                      {meta.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] leading-tight transition-opacity hidden xl:block ${
                      active ? "text-indigo-200" : "text-slate-400 group-hover:text-slate-300"
                    }`}
                  >
                    {meta.subFa}
                  </span>
                </Link>
              );
            })}

          </nav>
        )}

        {/* END: Actions (Mode Switcher + Theme Toggle + Mobile Menu Trigger) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Global Mode Switcher Capsule (Simulator vs. Practice) */}
          {!isRoot && (
            <div
              dir="rtl"
              className="hidden xl:inline-flex items-center bg-slate-950/70 p-0.5 rounded-xl border border-slate-800 text-xs shrink-0"
              role="radiogroup"
              aria-label="حالت آزمون"
            >
              <button
                type="button"
                onClick={() => setPracticeMode("simulator")}
                className={`px-2 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  practiceMode === "simulator"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="شبیه‌ساز رسمی: زمان‌بندی دقیق، بدون پاسخ آنی"
              >
                <span>⏱️</span>
                <span>شبیه‌ساز</span>
              </button>
              <button
                type="button"
                onClick={() => setPracticeMode("practice")}
                className={`px-2 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  practiceMode === "practice"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="مود تمرینی: زمان آزاد، با تحلیل و پاسخ‌های نمونه"
              >
                <span>💡</span>
                <span>تمرینی</span>
              </button>
            </div>
          )}

          {/* Planner Link */}
          <Link
            href="/onboarding"
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
              pathname.startsWith("/onboarding")
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-800 hover:bg-slate-750 text-indigo-300 border border-slate-700 hover:text-white"
            }`}
            title="برنامه‌ریزی هوشمند مطالعاتی و آنبوردینگ"
          >
            <span>✨</span>
            <span className="hidden lg:inline">پلنر</span>
          </Link>

          {/* Admin Panel Link (Only visible to authenticated administrators) */}
          {isAdminUser && (
            <Link
              href="/admin"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                pathname.startsWith("/admin")
                  ? "bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 font-black ring-2 ring-amber-300"
                  : "bg-amber-500/15 text-amber-300 hover:bg-amber-400 hover:text-slate-950 border border-amber-500/40"
              }`}
              title="ورود مستقیم به پنل مدیریت سیستم"
            >
              <span>🛡️</span>
              <span className="inline">پنل مدیریت (Admin)</span>
            </Link>
          )}

          {/* Daily AI Quota Badge */}
          <div className="hidden lg:flex items-center">
            <AIQuotaBadge
              quota={quota}
              isLoading={quotaLoading}
              onClick={() => setIsQuotaModalOpen(true)}
            />
          </div>

          {/* User Profile / Menu or Login Link */}
          {currentUser ? (
            <div className="relative" ref={userDropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((prev) => !prev)}
                className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 border cursor-pointer ${
                  isAdminUser
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-200 hover:bg-amber-500/20"
                    : "bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:text-white"
                }`}
                title={currentUser.email}
              >
                <span className="w-5 h-5 rounded-full bg-gradient-to-tr from-indigo-600 to-indigo-400 text-[10px] text-white flex items-center justify-center font-black uppercase shadow-xs">
                  {currentUser.email.charAt(0)}
                </span>
                <span className="hidden sm:inline max-w-[110px] truncate text-slate-200">
                  {currentUser.name || currentUser.email.split("@")[0]}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {userDropdownOpen && (
                <div
                  className="absolute left-0 mt-2 w-56 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-2 z-50 text-right space-y-1 backdrop-blur-xl"
                  dir="rtl"
                >
                  <div className="px-3 py-2 border-b border-slate-800/80">
                    <p className="text-xs font-bold text-white truncate">
                      {currentUser.name || "کاربر گرامی"}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
                      {currentUser.email}
                    </p>
                    {isAdminUser && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        🛡️ مدیر ارشد سیستم (Admin)
                      </span>
                    )}
                  </div>

                  {isAdminUser && (
                    <Link
                      href="/admin"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-amber-300 hover:bg-amber-500/15 transition"
                    >
                      <span>🛡️</span>
                      <span>پنل مدیریت (Admin)</span>
                    </Link>
                  )}

                  <Link
                    href="/dashboard"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
                  >
                    <span>📊</span>
                    <span>داشبورد داوطلب</span>
                  </Link>

                  <Link
                    href="/dashboard?tab=analytics"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
                  >
                    <span>📈</span>
                    <span>کارنامه و آمار تحلیلی</span>
                  </Link>

                  <Link
                    href="/onboarding"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
                  >
                    <span>✨</span>
                    <span>پلنر هوشمند مطالعاتی</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/15 transition cursor-pointer text-right"
                  >
                    <span>🚪</span>
                    <span>خروج از حساب</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {guestPendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => openAuthModal("sync_progress")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 transition cursor-pointer animate-pulse shadow-xs"
                  title="کارنامه‌های ذخیره‌نشده در حافظه موقت مرورگر شما"
                >
                  <Cloud className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">{guestPendingCount} تمرین موقت</span>
                  <span className="sm:hidden">{guestPendingCount}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openAuthModal("general_convert")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                  pathname.startsWith("/auth")
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 hover:text-white"
                }`}
                title="ورود به حساب یا ایجاد پرونده تحلیلی"
              >
                <span>👤</span>
                <span className="hidden sm:inline">ورود / عضویت</span>
              </button>
            </div>
          )}

          {/* Dark / Light Toggle */}
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-750 active:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer text-slate-200 transition shrink-0"
            title={isDarkMode ? "تغییر به تم روشن" : "تغییر به تم تاریک"}
          >
            {isDarkMode ? "☀️" : "🌙"}
          </button>

          {/* Mobile Menu Hamburger (md:hidden) */}
          {!isRoot && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="منوی مهارت‌ها"
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 flex items-center justify-center cursor-pointer text-slate-200 transition shrink-0"
            >
              {mobileMenuOpen ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Menu Drawer (md:hidden) */}
      {!isRoot && mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-900/98 px-4 py-3 space-y-3 animate-in fade-in slide-in-from-top-1 duration-150 shadow-xl">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between pb-1 border-b border-slate-800">
            <span>مهارت‌های {currentExamMeta.label}</span>
          </div>

          {/* Mobile Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 pt-1 pb-1">
            <button
              type="button"
              onClick={() => setPracticeMode("simulator")}
              className={`p-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                practiceMode === "simulator"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              <span>⏱️</span>
              <span>شبیه‌ساز آزمون</span>
            </button>
            <button
              type="button"
              onClick={() => setPracticeMode("practice")}
              className={`p-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                practiceMode === "practice"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              <span>💡</span>
              <span>تمرینی-آموزشی</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SKILL_KEYS.map((s) => {
              const href = `/practice/${examKey}/${s}`;
              const active = pathname.startsWith(`/practice/${examKey}/${s}`);
              const meta = getSkillMeta(s, examKey);

              return (
                <Link
                  key={s}
                  href={href}
                  className={`p-2.5 rounded-xl transition text-start flex flex-col gap-0.5 ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-slate-800/70 text-slate-200 hover:bg-slate-800 border border-slate-700/60"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">{meta.icon}</span>
                    <span className="ltr-box font-bold text-xs truncate">
                      {meta.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] ${
                      active ? "text-indigo-200" : "text-slate-400"
                    }`}
                  >
                    {meta.subFa}
                  </span>
                </Link>
              );
            })}
          </div>

          {isAdminUser && (
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold hover:bg-amber-400 hover:text-slate-950 transition"
            >
              <span>🛡️</span>
              <span>ورود به پنل مدیریت (Admin)</span>
            </Link>
          )}

          {/* Mobile Daily Quota Badge */}
          <div className="flex items-center justify-between py-1 px-1">
            <span className="text-xs text-slate-400 font-medium">سهمیه ارزیابی امروز:</span>
            <AIQuotaBadge
              quota={quota}
              isLoading={quotaLoading}
              onClick={() => {
                setMobileMenuOpen(false);
                setIsQuotaModalOpen(true);
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
            <Link
              href="/onboarding"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-bold hover:bg-indigo-600 hover:text-white transition"
            >
              <span>✨</span>
              <span>پلنر و آنبوردینگ</span>
            </Link>
            {currentUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-bold hover:bg-rose-500/25 transition cursor-pointer"
              >
                <span>🚪</span>
                <span>خروج از حساب</span>
              </button>
            ) : (
              <Link
                href="/auth/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold hover:bg-slate-700 hover:text-white transition"
              >
                <span>👤</span>
                <span>ورود / حساب</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Quota Exceeded Modal */}
      <QuotaExceededModal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        quota={quota}
      />
    </header>
  );
}
