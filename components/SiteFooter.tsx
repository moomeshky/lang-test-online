"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getVisibleExamConfigs } from "@/lib/examConfig";
import BrandLogoMark from "@/components/BrandLogoMark";

export default function SiteFooter() {
  const pathname = usePathname() || "";
  const visibleExams = getVisibleExamConfigs();
  const hasTcfVisible = visibleExams.some(
    (e) => e.slug === "tcf-canada" || e.key === "tcf"
  );

  if (
    /^\/practice\/celpip\/mocks\/[^/]+/.test(pathname) ||
    /^\/mock\/[^/]+\/[^/]+$/.test(pathname)
  ) {
    return null;
  }

  return (
    <footer
      dir="rtl"
      className="w-full mt-10 border-t border-white/80 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/75 backdrop-blur-md text-text-muted transition-colors shadow-[0_-6px_24px_-16px_rgba(15,23,42,0.08)]"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-3.5 text-start">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <BrandLogoMark
                size={36}
                className="shrink-0 group-hover:scale-105 transition-transform"
              />
              <div className="flex flex-col leading-tight">
                <span dir="ltr" className="font-en font-black text-base text-text-main tracking-tight">
                  CLBTrack
                </span>
                <span className="text-[11px] text-text-muted">
                  همراه هوشمند آزمون‌های زبان کانادا
                </span>
              </div>
            </Link>
            <p className="text-xs leading-relaxed text-text-muted max-w-sm">
              پلتفرم جامع تمرین، شبیه‌سازی رسمی و ارزیابی هوشمند هوش مصنوعی برای آزمون‌های
              بین‌المللی زبان (
              {visibleExams.map((e, idx) => (
                <React.Fragment key={e.slug}>
                  {idx > 0 && " و "}
                  <bdi dir="ltr" className="font-en font-semibold text-text-main">
                    {e.fullTitle}
                  </bdi>
                </React.Fragment>
              ))}
              ).
            </p>

            {/* Social Links */}
            <div className="flex items-center gap-2 pt-0.5 flex-wrap">
              <a
                href="https://instagram.com/clbtrack"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram @clbtrack"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 transition"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
                <span dir="ltr" className="font-en">@clbtrack</span>
              </a>

              <a
                href="https://t.me/clbtrack"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram @clbtrack"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 transition"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m22 2-7 20-4-9-9-4Z" />
                  <path d="M22 2 11 13" />
                </svg>
                <span dir="ltr" className="font-en">@clbtrack</span>
              </a>
            </div>
          </div>

          {/* Supported Exams */}
          <div className="lg:col-span-2 space-y-3 text-start">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              آزمون‌های فعال
            </h3>
            <ul className="space-y-2.5 text-xs">
              {visibleExams.map((exam) => (
                <li key={exam.slug}>
                  <Link
                    href={exam.hubHref}
                    dir="ltr"
                    className="inline-block hover:text-primary transition font-en font-semibold"
                  >
                    {exam.fullTitle}
                  </Link>
                </li>
              ))}
              {!hasTcfVisible && (
                <li>
                  <Link
                    href="/practice/tcf-canada"
                    className="inline-flex items-center gap-1.5 hover:text-blue-600 dark:hover:text-blue-400 transition"
                  >
                    <bdi dir="ltr" className="font-en font-semibold">
                      TCF Canada
                    </bdi>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/25">
                      به‌زودی
                    </span>
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* CELPIP Quick Links */}
          <div className="lg:col-span-3 space-y-3 text-start">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              دسترسی سریع <bdi dir="ltr" className="font-en">CELPIP</bdi>
            </h3>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/practice/celpip/listening" className="hover:text-primary transition font-en font-semibold">
                  <bdi dir="ltr">Listening (6)</bdi>
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/reading" className="hover:text-primary transition font-en font-semibold">
                  <bdi dir="ltr">Reading (4)</bdi>
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/writing" className="hover:text-primary transition font-en font-semibold">
                  <bdi dir="ltr">Writing (2)</bdi>
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/speaking" className="hover:text-primary transition font-en font-semibold">
                  <bdi dir="ltr">Speaking (8)</bdi>
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/mocks" className="hover:text-rose-700 dark:hover:text-rose-400 font-bold transition">
                  ۲۸ آزمون کامل ماک
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform Tools */}
          <div className="lg:col-span-3 space-y-3 text-start">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              ابزارهای یادگیری
            </h3>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link href="/dashboard" className="hover:text-primary transition">
                  داشبورد و پیگیری پیشرفت
                </Link>
              </li>
              <li>
                <Link href="/vocabulary" className="hover:text-primary transition font-semibold">
                  بانک لغات و فلش‌کارت
                </Link>
              </li>
              <li>
                <Link href="/onboarding" className="hover:text-primary transition">
                  پلنر هوشمند مطالعاتی
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/mocks" className="hover:text-primary transition">
                  شبیه‌ساز رسمی ۱۶۰ دقیقه‌ای
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-primary transition font-semibold">
                  تعرفه‌ها و اشتراک
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Disclaimer Bar */}
        <div className="mt-10 pt-6 border-t border-card-border flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11px] text-text-muted text-center sm:text-start">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 shrink-0">
            <p>
              © 2026 <bdi dir="ltr" className="font-en font-bold text-text-main">CLBTrack</bdi> — تمامی حقوق محفوظ است.
            </p>
            <span className="opacity-40" aria-hidden="true">•</span>
            <Link href="/pricing" className="hover:text-primary transition">
              تعرفه‌ها
            </Link>
            <Link href="/privacy" className="hover:text-primary transition">
              حریم خصوصی
            </Link>
            <Link href="/terms" className="hover:text-primary transition">
              قوانین استفاده
            </Link>
          </div>
          <p className="opacity-80 leading-relaxed">
            <bdi dir="ltr" className="font-en font-semibold">CLBTrack</bdi> یک پلتفرم مستقل آموزشی است و وابستگی به{" "}
            <bdi dir="ltr" className="font-en">Paragon Testing Enterprises</bdi>،{" "}
            <bdi dir="ltr" className="font-en">Pearson</bdi> یا{" "}
            <bdi dir="ltr" className="font-en">FEI</bdi> ندارد.
          </p>
        </div>
      </div>
    </footer>
  );
}
