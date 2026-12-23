"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  Suspense,
} from "react";
import { usePathname } from "next/navigation";
import ProgressiveAuthModal, { type AuthTriggerReason } from "./auth/ProgressiveAuthModal";
import { syncGuestDataToAccount } from "@/lib/guestSyncService";
import { getSupabaseClient } from "@/lib/supabase";

export type LanguageCode = "en" | "fr";
export type ExamType = "CELPIP" | "PTE Core" | "TCF" | "TEF";
export type ExamSlug = "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
export type PracticeMode = "simulator" | "practice";
export type ExamMode = "practice" | "simulation";

/**
 * Maps any exam key or title strictly to the CSS selector slug
 */
export function toExamSlug(exam: ExamType | string | null | undefined): ExamSlug {
  const norm = String(exam || "").toLowerCase().trim();
  if (norm.includes("pte")) return "pte-core";
  if (norm.includes("celpip")) return "celpip";
  if (norm.includes("tcf")) return "tcf-canada";
  if (norm.includes("tef")) return "tef-canada";
  return "pte-core";
}

export function getExamFromPathname(pathname: string): ExamType | null {
  const lower = pathname.toLowerCase();
  if (lower.includes("/pte-core") || lower.includes("/pte")) return "PTE Core";
  if (lower.includes("/celpip")) return "CELPIP";
  if (lower.includes("/tcf-canada") || lower.includes("/tcf")) return "TCF";
  if (lower.includes("/tef-canada") || lower.includes("/tef")) return "TEF";
  return null;
}

export interface SavedVocabItem {
  id: string;
  text: string;
  translation: string;
  exam: ExamType;
  createdAt: string;
}

export interface SavedShablonItem {
  id: string;
  text: string;
  category: string;
  exam: ExamType;
  createdAt: string;
}

interface PlatformContextType {
  activeLanguage: LanguageCode;
  setActiveLanguage: (lang: LanguageCode) => void;
  activeExam: ExamType;
  setActiveExam: (exam: ExamType) => void;
  examMode: ExamMode;
  setExamMode: (mode: ExamMode) => void;
  practiceMode: PracticeMode;
  setPracticeMode: (mode: PracticeMode) => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  examDate: string;
  setExamDate: (date: string) => void;
  dailyGoalMinutes: number;
  setDailyGoalMinutes: (minutes: number) => void;
  studiedMinutesToday: number;
  addStudiedMinutes: (minutes: number) => void;
  streakDays: number;
  isSettingsModalOpen: boolean;
  setIsSettingsModalOpen: (open: boolean) => void;
  savedVocab: SavedVocabItem[];
  addVocabItem: (text: string, translation?: string) => void;
  removeVocabItem: (id: string) => void;
  savedShablons: SavedShablonItem[];
  addShablonItem: (text: string, category?: string) => void;
  removeShablonItem: (id: string) => void;
  isAuthModalOpen: boolean;
  openAuthModal: (reason?: AuthTriggerReason) => void;
  closeAuthModal: () => void;
  authModalReason: AuthTriggerReason;
  currentExamId: ExamSlug;
  currentExamSlug: ExamSlug;
}

const PlatformContext = createContext<PlatformContextType | undefined>(
  undefined
);

function isFullMockPathname(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return (
    lower.startsWith("/practice/celpip/mocks") ||
    lower.startsWith("/practice/pte-core/mocks") ||
    lower.startsWith("/mock-exam")
  );
}

