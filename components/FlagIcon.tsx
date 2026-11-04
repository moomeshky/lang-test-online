import React from "react";

export type CountryCode = "gb" | "ca" | "fr" | "es" | "de" | "ir";

interface FlagIconProps {
  country: CountryCode;
  className?: string;
  width?: number | string;
  height?: number | string;
}

export function FlagIcon({
  country,
  className = "w-5 h-3.5 rounded-xs shadow-2xs object-cover shrink-0",
  width,
  height,
}: FlagIconProps) {
  switch (country) {
    case "gb":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of the United Kingdom"
        >
          <path fill="#012169" d="M0 0h640v480H0z" />
          <path
            fill="#fff"
            d="m75 0 245 184L565 0h75v56L436 240l204 184v56h-75L320 296 75 480H0v-56l204-184L0 56V0z"
          />
          <path
            fill="#C8102E"
            d="m424 288 216 162v30h-40L384 318zm176-288L384 162v-30L560 0zm-384 30L0 450v30h40l216-162zm-40 132L0 30V0l216 162z"
          />
          <path fill="#fff" d="M250 0h140v480H250zM0 170h640v140H0z" />
          <path fill="#C8102E" d="M276 0h88v480h-88zM0 196h640v88H0z" />
        </svg>
      );

    case "ca":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of Canada"
        >
          <path fill="#d80027" d="M0 0h640v480H0z" />
          <path fill="#fff" d="M160 0h320v480H160z" />
          <path
            fill="#d80027"
            d="m320 72 16.5 45.4 39.8-13.6-11.4 39.5 42 12.6-32.6 28.5 22.8 34.6-43.1-4.7-6 40.7-28-30.8v75.4h-10v-75.4l-28 30.8-6-40.7-43.1 4.7 22.8-34.6-32.6-28.5 42-12.6-11.4-39.5 39.8 13.6z"
          />
        </svg>
      );

    case "fr":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of France"
        >
          <g fillRule="evenodd">
            <path fill="#fff" d="M0 0h640v480H0z" />
            <path fill="#002654" d="M0 0h213.3v480H0z" />
            <path fill="#ce1126" d="M426.7 0H640v480H426.7z" />
          </g>
        </svg>
      );

    case "es":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of Spain"
        >
          <path fill="#c60b1e" d="M0 0h640v480H0z" />
          <path fill="#ffc400" d="M0 120h640v240H0z" />
        </svg>
      );

    case "de":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of Germany"
        >
          <path fill="#ffce00" d="M0 320h640v160H0z" />
          <path fill="#000" d="M0 0h640v160H0z" />
          <path fill="#d00" d="M0 160h640v160H0z" />
        </svg>
      );

    case "ir":
      return (
        <svg
          className={className}
          width={width}
          height={height}
          viewBox="0 0 640 480"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Flag of Iran"
        >
          <path fill="#239f40" d="M0 0h640v160H0z" />
          <path fill="#fff" d="M0 160h640v160H0z" />
          <path fill="#da0000" d="M0 320h640v160H0z" />
          {/* Stylized Emblem in Center */}
          <circle cx="320" cy="240" r="28" fill="#da0000" />
          <circle cx="320" cy="240" r="20" fill="#fff" />
          <path
            fill="#da0000"
            d="M316 218h8v44h-8zm-16 10c0 12 7 20 20 20s20-8 20-20c-5 12-15 14-20 14s-15-2-20-14z"
          />
        </svg>
      );
  }
}

/**
 * Flag pair badge component for exams:
 * - CELPIP & PTE: UK + Canada
 * - TCF & TEF: France + Canada
 */
export function ExamFlagBadge({
  exam,
  size = "md",
  className = "",
}: {
  exam: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const norm = exam.toLowerCase();

  const flagDimensions =
    size === "xs"
      ? "w-3.5 h-2 rounded-xs"
      : size === "sm"
        ? "w-4 h-2.5 rounded-xs"
        : size === "lg"
          ? "w-6 h-4 rounded-xs"
          : "w-5 h-3.5 rounded-xs";

  if (norm.includes("celpip") || norm.includes("pte")) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded-md border border-white/10 shrink-0 ${className}`}
      >
        <FlagIcon country="gb" className={flagDimensions} />
        <FlagIcon country="ca" className={flagDimensions} />
      </span>
    );
  }

  if (norm.includes("tcf") || norm.includes("tef")) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center gap-1 bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded-md border border-white/10 shrink-0 ${className}`}
      >
        <FlagIcon country="fr" className={flagDimensions} />
        <FlagIcon country="ca" className={flagDimensions} />
      </span>
    );
  }

  if (norm === "es" || norm.includes("dele") || norm.includes("siele")) {
    return (
      <span
        dir="ltr"
        className={`inline-flex items-center bg-black/10 dark:bg-white/10 px-1 py-0.5 rounded-md border border-white/10 shrink-0 ${className}`}
      >
        <FlagIcon country="es" className={flagDimensions} />
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className={`inline-flex items-center bg-black/10 dark:bg-white/10 px-1 py-0.5 rounded-md border border-white/10 shrink-0 ${className}`}
    >
      <FlagIcon country="de" className={flagDimensions} />
    </span>
  );
}
