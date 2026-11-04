import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PTE Practice Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

