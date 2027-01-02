"use client";
​
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { usePlatform } from "./PlatformContext";
import {
  EXAM_CATALOG,
  SKILL_KEYS,
  examKeyFromType,
  examTypeFromKey,
  getSkillMeta,
  isExamKey,
  type ExamKey,
} from "@/lib/questionsRepo";
import { FlagIcon } from "@/components/FlagIcon";
import BrandLogoMark from "@/components/BrandLogoMark";
import { checkIsAdmin } from "@/lib/adminAuth";
import { getSupabaseClient } from "@/lib/supabase";
import { ChevronDown, Cloud } from "lucide-react";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import SiteGuideModal from "@/components/SiteGuideModal";
import { getGuestPendingCount } from "@/lib/guestStore";
import { getVisibleExamConfigs, isExamKeyVisible } from "@/lib/examConfig";
​
export const EXAM_ROOT_HUBS: Record<ExamKey, string> = {
  celpip: "/practice/celpip",
  pte: "/practice/pte-core",
  tcf: "/practice/tcf-canada",
  tef: "/practice/tef-canada",
};
​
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
​
const BRAND_BY_EXAM: Record<
  ExamKey,
  {
    name: string;
    shortName: string;
    dataExam: string;
    flags: ("gb" | "ca" | "fr")[];
  }
> = {
  celpip: {
    name: "CELPIP General",
    shortName: "CELPIP",
    dataExam: "celpip",
    flags: ["ca"],
  },
  pte: {
    name: "PTE Core",
    shortName: "PTE",
    dataExam: "pte-core",
    flags: ["ca", "gb"],
  },
  tcf: {
    name: "TCF Canada",
    shortName: "TCF",
    dataExam: "tcf-canada",
    flags: ["ca", "fr"],
  },
  tef: {
    name: "TEF Canada",
    shortName: "TEF",
    dataExam: "tef-canada",
    flags: ["ca", "fr"],
  },
};
​
export default function TopNav() {
  const pathname = usePathname() || "/";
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
​
  const [mounted, setMounted] = useState(false);
  const [guestPendingCount, setGuestPendingCount] = useState(0);
  const [examDropdownOpen, setExamDropdownOpen] = useState(false);
  const [skillDropdownOpen, setSkillDropdownOpen] = useState(false);
  const [learningDropdownOpen, setLearningDropdownOpen] = useState(false);
  const [querySkill, setQuerySkill] = useState<string | null>(null);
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
  const [isExamGuideOpen, setIsExamGuideOpen] = useState(false);
  const [isSiteGuideOpen, setIsSiteGuideOpen] = useState(false);
  const { quota, isLoading: quotaLoading } = useAIQuota();
​
  const dropdownRef = useRef<HTMLDivElement>(null);
  const skillDropdownRef = useRef<HTMLDivElement>(null);
  const learningDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
​
  const handleModeSwitch = (nextMode: "simulator" | "practice") => {
    setPracticeMode(nextMode);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("mode")) {
        params.set("mode", nextMode);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    }
  };
​
  useEffect(() => {
    let isMounted = true;
​
    async function syncAuth() {
      const res = await checkIsAdmin();
      if (!isMounted) return;
      setIsAdminUser(res.isAdmin);
      if (res.user) {
        setCurrentUser(res.user);
      } else {
        setIsAdminUser(false);
        setCurrentUser(null);
      }
    }
​
    syncAuth();
    setGuestPendingCount(getGuestPendingCount());
​
    const updateGuestCount = () => {
      if (isMounted) setGuestPendingCount(getGuestPendingCount());
    };
​
    window.addEventListener("guest_state_updated", updateGuestCount);
    window.addEventListener("guest_data_synced", updateGuestCount);
​
    const supabase = getSupabaseClient();
    let authSub: { unsubscribe: () => void } | null = null;
    if (supabase) {
      try {
        const { data } = supabase.auth.onAuthStateChange(
          async (_event, session) => {
            if (!isMounted) return;
            if (session?.user) {
              const email = session.user.email || "";
              const admin = session.user.app_metadata?.role === "admin";
              setIsAdminUser(admin);
              setCurrentUser({
                id: session.user.id,
                email,
                name:
                  session.user.user_metadata?.full_name ||
                  session.user.user_metadata?.name ||
                  email.split("@")[0],
                role: admin ? "admin" : "candidate",
              });
            } else {
              syncAuth();
              updateGuestCount();
            }
          }
        );
        authSub = data.subscription;
      } catch {}
    }
​
    return () => {
      isMounted = false;
      window.removeEventListener("guest_state_updated", updateGuestCount);
      window.removeEventListener("guest_data_synced", updateGuestCount);
      if (authSub) authSub.unsubscribe();
    };
  }, [pathname]);
