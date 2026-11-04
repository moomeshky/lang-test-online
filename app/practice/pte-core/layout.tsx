import type { Metadata } from "next";
import PteCoreLayoutClient from "@/components/practice/PteCoreLayoutClient";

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
  return <PteCoreLayoutClient>{children}</PteCoreLayoutClient>;
}
