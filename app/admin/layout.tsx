import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "پنل مدیریت سیستم | LinguaPrep AI",
  description: "پنل مدیریت و راهبری سیستم جهت مدیریت سوالات آزمون‌ها، نظارت بر خزشگر و آمار پلتفرم.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