​
  // بستن منوهای کشویی با کلیک بیرون یا دکمه Escape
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
      if (
        skillDropdownRef.current &&
        !skillDropdownRef.current.contains(event.target as Node)
      ) {
        setSkillDropdownOpen(false);
      }
      if (
        learningDropdownRef.current &&
        !learningDropdownRef.current.contains(event.target as Node)
      ) {
        setLearningDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExamDropdownOpen(false);
        setSkillDropdownOpen(false);
        setLearningDropdownOpen(false);
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);
​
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
​
  useEffect(() => {
    setMounted(true);
    try {
      const savedExam =
        localStorage.getItem("lang_active_exam") ||
        localStorage.getItem("activeExam");
      if (savedExam && isExamKey(savedExam.toLowerCase())) {
        const k = savedExam.toLowerCase() as ExamKey;
        setActiveExam(examTypeFromKey(k));
        setActiveLanguage(k === "tcf" || k === "tef" ? "fr" : "en");
      }
    } catch {}
  }, [setActiveExam, setActiveLanguage]);
​
  useEffect(() => {
    const pathExamKey = parseExamKeyFromPath(pathname);
    if (pathExamKey) {
      const urlExamType = examTypeFromKey(pathExamKey);
      if (urlExamType !== activeExam) {
        setActiveExam(urlExamType);
        setActiveLanguage(
          pathExamKey === "tcf" || pathExamKey === "tef" ? "fr" : "en"
        );
      }
    }
  }, [pathname, activeExam, setActiveExam, setActiveLanguage]);
​
  useEffect(() => {
    setMobileMenuOpen(false);
    setExamDropdownOpen(false);
    setSkillDropdownOpen(false);
    setLearningDropdownOpen(false);
    setUserDropdownOpen(false);
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      setQuerySkill(sp.get("skill"));
    }
  }, [pathname]);
​
  if (!mounted) {
    return <div className="h-16 bg-card border-b border-card-border" />;
  }
​
  const isRoot = pathname === "/";
  const hideTopModePill =
    isRoot ||
    pathname.startsWith("/vocabulary") ||
    pathname.startsWith("/learn") ||
    pathname.startsWith("/dashboard");
  const hasUniversalModeBar =
    (pathname.startsWith("/practice") || pathname.startsWith("/pte")) &&
    !pathname.includes("/mode-select");
  const pathExamKey = parseExamKeyFromPath(pathname);
  const examKey: ExamKey = pathExamKey ?? examKeyFromType(activeExam);
  const examHubBase = EXAM_ROOT_HUBS[examKey] ?? `/practice/${examKey}`;
  const activeBrand = BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.pte;
​
  const currentExamMeta =
    EXAM_CATALOG.find((e) => e.key === examKey) ?? EXAM_CATALOG[0];
​
  const switchExam = (key: ExamKey) => {
    const nextType = examTypeFromKey(key);
    setActiveExam(nextType);
    setActiveLanguage(key === "tcf" || key === "tef" ? "fr" : "en");
    try {
      localStorage.setItem("lang_active_exam", nextType);
      localStorage.setItem("activeExam", key);
    } catch {}
​
    setExamDropdownOpen(false);
    setMobileMenuOpen(false);
​
    const targetRoute = EXAM_ROOT_HUBS[key] ?? `/practice/${key}`;
    router.push(targetRoute);
  };
​
  const visibleExamConfigs = getVisibleExamConfigs();
  const visibleCatalog = EXAM_CATALOG.filter((e) => isExamKeyVisible(e.key));
  const englishExams = visibleCatalog.filter((e) => e.lang === "en");
  const frenchExams = visibleCatalog.filter((e) => e.lang === "fr");
