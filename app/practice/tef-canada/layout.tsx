import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "TEF Canada Practice Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function TefCanadaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
