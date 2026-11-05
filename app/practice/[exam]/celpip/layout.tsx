import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CELPIP Practice Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CelpipLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
