// Regenerates every extension / Safari / store icon from the release NMT Arena artwork
// at the repo root (icon_nobg.png = transparent stadium, icon_png.png = stadium on green tile).
// Uses macOS `sips` (no npm deps). Override sources with NMT_ARENA_ICON / NMT_ARENA_ICON_TILE.
//   node scripts/generate-icons.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..");
const transparent = resolve(process.env.NMT_ARENA_ICON || join(repo, "icon_nobg.png"));
const tile = resolve(process.env.NMT_ARENA_ICON_TILE || join(repo, "icon_png.png"));
for (const file of [transparent, tile]) if (!existsSync(file)) throw new Error(`Icon source not found: ${file}`);

const tmp = mkdtempSync(join(tmpdir(), "nmt-icons-"));
const sips = (...args) => execFileSync("sips", args, { stdio: "ignore" });
const resize = (src, size, out) => {
  mkdirSync(dirname(out), { recursive: true });
  sips("-z", String(size), String(size), src, "--out", out);
  console.log(`wrote ${out.slice(root.length + 1)} (${size}px)`);
};
// App Store / Xcode app icons must be opaque: round-trip through JPEG to drop the alpha channel.
const opaqueTile = join(tmp, "tile.jpg");
sips("-s", "format", "jpeg", tile, "--out", opaqueTile);
const opaque = (size, out) => {
  const jpg = join(tmp, `o${size}.jpg`);
  sips("-z", String(size), String(size), opaqueTile, "--out", jpg);
  mkdirSync(dirname(out), { recursive: true });
  sips("-s", "format", "png", jpg, "--out", out);
  console.log(`wrote ${out.slice(root.length + 1)} (${size}px, opaque)`);
};

// Extension toolbar/manifest icons + the logo used by the popup and the on-page HUD.
for (const size of [16, 32, 48, 128]) resize(transparent, size, join(root, "public", "icons", `icon-${size}.png`));
resize(transparent, 256, join(root, "public", "icons", "icon_nobg.png"));

// Store listing assets.
resize(tile, 512, join(root, "store-assets", "icons", "icon-512.png"));
resize(tile, 1024, join(root, "store-assets", "icons", "icon-1024.png"));
opaque(1024, join(root, "store-assets", "icons", "app-icon-1024.png"));

// Safari container app (Xcode project).
const shared = join(root, "safari", "NMT Arena", "Shared (App)");
const appIcon = join(shared, "Assets.xcassets", "AppIcon.appiconset");
opaque(1024, join(appIcon, "universal-icon-1024@1x.png"));
for (const base of [16, 32, 128, 256, 512]) {
  opaque(base, join(appIcon, `mac-icon-${base}@1x.png`));
  opaque(base * 2, join(appIcon, `mac-icon-${base}@2x.png`));
}
resize(transparent, 128, join(shared, "Assets.xcassets", "LargeIcon.imageset", "icon-128.png"));
resize(transparent, 256, join(shared, "Resources", "Icon.png"));

rmSync(tmp, { recursive: true, force: true });
