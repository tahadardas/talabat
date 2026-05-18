import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const require = createRequire(import.meta.url);
const packagePath = require.resolve("better-sqlite3/package.json");
const packageDirectory = dirname(packagePath);
const buildDirectory = join(packageDirectory, "build");

if (!packageDirectory.includes("better-sqlite3")) {
  throw new Error(`Unexpected better-sqlite3 path: ${packageDirectory}`);
}

rmSync(buildDirectory, { recursive: true, force: true });

const result = spawnSync(
  "pnpm",
  ["exec", "prebuild-install", "--runtime=node", `--target=${process.versions.node}`],
  {
    cwd: packageDirectory,
    stdio: "inherit",
    shell: process.platform === "win32"
  }
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
