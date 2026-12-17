import { Badge } from "@touchstone/ui/components/badge";
import Link from "next/link";

import { data } from "@/lib/data";

import { Logo } from "./logo";
import { ModeToggle } from "./mode-toggle";

export default function Header() {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label="Touchstone home">
          <Logo />
        </Link>
        <div className="flex items-center gap-3">
          {data.mode === "fixture" ? (
            <Badge variant="outline" title="Running on synthetic demo data, with no AWS">
              Demo data
            </Badge>
          ) : null}
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
