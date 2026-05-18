import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, "..");
const repoRoot = resolve(appDir, "../..");
const sourceDir = resolve(repoRoot, "packages/db/src/migrations");
const targetDir = resolve(appDir, "out/main/migrations");
const logoSource = resolve(repoRoot, "logo.png");
const assetTargetDir = resolve(appDir, "out/main/assets");

if (existsSync(sourceDir)) {
  mkdirSync(targetDir, { recursive: true });
  for (const file of readdirSync(sourceDir).filter((entry) => entry.endsWith(".sql"))) {
    copyFileSync(join(sourceDir, file), join(targetDir, file));
  }
}

if (existsSync(logoSource)) {
  mkdirSync(assetTargetDir, { recursive: true });
  copyFileSync(logoSource, join(assetTargetDir, "logo.png"));
}
