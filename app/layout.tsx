import type { Metadata } from "next";
import { Suspense } from "react";
import { Vazirmatn, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PlatformProvider } from "@/components/PlatformContext";
import ClientLayoutWrapper from "@/components/ClientLayoutWrapper";
import TopNav from "@/components/TopNav";
import SelectionToolbar from "@/components/SelectionToolbar";
import SiteFooter from "@/components/SiteFooter";

const vazir = Vazirmatn({
  subsets: ["arabic"],
  variable: "--font-vazir",
  weight: ["300", "400", "500", "600", "700"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.clbtrack.com"),
  title: "CLBTrack — Your Canadian Language Test Companion",
  description:
    "CLBTrack — Your Canadian Language Test Companion. Bilingual (English + Persian) AI-powered CELPIP General, PTE Core & TCF Canada exam simulator and CLB 9+ prep platform.",
  openGraph: {
    title: "CLBTrack — Your Canadian Language Test Companion",
    description:
      "Bilingual (English + Persian) AI-powered CELPIP General, PTE Core & TCF Canada exam simulator and CLB 9+ prep platform.",
    url: "https://www.clbtrack.com",
    siteName: "CLBTrack",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "CLBTrack — Your Canadian Language Test Companion",
    description:
      "Bilingual (English + Persian) AI-powered CELPIP General, PTE Core & TCF Canada exam simulator and CLB 9+ prep platform.",
  },
  robots: {
    index: false,
    follow: false,
  },
};

const themeInitScript = `(function(){try{var d=localStorage.getItem("lang_dark_mode");if(d==="true"){document.documentElement.classList.add("dark");}else if(d==="false"){document.documentElement.classList.remove("dark");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fa"
      dir="rtl"
      suppressHydrationWarning
      className={`${vazir.variable} ${jakarta.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen w-full flex flex-col bg-background text-foreground font-sans selection:bg-primary selection:text-white overflow-x-hidden">
        <PlatformProvider>
          <Suspense fallback={<div className="h-16 bg-[var(--theme-primary)]" />}>
            <TopNav />
          </Suspense>
          <SelectionToolbar />
          <div className="flex-1 flex flex-col">
            <ClientLayoutWrapper>{children}</ClientLayoutWrapper>
          </div>
          <Suspense fallback={null}>
            <SiteFooter />
          </Suspense>
        </PlatformProvider>
      </body>
    </html>
  );
}
