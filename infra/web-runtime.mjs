// The release archive contains .next, this generated manifest and the public .env.schema.
// Never include .env files or build-time credentials.
import { readFileSync } from "node:fs";
const readJson = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const { packages } = readJson("../package-lock.json");
const { overrides } = readJson("../package.json");
const dependencies = Object.fromEntries(
  ["next", "react", "react-dom", "@varlock/nextjs-integration", "varlock"].map((name) => [name, packages["node_modules/" + name].version]),
);
if (!overrides["@next/env"]) throw new Error("The server needs the same environment loader used for the Next.js build.");
process.stdout.write(
  JSON.stringify({ name: "touchstone-web", private: true, dependencies, overrides: { "@next/env": overrides["@next/env"] } }),
);
