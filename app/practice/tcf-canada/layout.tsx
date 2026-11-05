import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "TCF Canada Practice Platform",
  robots: {
    index: false,
    follow: false,
  },
};

export default function TcfCanadaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
