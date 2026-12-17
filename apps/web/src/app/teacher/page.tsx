import Link from "next/link";

// Placeholder until the teacher pages are designed (later in the revamp).
export default function Page() {
  return (
    <main className="grain grid min-h-svh place-items-center p-8 text-center">
      <div>
        <p className="font-hand text-2xl text-redpen">The teacher desk is the next page in the revamp.</p>
        <Link href="/sign-in" className="mt-4 inline-block underline underline-offset-4">
          Back to sign-in
        </Link>
      </div>
    </main>
  );
}
