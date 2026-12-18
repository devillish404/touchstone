/**
 * Bundles every Lambda into dist/<name>/index.mjs (what template.yaml deploys).
 *
 *   npm run bundle -w api
 *
 * Why not `sam build`: it runs npm install per function, which can't see our
 * workspace package @touchstone/shared, and native modules would need Docker.
 * Here esbuild bundles everything except pdf.js and the canvas library, which are
 * installed next to the two PDF Lambdas as Linux arm64 builds (the Lambda architecture).
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");
const fixtures = resolve(root, "../../fixtures/demo");
const require = createRequire(import.meta.url);

/** Function folder → [source module, exported handler]. Must match CodeUri in template.yaml. */
const functions: Record<string, [string, string]> = {
  api: ["src/lambda/api.ts", "handler"],
  "draft-rubric": ["src/lambda/pdf.ts", "draftRubricHandler"],
  prepare: ["src/lambda/pdf.ts", "prepareHandler"],
  read: ["src/lambda/pipeline.ts", "readHandler"],
  split: ["src/lambda/pipeline.ts", "splitHandler"],
  mark: ["src/lambda/pipeline.ts", "markHandler"],
  finish: ["src/lambda/pipeline.ts", "finishHandler"],
};

const NATIVE = ["@napi-rs/canvas", "pdfjs-dist"];
const needsNative = (src: string) => /pdf[^/]*\.ts$/.test(src);
const versionOf = (pkg: string) => (JSON.parse(readFileSync(require.resolve(`${pkg}/package.json`), "utf8")) as { version: string }).version;

/** Bundles one function into `out`. `cpu` picks the native builds (arm64 on Lambda; x64 for a local Linux test). */
export async function bundleOne(name: string, src: string, exported: string, out: string, cpu: "arm64" | "x64" = "arm64") {
  mkdirSync(out, { recursive: true });
  const result = await build({
    stdin: { contents: `export { ${exported} as handler } from ${JSON.stringify(join(root, src))};`, resolveDir: root, loader: "ts" },
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: join(out, "index.mjs"),
    sourcemap: true,
    minify: false,
    metafile: true,
    external: ["onnxruntime-node", ...(needsNative(src) ? NATIVE.flatMap((p) => [p, `${p}/*`]) : [])],
    // Some dependencies are CommonJS and call require(); give the ES module bundle one.
    banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
    logLevel: "warning",
  });
  cpSync(fixtures, join(out, "fixtures", "demo"), { recursive: true });

  if (name === "mark") {
    const runtime = resolve(require.resolve("onnxruntime-node"), "../..");
    const common = resolve(require.resolve("onnxruntime-common", { paths: [runtime] }), "../../..");
    for (const [pkg, dir] of [
      ["onnxruntime-node", runtime],
      ["onnxruntime-common", common],
    ] as const) {
      for (const file of ["package.json", "dist", ...(pkg === "onnxruntime-node" ? ["bin/napi-v6/linux/" + cpu] : [])]) {
        cpSync(join(dir, file), join(out, "node_modules", pkg, file), { recursive: true });
      }
    }
  }

  if (needsNative(src)) {
    const pkg = {
      name: `touchstone-${name}`,
      private: true,
      type: "module",
      dependencies: Object.fromEntries(NATIVE.map((p) => [p, versionOf(p)])),
    };
    writeFileSync(join(out, "package.json"), JSON.stringify(pkg, null, 2));
    execFileSync(
      process.platform === "win32" ? "npm.cmd" : "npm",
      [
        "install",
        "--omit=dev",
        "--no-package-lock",
        "--no-audit",
        "--no-fund",
        "--workspaces=false",
        "--os=linux",
        `--cpu=${cpu}`,
        "--libc=glibc",
      ],
      { cwd: out, stdio: "inherit", shell: process.platform === "win32" },
    );
  }

  const bytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
  console.log(`${name.padEnd(13)} ${(bytes / 1024).toFixed(0).padStart(6)} KB${needsNative(src) ? `  + pdf.js, canvas (linux ${cpu})` : ""}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  rmSync(dist, { recursive: true, force: true });
  for (const [name, [src, exported]] of Object.entries(functions)) await bundleOne(name, src, exported, join(dist, name));
}