​
​
  const activeSkillKey = SKILL_KEYS.find(
    (s) =>
      querySkill === s ||
      pathname.startsWith(`${examHubBase}/${s}`) ||
      pathname.startsWith(`/practice/${examKey}/${s}`) ||
      pathname.startsWith(`/${s}`)
  );
  const isOnMocks =
    pathname.startsWith("/practice/celpip/mocks") ||
    pathname.startsWith("/practice/pte-core/mocks") ||
    pathname.startsWith("/mock/pte-core");
  const activeSkillMeta = activeSkillKey
    ? getSkillMeta(activeSkillKey, examKey)
    : null;

  const isPteTheme = examKey === "pte";
  const topHeaderBorderClass = !isRoot
    ? isPteTheme
      ? "border-t-2 border-t-indigo-600"
      : "border-t-2 border-t-rose-600"
    : "";

  return (
    <header
      dir="rtl"
      data-exam={activeBrand.dataExam}
      data-mode={practiceMode === "simulator" ? "simulator" : "practice"}
      className="sticky top-0 z-[60] px-2.5 sm:px-4 pt-2 pb-1 text-text-main select-none w-full transition-colors duration-200"
    >
      <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-5 py-1.5 min-h-[54px] rounded-2xl glass-nav flex items-center justify-between gap-2 lg:gap-3 min-w-0">
        {/* ۱. راست: لوگو + منوی کشویی آزمون */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 group focus:outline-none h-9 whitespace-nowrap"
            title="صفحه اصلی انتخاب آزمون"
          >
            <BrandLogoMark
              size={34}
              className="shrink-0 group-hover:scale-105 transition-transform"
            />
            <span dir="ltr" className="font-extrabold tracking-tight text-sm sm:text-base text-text-main hidden md:inline-block font-en whitespace-nowrap">
              CLBTrack
            </span>
          </Link>
​
          {/* منوی کشویی انتخاب آزمون (Exam Dropdown) */}
          {!isRoot && (
            <div className="relative shrink-0" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setExamDropdownOpen((prev) => !prev);
                  setUserDropdownOpen(false);
                }}
                aria-expanded={examDropdownOpen}
                aria-haspopup="menu"
                aria-label={`آزمون فعال: ${activeBrand.name}`}
                className="inline-flex items-center gap-1.5 sm:gap-2 h-9 px-2.5 sm:px-3 rounded-xl bg-white/75 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 text-xs font-bold text-slate-800 dark:text-slate-100 transition cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                title={`آزمون فعال: ${activeBrand.name}`}
              >
                <FlagIcon
                  country={activeBrand.flags[0]}
                  className="w-4 h-2.5 rounded-[2px] object-cover shrink-0"
                />
                <span dir="ltr" className="font-en font-extrabold tracking-tight sm:hidden">
                  {activeBrand.shortName}
                </span>
                <span dir="ltr" className="font-en font-extrabold tracking-tight hidden sm:inline">
                  {activeBrand.name}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0 transition-transform ${
                    examDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
​
              {examDropdownOpen && (
                <div
                  className="absolute start-0 mt-2 w-64 rounded-2xl bg-card border border-card-border shadow-xl p-2 space-y-1.5 z-50"
                  role="menu"
                >
                  <div className="px-2.5 pt-1 pb-1.5 border-b border-card-border flex items-center justify-between text-[11px] text-text-muted">
                    <span className="font-bold text-text-main">
                      انتخاب آزمون هدف
                    </span>
                    <span className="text-[10px] bg-surface px-1.5 py-0.5 rounded border border-card-border font-en">
                      Esc
                    </span>
                  </div>
​
                  {englishExams.length > 0 && (
                    <div className="space-y-1">
                      {visibleExamConfigs.map((cfg) => {
                        const isSelected = cfg.key === examKey;
                        return (
                          <button
                            key={cfg.slug}
                            type="button"
                            role="menuitem"
                            data-exam={cfg.dataExam}
                            onClick={() => switchExam(cfg.key)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                              isSelected
                                ? "bg-surface text-primary border border-primary/30 font-bold"
                                : "text-text-main hover:bg-surface/70"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FlagIcon
                                country={cfg.flags[0]}
                                className="w-4 h-2.5 rounded-xs shrink-0"
                              />
                              <div className="min-w-0">
                                <p dir="ltr" className="font-bold font-en truncate text-end">
                                  {cfg.fullTitle}
                                </p>
                                <p className="text-[10px] text-text-muted truncate">
                                  {cfg.subtitleFa}
                                </p>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="text-primary font-black shrink-0">
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
​
                  {frenchExams.length > 0 && (
                    <div className="space-y-1 pt-1.5 border-t border-card-border">
                      {frenchExams.map((exam) => {
                        const isSelected = exam.key === examKey;
                        return (
                          <button
                            key={exam.key}
                            type="button"
                            role="menuitem"
                            data-exam={BRAND_BY_EXAM[exam.key]?.dataExam}
                            onClick={() => switchExam(exam.key)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                              isSelected
                                ? "bg-surface text-primary border border-primary/30 font-bold"
                                : "text-text-main hover:bg-surface/70"
                            }`}
                          >
                            <span dir="ltr" className="font-bold font-en truncate">
                              {exam.fullTitle}
                            </span>
                            {isSelected && (
                              <span className="text-primary font-black shrink-0">
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          
        </div>

        {/* ۲. چپ: تغییر حالت آزمون، بانک لغات، پروفایل و دارک‌مود */}
        
          {/* Always-Visible Compact Skill Tabs (hidden on main exam hub pages where the hero heading is the skill switcher) */}
          {!isRoot &&
            !/^\/practice\/(?:celpip|pte-core|tcf-canada)\/?$/.test(pathname) &&
            !/^\/practice\/(?:celpip|pte-core)\/mocks\/[^/]+/.test(pathname) &&
            !/^\/mock\/[^/]+\/[^/]+$/.test(pathname) && (
            <nav
              data-testid="top-nav-skill-tabs"
              aria-label="Exam Skills"
              dir="ltr"
              className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/75 dark:border-slate-700/65 shrink-0"
            >
              {SKILL_KEYS.map((sKey) => {
                const meta = getSkillMeta(sKey, examKey);
                const urlSkill = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("skill") : null;
                const resolvedSkill = querySkill || urlSkill || activeSkillKey;
                const active = resolvedSkill ? resolvedSkill === sKey : (pathname === examHubBase && sKey === "speaking");
                const modeSuffix =
                  practiceMode === "simulator" || practiceMode === "practice"
                    ? `&mode=${practiceMode}`
                    : "";
                const href = `${examHubBase}?skill=${sKey}${modeSuffix}`;
                return (
                  <button
                    key={sKey}
                    type="button"
                    onClick={() => {
                      setQuerySkill(sKey);
                      router.push(href);
                    }}
                    className={`px-3 lg:px-3.5 py-1.5 rounded-lg text-xs lg:text-[13px] font-en font-bold tracking-tight transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    {meta.title}
                  </button>
                );
              })}
            </nav>
          )}

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!hideTopModePill && !hasUniversalModeBar && (
            <div
              className="hidden xl:inline-flex items-center h-10 bg-surface p-1 rounded-xl border border-card-border text-xs shrink-0 gap-1"
              role="radiogroup"
              aria-label="حالت آزمون"
            >
              <button
                type="button"
                onClick={() => handleModeSwitch("simulator")}
                className={`h-8 px-2.5 rounded-lg font-bold transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  practiceMode === "simulator"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "text-text-muted hover:text-text-main"
                }`}
                title="شبیه‌ساز رسمی: زمان‌بندی دقیق، بدون پاسخ آنی"
              >
                <span>⏱️</span>
                <span>شبیه‌ساز</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("practice")}
                className={`h-8 px-2.5 rounded-lg font-bold transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  practiceMode === "practice"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-text-muted hover:text-text-main"
                }`}
                title="مود تمرینی: زمان آزاد، با تحلیل و پاسخ‌های نمونه"
              >
                <span>💡</span>
                <span>تمرینی</span>
              </button>
            </div>
          )}
​
          {/* منوی کشویی کمک آموزشی (مبتنی بر آزمون فعال؛ روی موبایل داخل منوی همبرگری نیز هست) */}
          <div className="relative hidden sm:block" ref={learningDropdownRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={learningDropdownOpen}
              onClick={() => setLearningDropdownOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold transition shrink-0 border whitespace-nowrap cursor-pointer ${
                pathname === "/vocabulary" || pathname.startsWith("/learn")
                  ? "bg-amber-500 text-slate-950 border-amber-500 shadow-2xs"
                  : "bg-surface hover:bg-surface/80 text-text-main border-card-border"
              }`}
              title="منوی کمک آموزشی و مرور فاصله‌دار"
            >
              <span className="shrink-0">🎓</span>
              <span>کمک آموزشی</span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                  learningDropdownOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {learningDropdownOpen && (
              <div
                role="menu"
                className="absolute end-0 mt-2 w-64 rounded-2xl bg-card border border-card-border shadow-xl p-2 z-50 text-start space-y-1"
              >
                <div className="px-3 py-1.5 border-b border-card-border flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-text-muted">
                    کمک آموزشی
                  </span>
                  <span dir="ltr" className="text-[10px] font-en font-black px-2 py-0.5 rounded-md bg-surface text-primary border border-card-border">
                    {activeBrand.shortName}
                  </span>
                </div>

                {/* ۱. بانک لغات همیشه اولین گزینه */}
                <Link
                  href="/vocabulary"
                  role="menuitem"
                  onClick={() => setLearningDropdownOpen(false)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                    pathname === "/vocabulary"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                      : "text-text-main hover:bg-surface"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>📚</span>
                    <span>بانک لغات</span>
                  </span>
                </Link>

                {examKey === "celpip" ? (
                  <>
                    <Link
                      href="/learn"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition ${
                        pathname === "/learn"
                          ? "bg-primary/10 text-primary border border-primary/30"
                          : "text-text-main hover:bg-surface"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>⚡</span>
                        <span>مرکز یادگیری (مرور امروز)</span>
                      </span>
                    </Link>

                    <div className="my-1 border-t border-card-border" />

                    <Link
                      href="/learn/templates"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        pathname === "/learn/templates"
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-text-main hover:bg-surface"
                      }`}
                    >
                      <span>🧩</span>
                      <span>قالب‌های پاسخ (CLB 7 vs 10)</span>
                    </Link>

                    <Link
                      href="/learn/connectors"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        pathname === "/learn/connectors"
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-text-main hover:bg-surface"
                      }`}
                    >
                      <span>🔗</span>
                      <span>اتصال جملات بدون ارور</span>
                    </Link>

                    <Link
                      href="/learn/collocations"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        pathname === "/learn/collocations"
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-text-main hover:bg-surface"
                      }`}
                    >
                      <span>💎</span>
                      <span>کالوکیشن‌های نمره‌ساز</span>
                    </Link>

                    <Link
                      href="/learn/prepositions"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        pathname === "/learn/prepositions"
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-text-main hover:bg-surface"
                      }`}
                    >
                      <span>🎯</span>
                      <span>حروف اضافه کاربردی</span>
                    </Link>
                  </>
                ) : examKey === "pte" ? (
                  <>
                    <Link
                      href="/learn#tasks-guide"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition"
                    >
                      <span>📝</span>
                      <span>راهنمای کامل ۱۹ تسک</span>
                    </Link>
                    <Link
                      href="/learn#scoring-traps"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition"
                    >
                      <span>⚠️</span>
                      <span>تله‌های نمره‌دهی</span>
                    </Link>
                    <Link
                      href="/learn#clb-table"
                      role="menuitem"
                      onClick={() => setLearningDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition"
                    >
                      <span>📊</span>
                      <span>جدول رسمی <bdi dir="ltr">CLB</bdi></span>
                    </Link>
                  </>
                ) : (
                  <div className="px-3 py-2 rounded-xl bg-surface/70 text-[11px] text-text-muted leading-relaxed">
                    ماژول‌های گرامر و کالوکیشن اختصاصی{" "}
                    <span dir="ltr" className="font-en font-bold">
                      {activeBrand.shortName}
                    </span>{" "}
                    به زودی اضافه می‌شوند.
                  </div>
                )}

                <div className="my-1 border-t border-card-border" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLearningDropdownOpen(false);
                    setIsExamGuideOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold text-text-main hover:bg-surface transition cursor-pointer text-start"
                >
                  <span className="flex items-center gap-2">
                    <span>📘</span>
                    <span>راهنمای آزمون</span>
                  </span>
                  <span dir="ltr" className="text-[10px] font-en font-bold text-text-muted">
                    {activeBrand.shortName}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLearningDropdownOpen(false);
                    setIsSiteGuideOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-text-main hover:bg-surface transition cursor-pointer text-start"
                >
                  <span>🧭</span>
                  <span>راهنمای سایت</span>
                </button>
              </div>
            )}
          </div>
​
          {/* منوی پروفایل کاربر (پلنر، پنل مدیریت و سهمیه AI داخل منو برای خلوتی هدر) */}
          {currentUser ? (
            <div className="relative" ref={userDropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 sm:gap-2 h-9 sm:h-10 px-2 sm:px-3 rounded-xl text-xs font-bold transition shrink-0 border bg-surface hover:bg-surface/80 text-text-main border-card-border cursor-pointer"
                title={currentUser.email}
              >
                <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-100 text-[11px] text-white dark:text-slate-950 flex items-center justify-center font-black uppercase font-en shrink-0">
                  {currentUser.email.charAt(0)}
                </span>
                <span dir="ltr" className="hidden sm:inline max-w-[115px] truncate font-en">
                  {currentUser.name || currentUser.email.split("@")[0]}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" />
              </button>
​
              {userDropdownOpen && (
                <div className="absolute end-0 mt-2 w-60 rounded-2xl bg-card border border-card-border shadow-xl p-2 z-50 text-start space-y-1">
                  <div className="px-3 py-2 border-b border-card-border">
                    <p className="text-xs font-bold text-text-main truncate">
                      {currentUser.name || "کاربر گرامی"}
                    </p>
                    <p
                      className="text-[11px] text-text-muted font-en truncate"
                      dir="ltr"
                    >
                      {currentUser.email}
                    </p>
                    {isAdminUser && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                        🛡️ مدیر ارشد سیستم
                      </span>
                    )}
                  </div>
​
                  {isAdminUser && (
                    <Link
                      href="/admin"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 transition"
                    >
                      <span>🛡️</span>
                      <span>پنل مدیریت سیستم</span>
                    </Link>
                  )}
​
                  <Link
                    href="/dashboard"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-main hover:bg-surface transition"
                  >
                    <span>📊</span>
                    <span>داشبورد داوطلب</span>
                  </Link>
​
                  <Link
                    href="/vocabulary"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-main hover:bg-surface transition"
                  >
                    <span>📚</span>
                    <span>بانک لغات و فلش‌کارت</span>
                  </Link>
​
                  <Link
                    href="/onboarding"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-main hover:bg-surface transition"
                  >
                    <span>✨</span>
                    <span>پلنر هوشمند مطالعاتی</span>
                  </Link>
​
                  <div className="px-2 py-1">
                    <AIQuotaBadge
                      quota={quota}
                      isLoading={quotaLoading}
                      onClick={() => {
                        setUserDropdownOpen(false);
                        setIsQuotaModalOpen(true);
                      }}
                    />
                  </div>
​
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer text-start"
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
                  className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
                  title="کارنامه‌های ذخیره‌نشده در حافظه موقت مرورگر شما"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {guestPendingCount} تمرین موقت
                  </span>
                  <span className="sm:hidden">{guestPendingCount}</span>
                </button>
              )}
​
              <button
                type="button"
                onClick={() => openAuthModal("general_convert")}
                className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer bg-rose-600 hover:bg-rose-700 text-white shadow-xs whitespace-nowrap"
              >
                <span className="sm:hidden">ورود</span>
                <span className="hidden sm:inline">ورود / عضویت</span>
              </button>
            </div>
          )}
​
          {/* دکمه تغییر تم تاریک/روشن (فقط در آزمون ماک روی تم روشن قفل می‌شود) */}
          <button
            type="button"
            disabled={isOnMocks}
            onClick={() => {
              if (isOnMocks) return;
              toggleDarkMode();
            }}
            aria-label="Toggle theme"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition shrink-0 ${
              isOnMocks
                ? "bg-amber-50 border-amber-200 text-amber-600 cursor-not-allowed opacity-85"
                : "bg-surface hover:bg-surface/80 border-card-border cursor-pointer text-text-main"
            }`}
            title={
              isOnMocks
                ? "در محیط آزمون ماک، تم روشن رسمی قفل است"
                : isDarkMode
                ? "تغییر به تم روشن"
                : "تغییر به تم تاریک"
            }
          >
            {isOnMocks
              ? "☀️"
              : isDarkMode
              ? "☀️"
              : "🌙"}
          </button>
​
          {/* دکمه منوی موبایل */}
          {!isRoot && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="منوی مهارت‌ها"
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-9 h-9 rounded-xl bg-surface border border-card-border flex items-center justify-center cursor-pointer text-text-main transition shrink-0"
            >
              {mobileMenuOpen ? "✕" : "☰"}
            </button>
          )}
        </div>
      </div>
​
      {/* کشوی موبایل */}
      {!isRoot && mobileMenuOpen && (
        <div className="md:hidden border-t border-card-border bg-card px-4 py-3 space-y-3 shadow-lg">
          <div className="text-[11px] font-bold text-text-muted flex items-center justify-between pb-1 border-b border-card-border">
            <span>
              مهارت‌های{" "}
              <span dir="ltr" className="font-en">
                {currentExamMeta.label}
              </span>
            </span>
          </div>
​
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleModeSwitch("simulator")}
              className={`p-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
                practiceMode === "simulator"
                  ? "bg-rose-600 text-white border-rose-600"
                  : "bg-surface text-text-main border-card-border"
              }`}
            >
              <span>⏱️</span>
              <span>شبیه‌ساز آزمون</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("practice")}
              className={`p-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
                practiceMode === "practice"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-surface text-text-main border-card-border"
              }`}
            >
              <span>💡</span>
              <span>تمرینی-آموزشی</span>
            </button>
          </div>
​
          <div className="grid grid-cols-2 gap-2">
            {SKILL_KEYS.map((s) => {
              const modeSuffix =
                practiceMode === "simulator" || practiceMode === "practice"
                  ? `&mode=${practiceMode}`
                  : "";
              const href = `${examHubBase}?skill=${s}${modeSuffix}`;
              const active =
                querySkill === s ||
                pathname.startsWith(`${examHubBase}/${s}`) ||
                pathname.startsWith(`/practice/${examKey}/${s}`);
              const meta = getSkillMeta(s, examKey);

              return (
                <Link
                  key={s}
                  href={href}
                  onClick={() => {
                    setQuerySkill(s);
                    setMobileMenuOpen(false);
                  }}
                  className={`p-2.5 rounded-xl transition text-start flex items-center gap-2 border ${
                    active
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white"
                      : "bg-surface text-text-main border-card-border"
                  }`}
                >
                  <span className="text-sm shrink-0">{meta.icon}</span>
                  <span dir="ltr" className="font-en font-bold text-xs truncate">
                    {meta.title}
                  </span>
                </Link>
              );
            })}
            {examKey === "celpip" && (
              <Link
                href="/practice/celpip/mocks"
                onClick={() => setMobileMenuOpen(false)}
                className={`col-span-2 p-2.5 rounded-xl transition text-start flex items-center justify-between border ${
                  pathname.startsWith("/practice/celpip/mocks")
                    ? "bg-rose-900 text-white border-rose-800"
                    : "bg-rose-950/10 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm">🎯</span>
                  <span className="font-en font-bold text-xs">
                    CELPIP Full Mock Exams (Tests 1–28)
                  </span>
                </div>
                <span className="text-[11px] font-bold">آزمون ماک</span>
              </Link>
            )}
            {examKey === "pte" && (
              <Link
                href="/mock/pte-core"
                onClick={() => setMobileMenuOpen(false)}
                className={`col-span-2 p-2.5 rounded-xl transition text-start flex items-center justify-between border ${
                  pathname.startsWith("/mock/pte-core")
                    ? "bg-indigo-700 text-white border-indigo-700"
                    : "bg-indigo-500/10 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm">🎯</span>
                  <span className="font-en font-bold text-xs">
                    PTE Core Full Mock Tests (65 Items)
                  </span>
                </div>
                <span className="text-[11px] font-bold">آزمون ماک</span>
              </Link>
            )}
            <div className="col-span-2 pt-2 mt-1 border-t border-card-border space-y-1.5">
              <div className="text-[11px] font-extrabold text-text-muted px-1">
                🎓 کمک آموزشی ({activeBrand.shortName})
              </div>
              <Link
                href="/vocabulary"
                onClick={() => setMobileMenuOpen(false)}
                className={`w-full p-2.5 rounded-xl transition text-start flex items-center justify-between border ${
                  pathname === "/vocabulary"
                    ? "bg-amber-500 text-slate-950 border-amber-500"
                    : "bg-surface text-text-main border-card-border"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm">📚</span>
                  <span className="font-bold text-xs">بانک لغات</span>
                </div>
                <span className="text-[11px] font-bold">←</span>
              </Link>
              {examKey === "celpip" && (
                <div className="grid grid-cols-2 gap-1.5">
                  <Link
                    href="/learn"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`col-span-2 p-2.5 rounded-xl transition text-start flex items-center justify-between border ${
                      pathname === "/learn"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-text-main border-card-border"
                    }`}
                  >
                    <span className="text-xs font-bold">⚡ مرکز یادگیری (مرور امروز)</span>
                    <span className="text-[11px] font-bold">←</span>
                  </Link>
                  <Link
                    href="/learn/templates"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`p-2 rounded-xl text-[11px] font-bold border transition ${
                      pathname === "/learn/templates"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-text-main border-card-border"
                    }`}
                  >
                    🧩 قالب‌های پاسخ
                  </Link>
                  <Link
                    href="/learn/connectors"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`p-2 rounded-xl text-[11px] font-bold border transition ${
                      pathname === "/learn/connectors"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-text-main border-card-border"
                    }`}
                  >
                    🔗 اتصال جملات
                  </Link>
                  <Link
                    href="/learn/collocations"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`p-2 rounded-xl text-[11px] font-bold border transition ${
                      pathname === "/learn/collocations"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-text-main border-card-border"
                    }`}
                  >
                    💎 کالوکیشن‌ها
                  </Link>
                  <Link
                    href="/learn/prepositions"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`p-2 rounded-xl text-[11px] font-bold border transition ${
                      pathname === "/learn/prepositions"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface text-text-main border-card-border"
                    }`}
                  >
                    🎯 حروف اضافه
                  </Link>
                </div>
              )}

              {examKey === "pte" && (
                <div className="grid grid-cols-1 gap-1.5">
                  <Link
                    href="/learn#tasks-guide"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2.5 rounded-xl text-xs font-bold border border-card-border bg-surface text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition flex items-center gap-2"
                  >
                    <span>📝</span>
                    <span>راهنمای کامل ۱۹ تسک</span>
                  </Link>
                  <Link
                    href="/learn#scoring-traps"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2.5 rounded-xl text-xs font-bold border border-card-border bg-surface text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition flex items-center gap-2"
                  >
                    <span>⚠️</span>
                    <span>تله‌های نمره‌دهی</span>
                  </Link>
                  <Link
                    href="/learn#clb-table"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2.5 rounded-xl text-xs font-bold border border-card-border bg-surface text-text-main hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 transition flex items-center gap-2"
                  >
                    <span>📊</span>
                    <span>جدول رسمی <bdi dir="ltr">CLB</bdi></span>
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsExamGuideOpen(true);
                  }}
                  className="p-2.5 rounded-xl text-xs font-bold border border-card-border bg-surface text-text-main hover:bg-card transition cursor-pointer text-start flex items-center gap-1.5"
                >
                  <span>📘</span>
                  <span>راهنمای آزمون</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsSiteGuideOpen(true);
                  }}
                  className="p-2.5 rounded-xl text-xs font-bold border border-card-border bg-surface text-text-main hover:bg-card transition cursor-pointer text-start flex items-center gap-1.5"
                >
                  <span>🧭</span>
                  <span>راهنمای سایت</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
​
      <QuotaExceededModal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        quota={quota}
      />

      <ExamGuideModal
        examKey={
          activeBrand.dataExam === "pte-core" ||
          activeBrand.dataExam === "tcf-canada" ||
          activeBrand.dataExam === "tef-canada"
            ? activeBrand.dataExam
            : "celpip"
        }
        isOpen={isExamGuideOpen}
        onClose={() => setIsExamGuideOpen(false)}
        trigger={null}
      />

      <SiteGuideModal
        isOpen={isSiteGuideOpen}
        onClose={() => setIsSiteGuideOpen(false)}
      />
    </header>
  );
}