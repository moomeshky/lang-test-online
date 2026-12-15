"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function SiteFooter() {
  const pathname = usePathname() || "";

  // Keep active full-screen mock exam runner distraction-free
  if (/^\/practice\/celpip\/mocks\/[^/]+/.test(pathname)) {
    return null;
  }

  return (
    <footer
      dir="rtl"
      className="mt-16 border-t border-card-border bg-card/90 text-text-muted transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center font-black font-en shadow-xs group-hover:scale-105 transition-transform">
                L
              </div>
              <div className="flex flex-col leading-tight">
                <span className="font-en font-black text-base text-text-main tracking-tight">
                  LinguaPrep AI
                </span>
                <span className="text-[11px] text-text-muted">
                  شبیه‌ساز هوشمند آزمون‌های مهاجرتی
                </span>
              </div>
            </Link>
            <p className="text-xs leading-relaxed text-text-muted">
              پلتفرم جامع تمرین، شبیه‌سازی رسمی و ارزیابی هوشمند هوش مصنوعی برای آزمون‌های
              بین‌المللی مهاجرت به کانادا (CELPIP، PTE Core، TCF و TEF).
            </p>
          </div>

          {/* Supported Exams */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              آزمون‌های پشتیبانی‌شده
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/practice/celpip" className="hover:text-primary transition font-en font-semibold">
                  CELPIP General
                </Link>
              </li>
              <li>
                <Link href="/practice/pte-core" className="hover:text-primary transition font-en font-semibold">
                  PTE Core
                </Link>
              </li>
              <li>
                <Link href="/practice/tcf-canada" className="hover:text-primary transition font-en font-semibold">
                  TCF Canada
                </Link>
              </li>
              <li>
                <Link href="/practice/tef-canada" className="hover:text-primary transition font-en font-semibold">
                  TEF Canada
                </Link>
              </li>
            </ul>
          </div>

          {/* CELPIP Quick Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              دسترسی سریع CELPIP
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/practice/celpip/listening" className="hover:text-primary transition">
                  Listening — مهارت شنیداری (۶ بخش)
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/reading" className="hover:text-primary transition">
                  Reading — درک مطلب (۴ بخش)
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/writing" className="hover:text-primary transition">
                  Writing — نگارش (۲ تسک)
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/speaking" className="hover:text-primary transition">
                  Speaking — مکالمه (۸ تسک)
                </Link>
              </li>
              <li>
                <Link href="/practice/celpip/mocks" className="hover:text-rose-700 dark:hover:text-rose-400 font-bold transition">
                  🎯 ۲۸ آزمون کامل ماک (۱ تا ۲۸)
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform Tools */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-text-main uppercase tracking-wider">
              ابزارهای یادگیری
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/dashboard" className="hover:text-primary transition">
                  داشبورد و پیگیری پیشرفت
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
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Disclaimer Bar */}
        <div className="mt-8 pt-6 border-t border-card-border flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-text-muted">
          <p>
            © {new Date().getFullYear()} <span className="font-en font-bold text-text-main">LinguaPrep AI</span> — تمامی حقوق محفوظ است.
          </p>
          <p className="text-center sm:text-end opacity-80">
            طراحی‌شده برای آمادگی استاندارد آزمون‌های زبان کانادا (IRCC)
          </p>
        </div>
      </div>
    </footer>
  );
}
