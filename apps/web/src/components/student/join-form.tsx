"use client";

import { JoinCourseRequest } from "@touchstone/shared";
import { useId, useState } from "react";
import { toast } from "sonner";

/** Join a course with the six-character code the instructor reads out. Checked against the contract; the demo sends nothing. */
export function JoinForm({ joined }: { joined: { code: string; joinCode: string }[] }) {
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const joinCode = value.replace(/\s/g, "").toUpperCase();
    const parsed = JoinCourseRequest.safeParse({ joinCode });
    if (!parsed.success) {
      setError("Codes are 6 letters or digits, like WNTR26. They never use 0, O, 1 or I.");
      return;
    }
    const already = joined.find((c) => c.joinCode === parsed.data.joinCode);
    if (already) {
      setError(`You're already in ${already.code}.`);
      return;
    }
    setError(null);
    toast("Code checked", { description: "Demo: you can only join the demo course. Joining other courses comes with the backend." });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          Join a course
        </label>
        <input
          id={id}
          name="joinCode"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          maxLength={8}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="WNTR26…"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : `${id}-h`}
          className="mt-1.5 block h-11 w-44 border border-input bg-background px-3 font-mono text-lg tracking-[0.3em] uppercase outline-none placeholder:tracking-[0.2em] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-redpen"
        />
      </div>
      <button type="submit" className="inline-flex h-11 items-center bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60">
        Join
      </button>
      {error ? (
        <p id={`${id}-e`} role="alert" className="basis-full text-sm text-redpen">
          {error}
        </p>
      ) : (
        <p id={`${id}-h`} className="basis-full text-xs text-muted-foreground">
          Your instructor gives you the code in class.
        </p>
      )}
    </form>
  );
}
