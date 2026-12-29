import React from "react";

export interface BrandLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Official CLBTrack brand emblem:
 * Symmetric curved upward progress tracks in deep slate navy (#0F172A, white in dark mode)
 * and Canadian crimson (#E11D48) converging beneath a minimal crimson maple leaf at the peak.
 */
export default function BrandLogoMark({
  size = 36,
  className = "",
}: BrandLogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left curved track ribbon — Deep Slate Navy (high-contrast pearl in dark mode) */}
      <path
        d="M11 54C16.5 40.5 23.8 31.4 30.8 26.8C27.2 34.4 23.4 43.2 21.4 54H11Z"
        className="fill-[#0F172A] dark:fill-slate-100"
      />
      <path
        d="M23.5 54C25.8 44.8 29.2 37.2 32 32.2C30.4 38.8 29 45.8 28.4 54H23.5Z"
        className="fill-[#0F172A]/80 dark:fill-slate-300/85"
      />

      {/* Right curved track ribbon — Canadian Crimson */}
      <path
        d="M53 54C47.5 40.5 40.2 31.4 33.2 26.8C36.8 34.4 40.6 43.2 42.6 54H53Z"
        fill="#E11D48"
      />
      <path
        d="M40.5 54C38.2 44.8 34.8 37.2 32 32.2C33.6 38.8 35 45.8 35.6 54H40.5Z"
        fill="#FB7185"
        fillOpacity="0.9"
      />

      {/* Minimal Canadian Maple Leaf at the converging peak */}
      <path
        d="M32 6L34.3 12.1L38.2 10.6L36.9 15.2L41.8 14.4L39.2 18.4L41.5 20.1L35.4 21.4L35.9 24.1L32.9 22.8V26.4H31.1V22.8L28.1 24.1L28.6 21.4L22.5 20.1L24.8 18.4L22.2 14.4L27.1 15.2L25.8 10.6L29.7 12.1L32 6Z"
        fill="#E11D48"
      />
    </svg>
  );
}
