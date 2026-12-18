// Include dynamic pages because a static route can succeed even if the server cannot initialise.
const origin = new URL(process.argv[2] ?? "http://127.0.0.1:3000");
const checks = [
  ["/live", "Sign in to your course"],
  ["/sign-in", "Whose desk is this?"],
];
for (const [path, heading] of checks) {
  const response = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(15000) });
  const html = await response.text();
  if (response.status !== 200 || !html.includes(heading) || /Internal Server Error|NEXT_HTTP_ERROR_FALLBACK/.test(html)) {
    throw new Error(`Failed to render ${path} (HTTP ${response.status})`);
  }
  console.log(response.status, path);
}

// Signed out, a desk page must send people to sign in. This runs the server's own session check.
for (const path of ["/instructor", "/student"]) {
  const response = await fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(15000) });
  if (response.status !== 307 || !response.headers.get("location")?.includes("/sign-in")) throw new Error(`${path} did not redirect to sign-in (HTTP ${response.status})`);
  console.log(response.status, path);
}
