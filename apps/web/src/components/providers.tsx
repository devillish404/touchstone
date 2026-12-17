"use client";

import { MotionProvider } from "@touchstone/ui/components/motion-provider";
import { Toaster } from "@touchstone/ui/components/sonner";

import { ThemeProvider } from "./theme-provider";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
      <MotionProvider>
        {children}
        <Toaster richColors />
      </MotionProvider>
    </ThemeProvider>
  );
}
