// Removes an artist: their profile, their prepared pictures, and any home-page picks of theirs.
// Usage: npm run remove-artist -- <slug> [--yes]     (without --yes it only shows what would go)
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const yes = args.includes("--yes") || process.env.npm_config_yes === "true";
const slug = args.find((a) => !a.startsWith("--"));
if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error("Usage: npm run remove-artist -- <artist-folder-name> [--yes]\nExample: npm run remove-artist -- sample-artist");
  process.exit(1);
}

const profile = path.join("src", "artists", `${slug}.md`);
const pictures = path.join("images-source", slug);
const picksFile = path.join("src", "_data", "featuredPicks.json");
const picks = fs.existsSync(picksFile) ? JSON.parse(fs.readFileSync(picksFile, "utf8")) : [];
const keep = picks.filter((p) => p.artist !== slug);

const found = [
  fs.existsSync(profile) && `profile:   ${profile}`,
  fs.existsSync(pictures) && `pictures:  ${pictures}/ (${fs.readdirSync(pictures).length} files)`,
  keep.length !== picks.length && `home page: ${picks.length - keep.length} featured pick(s)`,
].filter(Boolean);

if (!found.length) {
  console.log(`Nothing found for "${slug}".`);
  process.exit(0);
}
console.log(`${yes ? "Removing" : "Would remove"} for "${slug}":\n  ${found.join("\n  ")}`);
if (!yes) {
  console.log("\nRun again with --yes to do it.");
  process.exit(0);
}
fs.rmSync(profile, { force: true });
fs.rmSync(pictures, { recursive: true, force: true });
if (keep.length !== picks.length) fs.writeFileSync(picksFile, JSON.stringify(keep, null, 2) + "\n");
console.log("Done. Commit the deletions. Pictures already pushed stay in git history.");
