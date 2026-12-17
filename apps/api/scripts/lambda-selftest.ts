/**
 * Bundles the PDF self-test exactly like the PDF Lambdas, for Linux x64, into
 * the given folder. Then run it on Linux (WSL):  node -e "import('<dir>/index.mjs').then(m=>m.handler())"
 *
 *   npm run lambda:selftest -w api -- <out-dir>
 */
import { resolve } from "node:path";
import { bundleOne } from "./bundle";

const out = resolve(process.argv[2] ?? ".out/lambda-selftest");
await bundleOne("pdf-selftest", "src/lambda/pdf-selftest.ts", "handler", out, "x64");
console.log(`bundled to ${out}`);
