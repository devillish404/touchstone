"use client";

/**
 * FAQ accordion from VengeanceUI (https://www.vengenceui.com), restyled with
 * Touchstone's theme tokens: the open item gets a red-pen margin rule.
 */
import React, { useId, useState } from "react";
import { cn } from "@touchstone/ui/lib/utils";

export interface FaqItem {
  question: string;
  answer: React.ReactNode;
}

export interface FaqAccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  items: FaqItem[];
  title?: string;
}

export function FaqAccordion({ items, title, className, ...props }: FaqAccordionProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(0);
  const baseId = useId();

  const toggleItem = (index: number) => {
    setActiveIndex(activeIndex === index ? null : index);
  };

  return (
    <div className={cn("relative w-full", className)} {...props}>
      {title && <h2 className="mb-10 font-display text-3xl">{title}</h2>}

      <ul className="flex w-full list-none flex-col border-t border-border p-0">
        {items.map((item, index) => {
          const isActive = activeIndex === index;
          const panelId = `${baseId}-panel-${index}`;
          const buttonId = `${baseId}-button-${index}`;
          return (
            <li key={item.question} className="relative w-full border-b border-border">
              <h3>
                <button
                  id={buttonId}
                  type="button"
                  className={cn(
                    "relative flex min-h-16 w-full cursor-pointer flex-row items-center py-4 pr-12 pl-14 text-left text-base transition-colors duration-200 md:text-lg",
                    "border-l-[6px] outline-none focus-visible:bg-accent/60",
                    isActive
                      ? "border-l-redpen font-semibold text-foreground"
                      : "border-l-transparent text-foreground/75 hover:border-l-gold hover:text-foreground",
                  )}
                  onClick={() => toggleItem(index)}
                  aria-expanded={isActive}
                  aria-controls={panelId}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-1/2 left-5 -translate-y-1/2 font-mono leading-none transition-colors duration-200",
                      isActive ? "text-2xl text-redpen" : "text-xl text-muted-foreground",
                    )}
                  >
                    {isActive ? "−" : "+"}
                  </span>
                  <span className="text-pretty">{item.question}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute right-6 block size-2 border-t-2 border-r-2 transition-transform duration-200 ease-in-out",
                      isActive ? "rotate-[-45deg] border-redpen" : "rotate-[135deg] border-muted-foreground",
                    )}
                  />
                </button>
              </h3>

              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className={cn(
                  "grid w-full border-l-[6px] transition-[grid-template-rows,border-color] duration-300 ease-in-out",
                  isActive ? "grid-rows-[1fr] border-l-redpen" : "grid-rows-[0fr] border-l-transparent",
                )}
              >
                <div className="overflow-hidden" inert={!isActive}>
                  <div className="max-w-2xl pt-1 pr-6 pb-6 pl-14 text-base leading-relaxed text-foreground/80 md:text-[1.05rem]">
                    {item.answer}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default FaqAccordion;
