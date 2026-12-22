// Generates a few abstract placeholder "paintings" so the gallery can be tried out.
// They are watermarked and marked exactly like real prepared pictures.
// Usage: npm run sample-images
import fs from "node:fs/promises";
import sharp from "sharp";
import { watermarkedJpeg } from "../lib/watermark.js";

const club = JSON.parse(await fs.readFile("src/_data/club.json", "utf8"));
const text = `© Sample Artist · ${club.name}`;

const dir = "images-source/sample-artist";
await fs.mkdir(dir, { recursive: true });

function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function painting(w, h, [c1, c2, c3], seed) {
  const r = rng(seed);
  let shapes = "";
  for (let i = 0; i < 14; i++) {
    const x = r() * w, y = r() * h, s = (0.08 + r() * 0.25) * Math.min(w, h);
    const fill = [c1, c2, c3, "#ffffff"][Math.floor(r() * 4)];
    shapes += r() > 0.5
      ? `<circle cx="${x}" cy="${y}" r="${s}" fill="${fill}" fill-opacity="${0.25 + r() * 0.4}"/>`
      : `<rect x="${x}" y="${y}" width="${s * 1.6}" height="${s}" rx="${s / 6}" fill="${fill}" fill-opacity="${0.25 + r() * 0.4}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>${shapes}</svg>`;
}

const specs = [
  { file: "sunset-over-the-bay.jpg", w: 1800, h: 1200, colours: ["#f6b042", "#d1495b", "#3d2c5e"], seed: 1 },
  { file: "quiet-hills.jpg", w: 1400, h: 1800, colours: ["#8fb8a8", "#3e6b8a", "#e9e2d0"], seed: 2 },
  { file: "red-door.jpg", w: 1500, h: 1500, colours: ["#c0392b", "#2c3e50", "#f1c40f"], seed: 3 },
];

for (const s of specs) {
  const svg = Buffer.from(painting(s.w, s.h, s.colours, s.seed));
  const out = `${dir}/${s.file}`;
  // sharp reads the SVG at its own size; watermarkedJpeg then resizes, watermarks and marks it.
  await watermarkedJpeg({ input: await sharp(svg).png().toBuffer(), out, text });
  console.log("Created", out);
}
