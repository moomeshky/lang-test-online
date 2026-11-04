"use client";

import React, { useState } from "react";
import ExamGuideModal from "@/components/common/ExamGuideModal";

export interface PteMockBannerProps {
  className?: string;
  title?: string;
  badge?: string;
  subtitle?: string;
  onOpenHelp?: () => void;
}

export default function PteMockBanner({
  className = "",
  title = "آزمون ماک PTE Core",
  badge = "شبیه‌ساز رسمی",
  subtitle = "محیط استاندارد با زمان‌بندی پیوسته و پخش تک‌باره صدا",
  onOpenHelp,
}: PteMockBannerProps) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const handleHelpClick = () => {
    if (onOpenHelp) {
      onOpenHelp();
    } else {
      setIsHelpOpen(true);
    }
  };

  return (
    <>
      <div
        className={`bg-[#0e5c6a] text-white px-4 py-2.5 rounded-lg flex items-center justify-between shadow-sm select-none ${className}`}
        dir="rtl"
      >
        {/* بخش راست: عنوان و نشان وضعیت */}
        <div className="flex items-center gap-3">
          <h1 className="text-base font-bold">{title}</h1>
          <span className="bg-[#a7f3d0] text-[#064e3b] text-xs font-semibold px-2 py-0.5 rounded-full">
            {badge}
          </span>
        </div>

        {/* بخش چپ: توضیح مختصر + دکمه ساختار آزمون */}
        <div className="flex items-center gap-3">
          <p className="text-xs text-teal-100 hidden md:block">
            {subtitle}
          </p>

          {/* دکمه راهنمای روند و ساختار آزمون */}
          <button
            type="button"
            onClick={handleHelpClick}
            className="flex items-center gap-1.5 text-xs bg-teal-800/80 hover:bg-teal-700 text-teal-100 border border-teal-500/30 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>راهنما و ساختار آزمون</span>
          </button>
        </div>
      </div>

      <ExamGuideModal
        examKey="pte-core"
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        trigger={null}
      />
    </>
  );
}
