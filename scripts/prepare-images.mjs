// Prepares pictures for the (public) repository: web-sized AND watermarked.
//
//   npm run prepare-images -- <input> <output-folder> [--artist "Name"] [--max 1200] [--quality 82] [--force]
//
// <input> is one picture or a folder of pictures (the originals are never changed; keep them OUT of git,
//        e.g. in the git-ignored originals/ folder).
// <output-folder> is where the prepared copies go, e.g. images-source/jane-smith
//
// Each picture is: rotated the right way up, scaled so its longest side is at most --max pixels (never
// enlarged), stamped with a faint repeating "© Artist · Club" watermark, saved as a JPEG, and stripped
// of camera data such as GPS location. The build only accepts pictures that have been through this step.
//
// It also creates (or tops up) works.json in the output folder, with an entry for every picture
// ready to fill in (title, medium, size, price, status). Entries you have already filled in are
// never changed or removed.
//
// The artist's name for the watermark is read from src/artists/<output-folder-name>.md.
// Use --artist to override it.
import fs from "node:fs/promises";
import path from "node:path";
import { watermarkedJpeg } from "../lib/watermark.js";

const IMAGE_EXT = /\.(jpe?g|png|webp|tiff?|gif|avif)$/i;

function usage(message) {
  if (message) console.error(`\nError: ${message}`);
  console.error(`
Usage: npm run prepare-images -- <input> <output-folder> [options]

  <input>           a picture, or a folder of pictures
  <output-folder>   where the prepared copies are written (created if needed),
                    e.g. images-source/jane-smith

Options:
  --artist "Name"   name used in the watermark (default: read from src/artists/<folder-name>.md)
  --max <pixels>    longest side in pixels (default 1200)
  --quality <1-100> JPEG quality (default 82)
  --force           overwrite pictures that already exist in the output folder
  --no-json         do not create or update works.json / featured.json

Example:
  npm run prepare-images -- originals/jane-smith images-source/jane-smith
`);
  process.exit(1);
}

// ---- arguments -------------------------------------------------------------
const positional = [];
let max = 1200;
let quality = 82;
let force = false;
let writeJson = true;
let artistArg;

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--force") force = true;
  else if (a === "--no-json") writeJson = false;
  else if (a === "--max") max = Number(args[++i]);
  else if (a === "--quality") quality = Number(args[++i]);
  else if (a === "--artist") artistArg = args[++i];
  else if (a === "--help" || a === "-h") usage();
  else if (a.startsWith("--")) usage(`unknown option ${a}`);
  else positional.push(a);
}
if (positional.length !== 2) usage("please give an input and an output folder.");
if (!Number.isFinite(max) || max < 100) usage("--max must be a number of pixels, e.g. 1200.");
if (!Number.isFinite(quality) || quality < 1 || quality > 100) usage("--quality must be 1-100.");

const [inputArg, outputArg] = positional;
const input = path.resolve(inputArg);
const output = path.resolve(outputArg);

// ---- watermark text --------------------------------------------------------
const club = JSON.parse(await fs.readFile("src/_data/club.json", "utf8"));

// Returns the artist's name, or undefined if it can't be worked out.
async function inferArtist(outputDir) {
  const slug = path.basename(outputDir);
  try {
    const md = await fs.readFile(path.resolve("src/artists", `${slug}.md`), "utf8");
    const m = md.match(/^name:\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, "");
  } catch {
    /* no matching profile */
  }
  return undefined;
}

const artist = artistArg ?? (await inferArtist(output));
if (artist === undefined) {
  usage(
    `could not work out the artist's name: there is no src/artists/${path.basename(output)}.md. ` +
      `Create the profile first, or pass --artist "Name".`
  );
}
const text = artist ? `© ${artist} · ${club.name}` : `© ${club.name}`;

// ---- find the pictures -----------------------------------------------------
let stat;
try {
  stat = await fs.stat(input);
} catch {
  usage(`cannot find ${inputArg}`);
}

let files;
let inputDir;
if (stat.isDirectory()) {
  inputDir = input;
  files = (await fs.readdir(input))
    .filter((f) => IMAGE_EXT.test(f))
    .sort()
    .map((f) => path.join(input, f));
} else {
  inputDir = path.dirname(input);
  files = IMAGE_EXT.test(input) ? [input] : [];
}

if (inputDir === output) usage("the output folder must be different from the input folder.");
if (!files.length) usage("no pictures found (looking for jpg, png, webp, tiff, gif or avif).");

await fs.mkdir(output, { recursive: true });

// ---- convert ---------------------------------------------------------------
const kb = (n) => `${Math.round(n / 1024)} KB`;
const seen = new Set();
let done = 0;
let skipped = 0;
let failed = 0;
let before = 0;
let after = 0;

console.log(`Watermark text: ${text}\n`);

for (const file of files) {
  const outName = `${path.parse(file).name}.jpg`;
  const out = path.join(output, outName);

  if (seen.has(outName.toLowerCase())) {
    console.warn(`Skipped ${path.basename(file)}: another picture would also be saved as ${outName}`);
    skipped++;
    continue;
  }
  seen.add(outName.toLowerCase());

  if (!force) {
    try {
      await fs.access(out);
      console.log(`Skipped ${outName} (already exists; use --force to replace)`);
      skipped++;
      continue;
    } catch {
      /* does not exist yet: carry on */
    }
  }

  try {
    const srcSize = (await fs.stat(file)).size;
    await watermarkedJpeg({ input: file, out, max, quality, text });
    const outSize = (await fs.stat(out)).size;
    before += srcSize;
    after += outSize;
    done++;
    console.log(`${path.basename(file)} → ${outName}   ${kb(srcSize)} → ${kb(outSize)}`);
  } catch (err) {
    failed++;
    console.warn(`Could not convert ${path.basename(file)}: ${err.message}`);
  }
}

// ---- works.json / featured.json ---------------------------------------------
if (writeJson) {
  const jsonName = "works.json";
  const jsonFile = path.join(output, jsonName);

  let existing = {};
  let usable = true;
  try {
    existing = JSON.parse(await fs.readFile(jsonFile, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") {
      usable = false;
      console.warn(`\nLeft ${jsonName} alone: it could not be read (${err.message}). Fix it, or delete it to start again.`);
    }
  }

  if (usable) {
    const titleOf = (f) =>
      path.parse(f).name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().replace(/^./, (c) => c.toUpperCase());
    let added = 0;
    for (const f of (await fs.readdir(output)).filter((f) => /\.jpe?g$/i.test(f)).sort()) {
      if (existing[f]) continue; // keep anything already filled in
      existing[f] = { title: titleOf(f), medium: "", size: "", price: "", status: "" };
      added++;
    }
    if (added) {
      await fs.writeFile(jsonFile, JSON.stringify(existing, null, 2) + "\n");
      console.log(`\nAdded ${added} picture(s) to ${path.relative(process.cwd(), jsonFile)}: fill in the details.`);
    }
  }
}

console.log(
  `\nDone: ${done} prepared, ${skipped} skipped, ${failed} failed.` +
    (done ? ` Total ${kb(before)} → ${kb(after)}.` : "") +
    `\nWatermarked copies are in ${path.relative(process.cwd(), output) || "."}`
);
if (failed) process.exitCode = 1;
