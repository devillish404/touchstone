import { cn } from "@touchstone/ui/lib/utils";

/** The look every form field shares: label, the control, a hint, and an error in red pen. */
export const inputClass =
  "h-10 w-full border border-input bg-background px-3 text-[0.95rem] outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-redpen";

export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline gap-2 text-sm font-semibold">
        {label}
        {optional ? <span className="font-mono text-[0.58rem] font-normal tracking-[0.14em] text-muted-foreground uppercase">Optional</span> : null}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-redpen">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Props that tie a control to its Field's hint or error. */
export const describedBy = (id: string, error?: string, hint?: string) => ({
  id,
  name: id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
});

/** A row of square options that behaves as a radio group. */
export function Choice<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-1.5 flex flex-wrap border border-border">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "-ml-px flex h-10 cursor-pointer items-center border-l border-border px-3.5 text-sm transition-colors first:ml-0 first:border-l-0 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/60",
              value === o.value ? "bg-foreground text-background" : "hover:bg-muted",
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Zod issues → { field: first message }. */
export function fieldErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = String(i.path[0] ?? "form");
    out[key] ??= i.message;
  }
  return out;
}
