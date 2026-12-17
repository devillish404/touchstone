import type { Metadata } from "next";
import { Fraunces, Geist_Mono, Inter } from "next/font/google";

import "../index.css";
import Header from "@/components/header";
import Providers from "@/components/providers";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Touchstone: every answer, tested against the touchstone",
    template: "%s · Touchstone",
  },
  description:
    "Touchstone marks handwritten pre-board answer sheets step by step against the teacher's locked rubric, quotes the line that earned each mark, and asks the teacher only when it's unsure.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${fraunces.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          <div className="flex min-h-svh flex-col">
            <Header />
            <main className="flex-1">{children}</main>
            <footer className="border-t">
              <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
                <p>Touchstone · built for Winter Hacks (WeMakeDevs × AWS)</p>
                <p>The model reads and suggests. The locked rubric and our code decide.</p>
              </div>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
