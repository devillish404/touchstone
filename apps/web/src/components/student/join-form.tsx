"use client";

import { JoinCourseRequest } from "@touchstone/shared";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { ApiCallError } from "@/lib/api/call";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

/** Join a course with the six-character code the instructor reads out. Checked against the contract, then sent (live mode). */
export function JoinForm({ joined }: { joined: { code: string; joinCode: string }[] }) {
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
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
    if (!isLive) {
      toast("Code checked", { description: "Demo: you can only join the demo course." });
      return;
    }
    setBusy(true);
    try {
      const course = await api("joinCourse", { body: parsed.data });
      setValue("");
      toast(`You joined ${course.code}`, { description: course.title });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiCallError && err.code === "invalid_join_code" ? "No course has that code. Check it with your instructor." : problemText(err));
    } finally {
      setBusy(false);
    }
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
      <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60">
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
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
