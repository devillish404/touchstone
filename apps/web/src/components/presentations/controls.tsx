import { DeckTheme } from "@touchstone/shared";
import { Check } from "lucide-react";

export const field =
  "w-full min-w-0 border border-border bg-background/60 px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const action =
  "inline-flex min-h-10 items-center justify-center gap-2 border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 disabled:cursor-not-allowed";
export const primary = action + " !bg-primary !text-primary-foreground hover:opacity-85";
export const eyebrow = "font-mono text-[0.65rem] tracking-[0.14em] uppercase text-muted-foreground";
export const names = { paper: "Paper", stone: "Stone", ink: "Blue ink", none: "None" };
const swatches = {
  paper: "bg-paper text-basalt",
  stone: "bg-basalt text-paper",
  ink: "bg-ink text-background dark:text-foreground dark:bg-ink/40",
  none: "bg-background text-foreground",
};

export function Themes({ value, onChange }: { value: DeckTheme; onChange: (theme: DeckTheme) => void }) {
  return (
    <fieldset>
      <legend className={eyebrow}>Slide theme</legend>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {DeckTheme.options.map((theme) => (
          <label key={theme} className="relative cursor-pointer">
            <input
              className="peer sr-only"
              type="radio"
              name="theme"
              value={theme}
              checked={value === theme}
              onChange={() => onChange(theme)}
            />
            <span
              className={
                "flex h-20 flex-col justify-center gap-2 border border-border px-3 peer-checked:ring-2 peer-checked:ring-redpen peer-focus-visible:ring-2 peer-focus-visible:ring-ring " +
                swatches[theme]
              }
            >
              <span className={theme === "none" ? "text-xl" : "font-display text-2xl"} aria-hidden="true">
                Aa
              </span>
              <span className={"h-px w-2/3 " + (theme === "stone" || theme === "ink" ? "bg-gold" : "bg-current")} />
            </span>
            <span className="mt-2 flex items-center gap-1 text-sm">
              {names[theme]}
              {value === theme && <Check aria-hidden className="size-4 text-redpen" />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
