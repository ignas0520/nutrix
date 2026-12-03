// Generates the PWA / iOS icons in public/icons from one SVG (no font needed:
// the "N" is a path). Run: node scripts/generate-icons.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const LIME = "#A3E635";
const INK = "#0B0D10";
// "N" drawn inside the central 40 % so it is safe for maskable crops.
const N_PATH = "M30 72 V28 H41 L59 55 V28 H70 V72 H59 L41 45 V72 Z";

const svg = (radius) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="${radius}" fill="${LIME}"/><path d="${N_PATH}" fill="${INK}"/></svg>`,
  );

const out = new URL("../public/icons/", import.meta.url);
await mkdir(out, { recursive: true });

const jobs = [
  // Full-bleed squares: iOS and Android apply their own mask.
  ["icon-192.png", 192, 0],
  ["icon-512.png", 512, 0],
  ["icon-maskable-512.png", 512, 0],
  ["apple-touch-icon.png", 180, 0],
  // Rounded for browser tabs.
  ["favicon-32.png", 32, 22],
];
for (const [name, size, radius] of jobs) {
  await sharp(svg(radius), { density: 72 * (size / 100) * 2 })
    .resize(size, size)
    .png()
    .toFile(new URL(name, out).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  console.log("wrote", name);
}
