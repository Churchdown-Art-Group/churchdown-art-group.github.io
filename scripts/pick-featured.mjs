// Picks a random selection of pictures from the artists' galleries for the home page and writes
// src/_data/featuredPicks.json. Re-run it for a fresh selection (e.g. after posting news), then commit.
//
//   npm run pick-featured -- [--count 12] [--exclude sample-artist,other-slug] [--dry-run]
//   (note the " -- " after the script name: it passes the options on to the script)
//
// Nothing is copied: the home page uses the pictures already in images-source/<artist>/.
// To keep a particular picture off the home page, set  "featured": false  on its entry in that
// artist's works.json. To hand-pick, edit featuredPicks.json yourself.
import fs from "node:fs/promises";
import path from "node:path";

const SOURCE_DIR = "images-source";
const OUTPUT = path.join("src", "_data", "featuredPicks.json");
const IMAGE_EXT = /\.jpe?g$/i;

function usage(message) {
  if (message) console.error(`\nError: ${message}`);
  console.error(`
Usage: npm run pick-featured -- [options]

Options:
  --count <n>            how many pictures to pick (default 12)
  --exclude <a,b,...>    artist folder names to leave out (e.g. sample-artist); can be repeated
  --dry-run              show the selection without saving it
`);
  process.exit(1);
}

let count = 12;
let dryRun = false;
const exclude = new Set();

// Accept both "--exclude a" and "--exclude=a".
const args = process.argv
  .slice(2)
  .flatMap((a) => (a.startsWith("--") && a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a]));
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--count") count = Number(args[++i]);
  else if (a === "--exclude") (args[++i] || "").split(",").forEach((s) => s.trim() && exclude.add(s.trim()));
  else if (a === "--dry-run") dryRun = true;
  else if (a === "--help" || a === "-h") usage();
  else usage(`unknown option ${a}`);
}
// If the flags were typed WITHOUT the "--" separator (npm run pick-featured --exclude=x), npm keeps them
// for itself and passes them on as npm_config_* environment variables, so honour those too.
if (process.env.npm_config_exclude) {
  process.env.npm_config_exclude.split(",").forEach((s) => s.trim() && exclude.add(s.trim()));
}
if (process.env.npm_config_count && !args.includes("--count")) count = Number(process.env.npm_config_count);
if (process.env.npm_config_dry_run === "true") dryRun = true;

if (!Number.isInteger(count) || count < 1) usage("--count must be a whole number, e.g. 12.");

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return {};
  }
}

const exists = (f) => fs.access(f).then(() => true, () => false);

// ---- gather each artist's eligible pictures ---------------------------------
let dirs;
try {
  dirs = (await fs.readdir(SOURCE_DIR, { withFileTypes: true })).filter((e) => e.isDirectory());
} catch {
  usage(`cannot find the ${SOURCE_DIR}/ folder – run this from the project folder.`);
}

const pools = []; // [{ artist, files: [...] }]
for (const d of dirs) {
  const slug = d.name;
  if (slug === "featured" || exclude.has(slug)) continue; // "featured" is an old folder, no longer used
  if (!(await exists(path.join("src", "artists", `${slug}.md`)))) {
    console.log(`Skipping ${slug}: no src/artists/${slug}.md profile.`);
    continue;
  }
  const dir = path.join(SOURCE_DIR, slug);
  const meta = await readJson(path.join(dir, "works.json"));
  const files = (await fs.readdir(dir))
    .filter((f) => IMAGE_EXT.test(f) && meta[f]?.featured !== false)
    .sort();
  if (files.length) pools.push({ artist: slug, files: shuffle(files) });
}

if (!pools.length) usage("no pictures found in images-source/<artist>/ folders.");

// ---- pick: take one picture from each artist in turn, so every artist gets a look-in ------------
const picks = [];
let queue = shuffle(pools);
while (picks.length < count && queue.length) {
  const next = [];
  for (const pool of queue) {
    if (picks.length >= count) break;
    picks.push({ artist: pool.artist, file: pool.files.pop() });
    if (pool.files.length) next.push(pool);
  }
  queue = shuffle(next);
}

const selection = shuffle(picks);
console.log(`Picked ${selection.length} picture(s) from ${new Set(selection.map((p) => p.artist)).size} artist(s):`);
for (const p of selection) console.log(`  ${p.artist}/${p.file}`);

if (dryRun) {
  console.log("\nDry run: nothing was saved.");
} else {
  await fs.writeFile(OUTPUT, JSON.stringify(selection, null, 2) + "\n");
  console.log(`\nSaved to ${OUTPUT}. Commit it to update the home page.`);
}
