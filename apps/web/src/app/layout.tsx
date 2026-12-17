import type { Metadata, Viewport } from "next";
import { Gloock, Kalam, Martian_Mono, Mukta } from "next/font/google";

import "../index.css";
import Providers from "@/components/providers";

const gloock = Gloock({ variable: "--font-gloock", weight: "400", subsets: ["latin"] });
const mukta = Mukta({
  variable: "--font-mukta",
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin", "devanagari"],
});
const kalam = Kalam({ variable: "--font-kalam", weight: ["300", "400", "700"], subsets: ["latin", "devanagari"] });
const martian = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Touchstone: every mark, with its proof", template: "%s · Touchstone" },
  description:
    "Touchstone marks handwritten answer sheets step by step against the rubric a teacher locks. Every mark quotes the student's own line.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${gloock.variable} ${mukta.variable} ${kalam.variable} ${martian.variable}`}
    >
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f0e5" },
    { media: "(prefers-color-scheme: dark)", color: "#14161b" },
  ],
};
