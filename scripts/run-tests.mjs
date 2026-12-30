// Bundles each tests/*.test.ts with esbuild and runs them with Node's built-in test runner. No extra framework.
import { build } from "esbuild";
import { readdirSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const files = readdirSync("tests").filter((f) => f.endsWith(".test.ts"));
mkdirSync(".test-out", { recursive: true });
for (const f of files) {
  await build({ entryPoints: [join("tests", f)], bundle: true, platform: "node", format: "esm", outfile: join(".test-out", f.replace(/\.ts$/, ".mjs")), logLevel: "warning" });
}
const r = spawnSync(process.execPath, ["--test", ...files.map((f) => join(".test-out", f.replace(/\.ts$/, ".mjs")))], { stdio: "inherit" });
process.exit(r.status ?? 1);
