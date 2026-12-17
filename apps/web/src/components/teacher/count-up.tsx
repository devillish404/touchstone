"use client";

import { AnimatedNumber } from "@touchstone/ui/components/animated-number";
import { useEffect, useState } from "react";

/** Rolls a whole number up from 0 once the page has loaded (VengeanceUI AnimatedNumber). */
export function CountUp({ value, delay = 400, className }: { value: number; delay?: number; className?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const t = setTimeout(() => setShown(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return (
    <>
      <span aria-hidden="true">
        <AnimatedNumber value={shown} className={className} />
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
