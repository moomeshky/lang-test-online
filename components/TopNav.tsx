"use client";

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
import { checkIsAdmin, isWhitelistedAdminEmail } from "@/lib/adminAuth";
import { getSupabaseClient } from "@/lib/supabase";
import { ChevronDown, Cloud } from "lucide-react";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import { getGuestPendingCount } from "@/lib/guestStore";
import { getVisibleExamConfigs, isExamKeyVisible } from "@/lib/examConfig";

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

const BRAND_BY_EXAM: Record<
  ExamKey,
  {
    name: string;
    dataExam: string;
    flags: ("gb" | "ca" | "fr")[];
  }
> = {
  celpip: {
    name: "CELPIP General",
    dataExam: "celpip",
    flags: ["ca"],
  },
  pte: {
    name: "PTE Core",
    dataExam: "pte-core",
    flags: ["ca", "gb"],
  },
  tcf: {
    name: "TCF Canada",
    dataExam: "tcf-canada",
    flags: ["ca", "fr"],
  },
  tef: {
    name: "TEF Canada",
    dataExam: "tef-canada",
    flags: ["ca", "fr"],
  },
};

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

  useEffect(() => {
    let isMounted = true;

    async function syncAuth() {
      const res = await checkIsAdmin();
      if (!isMounted) return;
      setIsAdminUser(res.isAdmin);
      if (res.user) {
        setCurrentUser(res.user);
      } else {
        const supabase = getSupabaseClient();
        if (supabase) {
          try {
            const {
              data: { session },
            } = await supabase.auth.getSession();
            if (session?.user && isMounted) {
              const email = session.user.email || "";
              const admin = isWhitelistedAdminEmail(email);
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
              return;
            }
          } catch {}
        }
        try {
          const raw = localStorage.getItem("lang_auth_user");
          if (raw && isMounted) {
            const parsed = JSON.parse(raw);
            if (parsed.email) {
              const admin =
                isWhitelistedAdminEmail(parsed.email) ||
                parsed.role === "admin";
              setIsAdminUser(admin);
              setCurrentUser({
                id: parsed.id,
                email: parsed.email,
                name: parsed.name || parsed.email.split("@")[0],
                role: admin ? "admin" : parsed.role || "candidate",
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
      if (isMounted) setGuestPendingCount(getGuestPendingCount());
    };

    window.addEventListener("guest_state_updated", updateGuestCount);
    window.addEventListener("guest_data_synced", updateGuestCount);

    const supabase = getSupabaseClient();
    let authSub: { unsubscribe: () => void } | null = null;
    if (supabase) {
      try {
        const { data } = supabase.auth.onAuthStateChange(
          async (_event, session) => {
            if (!isMounted) return;
            if (session?.user) {
              const email = session.user.email || "";
              const admin = isWhitelistedAdminEmail(email);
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
              if (admin) {
                try {
                  localStorage.setItem(
                    "lang_auth_user",
                    JSON.stringify({
                      id: session.user.id,
                      email,
                      role: "admin",
                      name:
                        session.user.user_metadata?.full_name ||
                        email.split("@")[0],
                    })
                  );
                } catch {}
              }
            } else {
              syncAuth();
              updateGuestCount();
            }
          }
        );
        authSub = data.subscription;
      } catch {}
    }

    return () => {
      isMounted = false;
      window.removeEventListener("guest_state_updated", updateGuestCount);
      window.removeEventListener("guest_data_synced", updateGuestCount);
      if (authSub) authSub.unsubscribe();
    };
  }, [pathname]);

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
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExamDropdownOpen(false);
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

  useEffect(() => {
    setMobileMenuOpen(false);
    setExamDropdownOpen(false);
    setUserDropdownOpen(false);
  }, [pathname]);

  if (!mounted) {
    return <div className="h-16 bg-card border-b border-card-border" />;
  }

  const isRoot = pathname === "/";
  const hasUniversalModeBar =
    (pathname.startsWith("/practice") || pathname.startsWith("/pte")) &&
    !pathname.includes("/mode-select");
  const pathExamKey = parseExamKeyFromPath(pathname);
  const examKey: ExamKey = pathExamKey ?? examKeyFromType(activeExam);
  const examHubBase = EXAM_ROOT_HUBS[examKey] ?? `/practice/${examKey}`;
  const activeBrand = BRAND_BY_EXAM[examKey] || BRAND_BY_EXAM.pte;

  const currentExamMeta =
    EXAM_CATALOG.find((e) => e.key === examKey) ?? EXAM_CATALOG[0];

  const switchExam = (key: ExamKey) => {
    const nextType = examTypeFromKey(key);
    setActiveExam(nextType);
    setActiveLanguage(key === "tcf" || key === "tef" ? "fr" : "en");
    try {
      localStorage.setItem("lang_active_exam", nextType);
      localStorage.setItem("activeExam", key);
    } catch {}

    setExamDropdownOpen(false);
    setMobileMenuOpen(false);

    const targetRoute = EXAM_ROOT_HUBS[key] ?? `/practice/${key}`;
    router.push(targetRoute);
  };

  const visibleExamConfigs = getVisibleExamConfigs();
  const visibleCatalog = EXAM_CATALOG.filter((e) => isExamKeyVisible(e.key));
  const englishExams = visibleCatalog.filter((e) => e.lang === "en");
  const frenchExams = visibleCatalog.filter((e) => e.lang === "fr");
  const useCompactToggle = visibleExamConfigs.length <= 2;

  return (
    <header
      dir="rtl"
      data-exam={activeBrand.dataExam}
      data-mode={practiceMode === "simulator" ? "simulator" : "practice"}
      className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-text-main border-b border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] select-none w-full transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 min-h-[60px] flex items-center justify-between gap-3 min-w-0">
        {/* ۱. راست: لوگو + انتخابگر آزمون */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 group focus:outline-none h-10"
            title="صفحه اصلی انتخاب آزمون"
          >
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center font-black text-white shadow-xs group-hover:scale-105 transition-transform font-en shrink-0">
              L
            </div>
            <span dir="ltr" className="font-extrabold tracking-tight text-sm sm:text-base text-text-main hidden md:inline-block font-en whitespace-nowrap">
              LinguaPrep
            </span>
          </Link>

          {!isRoot && (
            useCompactToggle ? (
              <div
                className="inline-flex items-center h-10 rounded-xl bg-surface border border-card-border p-1 gap-1 shrink-0"
                role="group"
                aria-label="تغییر آزمون"
              >
                {visibleExamConfigs.map((cfg) => {
                  const isSelected = cfg.key === examKey;
                  return (
                    <button
                      key={cfg.slug}
                      type="button"
                      data-exam={cfg.dataExam}
                      onClick={() => switchExam(cfg.key)}
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? "bg-primary text-white shadow-2xs"
                          : "text-text-muted hover:text-text-main hover:bg-card"
                      }`}
                      title={cfg.fullTitle}
                    >
                      <FlagIcon
                        country={cfg.flags[0]}
                        className="w-3.5 h-2.5 rounded-[2px] object-cover shrink-0"
                      />
                      <span dir="ltr" className="font-en tracking-wide font-extrabold">
                        {cfg.key === "celpip" ? "CELPIP" : cfg.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
            <div className="relative" ref={dropdownRef}>
              <div className="flex items-center h-10 rounded-xl bg-surface border border-card-border p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setExamDropdownOpen((prev) => !prev)}
                  aria-expanded={examDropdownOpen}
                  aria-haspopup="true"
                  className="inline-flex items-center gap-2 h-8 px-2.5 sm:px-3 rounded-lg text-xs font-bold bg-primary text-white shadow-2xs transition cursor-pointer whitespace-nowrap"
                  title={`آزمون فعال: ${activeBrand.name}`}
                >
                  <span className="inline-flex items-center gap-1 shrink-0">
                    {activeBrand.flags.map((f) => (
                      <FlagIcon
                        key={f}
                        country={f}
                        className="w-3.5 h-2.5 rounded-[2px] object-cover"
                      />
                    ))}
                  </span>
                  <span dir="ltr" className="font-en tracking-wide font-extrabold">
                    {activeBrand.name}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setExamDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-bold text-text-muted hover:text-text-main transition cursor-pointer whitespace-nowrap"
                  title="تغییر آزمون هدف"
                >
                  <span className="hidden xl:inline">تغییر آزمون</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                      examDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {/* منوی کشویی انتخاب آزمون */}
              {examDropdownOpen && (
                <div
                  className="absolute start-0 mt-2 w-72 rounded-2xl bg-card border border-card-border shadow-xl p-2.5 space-y-2.5 z-50"
                  role="menu"
                >
                  <div className="px-2 pt-1 pb-1.5 border-b border-card-border flex items-center justify-between text-[11px] text-text-muted">
                    <span className="font-bold text-text-main">
                      انتخاب آزمون هدف
                    </span>
                    <span className="text-[10px] bg-surface px-1.5 py-0.5 rounded border border-card-border font-en">
                      Esc
                    </span>
                  </div>

                  {/* گروه انگلیسی */}
                  {englishExams.length > 0 && (
                  <div className="space-y-1">
                    <div className="px-2 py-0.5 text-[11px] font-bold text-text-muted flex items-center gap-1.5">
                      <FlagIcon country="ca" className="w-4 h-2.5 rounded-xs" />
                      <FlagIcon country="gb" className="w-4 h-2.5 rounded-xs" />
                      <span>آزمون‌های انگلیسی</span>
                    </div>
                    {englishExams.map((exam) => {
                      const isSelected = exam.key === examKey;
                      const hubHref =
                        EXAM_ROOT_HUBS[exam.key] ?? `/practice/${exam.key}`;
                      return (
                        <Link
                          key={exam.key}
                          href={hubHref}
                          data-exam={BRAND_BY_EXAM[exam.key]?.dataExam}
                          onClick={(e) => {
                            e.preventDefault();
                            switchExam(exam.key);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                            isSelected
                              ? "bg-surface text-primary border border-primary/30 font-bold"
                              : "text-text-main hover:bg-surface/70"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold font-en truncate">
                              {exam.fullTitle}
                            </p>
                            <p className="text-[10px] text-text-muted truncate">
                              {exam.desc}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="text-primary font-bold shrink-0 ms-2">
                              ✓
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                  )}

                  {/* گروه فرانسوی */}
                  {frenchExams.length > 0 && (
                  <div className="space-y-1 pt-1.5 border-t border-card-border">
                    <div className="px-2 py-0.5 text-[11px] font-bold text-text-muted flex items-center gap-1.5">
                      <FlagIcon country="ca" className="w-4 h-2.5 rounded-xs" />
                      <FlagIcon country="fr" className="w-4 h-2.5 rounded-xs" />
                      <span>آزمون‌های فرانسوی</span>
                    </div>
                    {frenchExams.map((exam) => {
                      const isSelected = exam.key === examKey;
                      const hubHref =
                        EXAM_ROOT_HUBS[exam.key] ?? `/practice/${exam.key}`;
                      return (
                        <Link
                          key={exam.key}
                          href={hubHref}
                          data-exam={BRAND_BY_EXAM[exam.key]?.dataExam}
                          onClick={(e) => {
                            e.preventDefault();
                            switchExam(exam.key);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer text-start ${
                            isSelected
                              ? "bg-surface text-primary border border-primary/30 font-bold"
                              : "text-text-main hover:bg-surface/70"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold font-en truncate">
                              {exam.fullTitle}
                            </p>
                            <p className="text-[10px] text-text-muted truncate">
                              {exam.desc}
                            </p>
                          </div>
                          {isSelected && (
                            <span className="text-primary font-bold shrink-0 ms-2">
                              ✓
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                  )}
                </div>
              )}
            </div>
            )
          )}
        </div>

        {/* ۲. وسط: ناوبری تمیز و خوانای ۴ مهارت اصلی */}
        {!isRoot && (
          <div className="hidden md:flex flex-1 min-w-0 justify-center">
            <nav
              aria-label="Skill Navigation"
              className="flex items-center gap-1 h-10 bg-surface/85 p-1 rounded-xl border border-card-border overflow-x-auto no-scrollbar max-w-full min-w-0"
            >
              {SKILL_KEYS.map((s) => {
                const href = `${examHubBase}/${s}`;
                const active =
                  pathname.startsWith(`${examHubBase}/${s}`) ||
                  pathname.startsWith(`/practice/${examKey}/${s}`);
                const meta = getSkillMeta(s, examKey);

                return (
                  <Link
                    key={s}
                    href={href}
                    className={`group h-8 px-3 rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                      active
                        ? "bg-primary text-white shadow-2xs"
                        : "text-text-main hover:bg-card/80"
                    }`}
                    title={`${meta.title} — ${meta.subFa}`}
                  >
                    <span className="text-sm leading-none shrink-0">{meta.icon}</span>
                    <span dir="ltr" className="font-en font-extrabold text-[13px] tracking-tight whitespace-nowrap">
                      {meta.title}
                    </span>
                    <span
                      className={`text-[10px] hidden xl:inline whitespace-nowrap ${
                        active ? "text-white/85" : "text-text-muted"
                      }`}
                    >
                      ({meta.subFa})
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* ۳. چپ: تغییر حالت آزمون، پلنر، ادمین، پروفایل و دارک‌مود */}
        <div className="flex items-center gap-2 shrink-0">
          {!isRoot && !hasUniversalModeBar && (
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

          {/* منوی پروفایل کاربر (پلنر، پنل مدیریت و سهمیه AI داخل منو برای خلوتی هدر) */}
          {currentUser ? (
            <div className="relative" ref={userDropdownRef}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 h-10 px-3 rounded-xl text-xs font-bold transition shrink-0 border bg-surface hover:bg-surface/80 text-text-main border-card-border cursor-pointer"
                title={currentUser.email}
              >
                <span className="w-6 h-6 rounded-full bg-primary text-[11px] text-white flex items-center justify-center font-black uppercase font-en shrink-0">
                  {currentUser.email.charAt(0)}
                </span>
                <span dir="ltr" className="hidden sm:inline max-w-[115px] truncate font-en">
                  {currentUser.name || currentUser.email.split("@")[0]}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" />
              </button>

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

                  <Link
                    href="/dashboard"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-main hover:bg-surface transition"
                  >
                    <span>📊</span>
                    <span>داشبورد داوطلب</span>
                  </Link>

                  <Link
                    href="/onboarding"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-main hover:bg-surface transition"
                  >
                    <span>✨</span>
                    <span>پلنر هوشمند مطالعاتی</span>
                  </Link>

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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
                  title="کارنامه‌های ذخیره‌نشده در حافظه موقت مرورگر شما"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {guestPendingCount} تمرین موقت
                  </span>
                  <span className="sm:hidden">{guestPendingCount}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => openAuthModal("general_convert")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer bg-primary text-white shadow-2xs hover:opacity-95"
              >
                <span>ورود / عضویت</span>
              </button>
            </div>
          )}

          {/* دکمه تغییر تم تاریک/روشن */}
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle theme"
            className="w-9 h-9 rounded-xl bg-surface hover:bg-surface/80 border border-card-border flex items-center justify-center cursor-pointer text-text-main transition shrink-0"
            title={isDarkMode ? "تغییر به تم روشن" : "تغییر به تم تاریک"}
          >
            {isDarkMode ? "☀️" : "🌙"}
          </button>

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

      {/* کشوی موبایل */}
      {!isRoot && mobileMenuOpen && (
        <div className="md:hidden border-t border-card-border bg-card px-4 py-3 space-y-3 shadow-lg">
          <div className="text-[11px] font-bold text-text-muted flex items-center justify-between pb-1 border-b border-card-border">
            <span>مهارت‌های {currentExamMeta.label}</span>
          </div>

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

          <div className="grid grid-cols-2 gap-2">
            {SKILL_KEYS.map((s) => {
              const href = `${examHubBase}/${s}`;
              const active =
                pathname.startsWith(`${examHubBase}/${s}`) ||
                pathname.startsWith(`/practice/${examKey}/${s}`);
              const meta = getSkillMeta(s, examKey);

              return (
                <Link
                  key={s}
                  href={href}
                  className={`p-2.5 rounded-xl transition text-start flex flex-col gap-0.5 border ${
                    active
                      ? "bg-primary text-white border-primary"
                      : "bg-surface text-text-main border-card-border"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">{meta.icon}</span>
                    <span className="font-en font-bold text-xs truncate">
                      {meta.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] ${
                      active ? "text-white/85" : "text-text-muted"
                    }`}
                  >
                    {meta.subFa}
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
          </div>
        </div>
      )}

      <QuotaExceededModal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        quota={quota}
      />
    </header>
  );
}