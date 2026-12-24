// Builds all targets and writes store-ready zips into apps/extension/release/:
//   nmt-arena-<version>-chrome.zip    → Chrome Web Store (also Edge Add-ons)
//   nmt-arena-<version>-firefox.zip   → addons.mozilla.org
//   nmt-arena-<version>-safari.zip    → input for the Xcode project (safari/)
//   nmt-arena-<version>-sources.zip   → AMO "source code" upload (monorepo subset + SOURCE_README.md)
//
//   VITE_SUPABASE_ANON_KEY=... pnpm --filter @nmt-arena/extension zip
//
// Works on macOS, Linux and Windows (no `zip` binary needed). Entries are sorted and carry a
// fixed timestamp, so the same input always gives the same archive.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const release = join(root, "release");

/** Relative "/"-separated paths of all files under dir that pass the filter. */
function walk(dir, keep, prefix = "") {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (!keep(rel)) return [];
    if (entry.isDirectory()) return walk(dir, keep, rel);
    return entry.isFile() ? [rel] : [];
  });
}

/** Writes a zip with entries [{ name, data }]. */
function writeZip(target, entries) {
  const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
  const UTF8 = 0x0800;
  const locals = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const file = Buffer.from(name, "utf8");
    const packed = deflateRawSync(data, { level: 9 });
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0); // version needed
    fields.writeUInt16LE(UTF8, 2);
    fields.writeUInt16LE(8, 4); // deflate
    fields.writeUInt16LE(0, 6); // time
    fields.writeUInt16LE(DOS_DATE, 8);
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(packed.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(file.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), fields, file, packed]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.concat([Buffer.from("PK\x01\x02", "latin1"), Buffer.from([20, 0]), fields, tail, file]));
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  writeFileSync(target, Buffer.concat([...locals, directory, end]));
}

const pnpm = process.env.npm_execpath; // set when started as `pnpm zip`
if (pnpm) execFileSync(process.execPath, [pnpm, "run", "build"], { cwd: root, stdio: "inherit" });
else execFileSync("pnpm run build", { cwd: root, stdio: "inherit", shell: true });

rmSync(release, { recursive: true, force: true });
mkdirSync(release, { recursive: true });

const noDotfiles = (rel) => !/(^|\/)\./.test(rel);
for (const browser of ["chrome", "firefox", "safari"]) {
  const dir = join(root, ".output", `${browser}-mv3`);
  if (!existsSync(join(dir, "manifest.json"))) throw new Error(`missing build: ${dir}`);
  writeZip(
    join(release, `nmt-arena-${version}-${browser}.zip`),
    walk(dir, noDotfiles).map((name) => ({ name, data: readFileSync(join(dir, name)) }))
  );
}

// ---- sources zip for AMO reviewers ------------------------------------------------
const sourceFile = (rel) =>
  !/(^|\/)(node_modules|\.output|\.wxt|release|\.turbo|safari|web-ext-artifacts|coverage)(\/|$)/.test(rel) &&
  !/(^|\/)\.env(\.|$)/.test(rel) &&
  !rel.endsWith(".DS_Store");
const sources = [
  ...["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.base.json", ".npmrc", "turbo.json"],
  ...["apps/extension", "packages/shared", "packages/zno-tracker"].flatMap((dir) =>
    walk(join(repo, dir), sourceFile).map((rel) => `${dir}/${rel}`)
  )
].map((name) => ({ name, data: readFileSync(join(repo, name)) }));
sources.push({ name: "SOURCE_README.md", data: readFileSync(join(root, "SOURCE_README.md")) });
writeZip(join(release, `nmt-arena-${version}-sources.zip`), sources);

console.log(`\nRelease artifacts in ${release}`);