function RouteThemeSync({
  onExamDetected,
  onMockRouteChanged,
}: {
  onExamDetected: (exam: ExamType) => void;
  onMockRouteChanged: (isMock: boolean) => void;
}) {
  const pathname = usePathname() || "";
  useEffect(() => {
    const detected = getExamFromPathname(pathname);
    if (detected) {
      onExamDetected(detected);
    }
    onMockRouteChanged(isFullMockPathname(pathname));
  }, [pathname, onExamDetected, onMockRouteChanged]);

  return null;
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [activeLanguage, setActiveLanguageState] = useState<LanguageCode>("en");
  const [activeExam, setActiveExamState] = useState<ExamType>(() => {
    if (typeof window !== "undefined") {
      const detected = getExamFromPathname(window.location.pathname);
      if (detected) return detected;
    }
    return "PTE Core";
  });
  const [examMode, setExamModeState] = useState<ExamMode>("practice");
  const [practiceMode, setPracticeModeState] = useState<PracticeMode>("practice");
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isMockRoute, setIsMockRoute] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return isFullMockPathname(window.location.pathname);
    }
    return false;
  });
  const [examDate, setExamDateState] = useState<string>("");
  const [dailyGoalMinutes, setDailyGoalMinutesState] = useState<number>(60);
  const [studiedMinutesToday, setStudiedMinutesToday] = useState<number>(15);
  const [streakDays] = useState<number>(7);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<AuthTriggerReason>("save_report");

  const handleExamDetected = useCallback((detected: ExamType) => {
    setActiveExamState((prev) => (prev !== detected ? detected : prev));
  }, []);

  const currentExamSlug = useMemo<ExamSlug>(() => {
    return toExamSlug(activeExam);
  }, [activeExam]);

  const currentExamId = currentExamSlug;

  // Client-side dynamic exam resolution on mount and event listeners
  useEffect(() => {
    function syncThemeExam() {
      if (typeof window !== "undefined") {
        const lower = window.location.pathname.toLowerCase();
        let detected: ExamType | null = null;
        if (lower.includes("/pte") || lower.includes("pte-core")) detected = "PTE Core";
        else if (lower.includes("/celpip")) detected = "CELPIP";
        else if (lower.includes("/tcf") || lower.includes("tcf-canada")) detected = "TCF";
        else if (lower.includes("/tef") || lower.includes("tef-canada")) detected = "TEF";

        if (detected && detected !== activeExam) {
          setActiveExamState(detected);
        }
      }
    }

    syncThemeExam();
    window.addEventListener("popstate", syncThemeExam);
    return () => window.removeEventListener("popstate", syncThemeExam);
  }, [activeExam]);

  // Bind data-exam, data-mode, and dark mode class to documentElement & body for global theme cascade
  useEffect(() => {
    if (typeof document !== "undefined") {
      const resolvedMode =
        practiceMode === "simulator" || examMode === "simulation"
          ? "simulator"
          : "practice";
      document.documentElement.setAttribute("data-exam", currentExamSlug);
      document.body.setAttribute("data-exam", currentExamSlug);
      document.documentElement.setAttribute("data-mode", resolvedMode);
      document.body.setAttribute("data-mode", resolvedMode);
      // Lock light theme strictly in Full Mock Exam routes only (Task Simulator allows night mode)
      const effectiveDark = isMockRoute ? false : isDarkMode;
      if (mounted) {
        if (effectiveDark) {
          document.documentElement.classList.add("dark");
          document.body.classList.add("dark");
          document.documentElement.style.colorScheme = "dark";
        } else {
          document.documentElement.classList.remove("dark");
          document.body.classList.remove("dark");
          document.documentElement.style.colorScheme = "light";
        }
      }
    }
  }, [currentExamSlug, isDarkMode, isMockRoute, practiceMode, examMode, mounted]);

  const openAuthModal = useCallback((reason: AuthTriggerReason = "save_report") => {
    setAuthModalReason(reason);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  // Listen for Supabase sign-in to hydrate guest activity automatically
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    try {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (session?.user && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
          syncGuestDataToAccount(session.user.id, session.access_token);
        }
      });
      return () => {
        subscription.unsubscribe();
      };
    } catch {}
  }, []);
  const [savedVocab, setSavedVocab] = useState<SavedVocabItem[]>([
    {
      id: "default-vocab-1",
      text: "malfunctioning",
      translation: "دچار نقص فنی / از کار افتاده",
      exam: "CELPIP",
      createdAt: "Today",
    },
    {
      id: "default-vocab-2",
      text: "uninhabitable",
      translation: "غیرقابل سکونت",
      exam: "CELPIP",
      createdAt: "Today",
    },
  ]);
  const [savedShablons, setSavedShablons] = useState<SavedShablonItem[]>([
    {
      id: "default-shablon-1",
      text: "I am writing to formally bring to your urgent attention an ongoing issue regarding...",
      category: "Opening (CLB 9+)",
      exam: "CELPIP",
      createdAt: "Preset",
    },
    {
      id: "default-shablon-2",
      text: "Despite my repeated attempts to resolve this matter through the front desk, no concrete action has been taken so far.",
      category: "Body / Escalation",
      exam: "CELPIP",
      createdAt: "Preset",
    },
  ]);

  useEffect(() => {
    try {
      const storedLang = localStorage.getItem(
        "lang_active_language"
      ) as LanguageCode;
      const storedExam = localStorage.getItem("lang_active_exam") as ExamType;

      if (
        storedExam &&
        ["CELPIP", "PTE Core", "TCF", "TEF"].includes(storedExam)
      ) {
        setActiveExamState(storedExam);
        const derivedLang: LanguageCode =
          storedExam === "TCF" || storedExam === "TEF" ? "fr" : "en";
        setActiveLanguageState(
          storedLang === "en" || storedLang === "fr" ? storedLang : derivedLang
        );
      } else if (storedLang === "fr") {
        setActiveLanguageState("fr");
        setActiveExamState("TCF");
      } else if (storedLang === "en") {
        setActiveLanguageState("en");
        setActiveExamState("CELPIP");
      }

      const storedDark = localStorage.getItem("lang_dark_mode");
      if (storedDark === "true") {
        setIsDarkMode(true);
      } else if (storedDark === "false") {
        setIsDarkMode(false);
      }

      const storedExamMode = localStorage.getItem("lang_exam_mode") as ExamMode | null;
      if (storedExamMode === "simulation" || storedExamMode === "practice") {
        setExamModeState(storedExamMode);
        setPracticeModeState(storedExamMode === "simulation" ? "simulator" : "practice");
      } else {
        const storedMode = localStorage.getItem("lang_practice_mode");
        if (storedMode === "simulator" || storedMode === "practice") {
          setPracticeModeState(storedMode);
          setExamModeState(storedMode === "simulator" ? "simulation" : "practice");
        }
      }

      const storedDate = localStorage.getItem("lang_exam_date");
      if (storedDate) {
        setExamDateState(storedDate);
      } else {
        const d = new Date();
        d.setDate(d.getDate() + 45);
        setExamDateState(d.toISOString().split("T")[0]);
      }

      const storedGoal = localStorage.getItem("lang_daily_goal");
      if (storedGoal) {
        const parsed = parseInt(storedGoal, 10);
        if (!isNaN(parsed) && parsed > 0) setDailyGoalMinutesState(parsed);
      }

      const storedStudied = localStorage.getItem("lang_studied_today");
      if (storedStudied) {
        const parsed = parseInt(storedStudied, 10);
        if (!isNaN(parsed) && parsed >= 0) setStudiedMinutesToday(parsed);
      }

      const storedVocab = localStorage.getItem("lang_saved_vocab");
      if (storedVocab) {
        setSavedVocab(JSON.parse(storedVocab));
      }

      const storedShablons = localStorage.getItem("lang_saved_shablons");
      if (storedShablons) {
        setSavedShablons(JSON.parse(storedShablons));
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setMounted(true);
    }
  }, []);

  const setActiveLanguage = useCallback((lang: LanguageCode) => {
    setActiveLanguageState(lang);
    setActiveExamState((prevExam) => {
      const nextExam: ExamType =
        lang === "fr"
          ? prevExam === "TCF" || prevExam === "TEF"
            ? prevExam
            : "TCF"
          : prevExam === "CELPIP" || prevExam === "PTE Core"
            ? prevExam
            : "CELPIP";
      try {
        localStorage.setItem("lang_active_language", lang);
        localStorage.setItem("lang_active_exam", nextExam);
        localStorage.setItem(
          "activeExam",
          nextExam === "PTE Core" ? "pte" : nextExam.toLowerCase()
        );
      } catch {}
      return nextExam;
    });
  }, []);

  const setActiveExam = useCallback((exam: ExamType) => {
    const derivedLang: LanguageCode =
      exam === "TCF" || exam === "TEF" ? "fr" : "en";
    setActiveExamState(exam);
    setActiveLanguageState(derivedLang);
    try {
      localStorage.setItem("lang_active_exam", exam);
      localStorage.setItem("lang_active_language", derivedLang);
      localStorage.setItem(
        "activeExam",
        exam === "PTE Core" ? "pte" : exam.toLowerCase()
      );
    } catch {}
  }, []);

  const setExamMode = useCallback((mode: ExamMode) => {
    setExamModeState(mode);
    const pm: PracticeMode = mode === "simulation" ? "simulator" : "practice";
    setPracticeModeState(pm);
    try {
      localStorage.setItem("lang_exam_mode", mode);
      localStorage.setItem("lang_practice_mode", pm);
    } catch {}
  }, []);

  const setPracticeMode = useCallback((mode: PracticeMode) => {
    setPracticeModeState(mode);
    const em: ExamMode = mode === "simulator" ? "simulation" : "practice";
    setExamModeState(em);
    try {
      localStorage.setItem("lang_practice_mode", mode);
      localStorage.setItem("lang_exam_mode", em);
    } catch {}
  }, []);

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lang_dark_mode", String(next));
      } catch {}
      return next;
    });
  };

  const setExamDate = (date: string) => {
    setExamDateState(date);
    try {
      localStorage.setItem("lang_exam_date", date);
    } catch {}
  };

  const setDailyGoalMinutes = (minutes: number) => {
    const clamped = Math.max(5, Math.min(480, minutes));
    setDailyGoalMinutesState(clamped);
    try {
      localStorage.setItem("lang_daily_goal", String(clamped));
    } catch {}
  };

  const addStudiedMinutes = (minutes: number) => {
    setStudiedMinutesToday((prev) => {
      const next = prev + minutes;
      try {
        localStorage.setItem("lang_studied_today", String(next));
      } catch {}
      return next;
    });
  };

  const addVocabItem = (text: string, translation = "ترجمه ذخیره شده") => {
    const clean = text.trim();
    if (!clean) return;
    setSavedVocab((prev) => {
      if (prev.some((v) => v.text.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const next: SavedVocabItem[] = [
        {
          id: `vocab-${Date.now()}`,
          text: clean,
          translation,
          exam: activeExam,
          createdAt: new Date().toLocaleDateString(),
        },
        ...prev,
      ];
      try {
        localStorage.setItem("lang_saved_vocab", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const removeVocabItem = (id: string) => {
    setSavedVocab((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem("lang_saved_vocab", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const addShablonItem = (text: string, category = "Saved Phrase") => {
    const clean = text.trim();
    if (!clean) return;
    setSavedShablons((prev) => {
      if (prev.some((s) => s.text.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      const next: SavedShablonItem[] = [
        {
          id: `shablon-${Date.now()}`,
          text: clean,
          category,
          exam: activeExam,
          createdAt: new Date().toLocaleDateString(),
        },
        ...prev,
      ];
      try {
        localStorage.setItem("lang_saved_shablons", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const removeShablonItem = (id: string) => {
    setSavedShablons((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem("lang_saved_shablons", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  return (
    <PlatformContext.Provider
      value={{
        activeLanguage,
        setActiveLanguage,
        activeExam,
        setActiveExam,
        examMode,
        setExamMode,
        practiceMode,
        setPracticeMode,
        isDarkMode,
        toggleDarkMode,
        examDate,
        setExamDate,
        dailyGoalMinutes,
        setDailyGoalMinutes,
        studiedMinutesToday,
        addStudiedMinutes,
        streakDays,
        isSettingsModalOpen,
        setIsSettingsModalOpen,
        savedVocab,
        addVocabItem,
        removeVocabItem,
        savedShablons,
        addShablonItem,
        removeShablonItem,
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
        authModalReason,
        currentExamId,
        currentExamSlug,
      }}
    >
      <div
        suppressHydrationWarning
        data-exam={currentExamSlug}
        className={
          mounted && !isMockRoute && isDarkMode
            ? "dark min-h-screen bg-background text-foreground transition-colors"
            : "min-h-screen bg-background text-foreground transition-colors"
        }
      >
        <Suspense fallback={null}>
          <RouteThemeSync
            onExamDetected={handleExamDetected}
            onMockRouteChanged={setIsMockRoute}
          />
        </Suspense>
        {children}
        {mounted && (
          <ProgressiveAuthModal
            isOpen={isAuthModalOpen}
            onClose={closeAuthModal}
            triggerReason={authModalReason}
          />
        )}
      </div>
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error("usePlatform must be used within a PlatformProvider");
  }
  return ctx;
}
