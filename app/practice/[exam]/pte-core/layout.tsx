import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PTE Practice Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function PteCoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
