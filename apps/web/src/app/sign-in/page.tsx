import Link from "next/link";

// Placeholder until the sign-in page is designed (next in the revamp).
export default function SignInPage() {
  return (
    <main className="grid min-h-svh place-items-center p-8 text-center">
      <div>
        <p className="font-hand text-2xl text-redpen">Next page in the revamp</p>
        <Link href="/" className="mt-4 inline-block underline underline-offset-4">
          Back to the landing page
        </Link>
      </div>
    </main>
  );
}
