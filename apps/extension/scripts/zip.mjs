// Builds all targets and writes store-ready zips into apps/extension/release/:
//   nmt-arena-<version>-chrome.zip    → Chrome Web Store (also Edge Add-ons)
//   nmt-arena-<version>-firefox.zip   → addons.mozilla.org
//   nmt-arena-<version>-safari.zip    → input for the Xcode project (safari/)
//   nmt-arena-<version>-sources.zip   → AMO "source code" upload (monorepo subset + SOURCE_README.md)
//
//   VITE_SUPABASE_ANON_KEY=... pnpm --filter @nmt-arena/extension zip
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const release = join(root, "release");
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

run("pnpm", ["run", "build"]);
rmSync(release, { recursive: true, force: true });
mkdirSync(release, { recursive: true });

for (const browser of ["chrome", "firefox", "safari"]) {
  const dir = join(root, ".output", `${browser}-mv3`);
  if (!existsSync(join(dir, "manifest.json"))) throw new Error(`missing build: ${dir}`);
  // -X: no extra file attributes; exclude dotfiles (.DS_Store etc.)
  run("zip", ["-r", "-X", "-q", join(release, `nmt-arena-${version}-${browser}.zip`), ".", "-x", ".*", "-x", "*/.*"], dir);
}

// ---- sources zip for AMO reviewers ------------------------------------------------
const staging = mkdtempSync(join(tmpdir(), "nmt-arena-src-"));
const copy = (rel, filter) => {
  const from = join(repo, rel);
  if (existsSync(from)) cpSync(from, join(staging, rel), { recursive: true, filter });
};
const skip = (path) =>
  !/(^|\/)(node_modules|\.output|\.wxt|release|\.turbo|safari|web-ext-artifacts|coverage)(\/|$)/.test(path.slice(repo.length)) &&
  !/\/\.env(\.|$)/.test(path) &&
  !path.endsWith(".DS_Store");
for (const file of ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json", ".npmrc", "turbo.json"]) copy(file);
copy("apps/extension", skip);
copy("packages/shared", skip);
cpSync(join(root, "SOURCE_README.md"), join(staging, "SOURCE_README.md"));
run("zip", ["-r", "-X", "-q", join(release, `nmt-arena-${version}-sources.zip`), ".", "-x", "*.DS_Store"], staging);
rmSync(staging, { recursive: true, force: true });

console.log(`\nRelease artifacts in ${release}`);
