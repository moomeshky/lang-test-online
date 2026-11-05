"use client";

import React from "react";

export interface AutoGridProps extends React.HTMLAttributes<HTMLDivElement> {
  minItemWidth?: string;
  gap?: "1" | "1.5" | "2" | "2.5" | "3" | "3.5" | "4" | "5" | "6" | string;
  children: React.ReactNode;
  className?: string;
  as?: React.ElementType;
}

const GAP_MAP: Record<string, string> = {
  "1": "0.25rem",
  "1.5": "0.375rem",
  "2": "0.5rem",
  "2.5": "0.625rem",
  "3": "0.75rem",
  "3.5": "0.875rem",
  "4": "1rem",
  "5": "1.25rem",
  "6": "1.5rem",
};

/**
 * AutoGrid: Modern CSS Grid primitive using repeat(auto-fit, minmax(min(100%, minItemWidth), 1fr)).
 * Automatically calculates dynamic column distribution without requiring rigid media queries.
 */
export default function AutoGrid({
  minItemWidth = "260px",
  gap = "3",
  children,
  className = "",
  as: Component = "div",
  style,
  ...props
}: AutoGridProps) {
  const resolvedGap = GAP_MAP[gap] || (gap.includes("px") || gap.includes("rem") ? gap : `${gap}px`);

  return (
    <Component
      className={`w-full grid ${className}`}
      style={{
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minItemWidth}), 1fr))`,
        gap: resolvedGap,
        ...style,
      }}
      {...props}
    >
      {children}
    </Component>
  );
}

