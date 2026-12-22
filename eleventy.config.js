import fs from "node:fs";
import path from "node:path";
import { HtmlBasePlugin } from "@11ty/eleventy";
import { feedPlugin } from "@11ty/eleventy-plugin-rss";
import { processImages } from "./lib/images.js";

const SITE_URL = process.env.SITE_URL || "http://localhost:8080";
const PATH_PREFIX = process.env.PATH_PREFIX || "/";
const RECENT_MONTHS = 2; // how far back the calendar page shows finished events

const club = JSON.parse(fs.readFileSync("./src/_data/club.json", "utf8"));

const utcDay = (d) =>
  Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const fmt = (opts) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
const longDate = fmt({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const midDate = fmt({ day: "numeric", month: "long", year: "numeric" });
const monthLabel = fmt({ month: "long", year: "numeric" });
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(HtmlBasePlugin);

  eleventyConfig.addPlugin(feedPlugin, {
    type: "atom",
    outputPath: "/blog/feed.xml",
    collection: { name: "blog", limit: 20 },
    metadata: {
      language: "en-GB",
      title: `${club.name} – news`,
      subtitle: club.tagline,
      base: SITE_URL,
      author: { name: club.name, email: club.email },
    },
  });

  // ---- static assets -------------------------------------------------------
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/favicon.svg");
  eleventyConfig.addPassthroughCopy("src/churchdown_arg_sign.jpg");
  // Pictures used in event pages and blog posts (posters, venue photos...).
  eleventyConfig.addPassthroughCopy("src/event-images");
  eleventyConfig.addPassthroughCopy("src/CNAME"); // only present once a custom domain is set up
  eleventyConfig.addPassthroughCopy({
    "node_modules/@fontsource-variable/inter/index.css": "fonts/inter.css",
    "node_modules/@fontsource-variable/fraunces/index.css":
      "fonts/fraunces.css",
    "node_modules/@fontsource-variable/inter/files": "fonts/files",
    "node_modules/@fontsource-variable/fraunces/files": "fonts/files",
    "node_modules/glightbox/dist/css/glightbox.min.css":
      "vendor/glightbox.min.css",
    "node_modules/glightbox/dist/js/glightbox.min.js":
      "vendor/glightbox.min.js",
  });
  eleventyConfig.addWatchTarget("images-source/");
  // The Artists section is switched on with "showArtists" in src/_data/club.json.
  if (!club.showArtists) {
    eleventyConfig.ignores.add("src/artists/**");
    eleventyConfig.ignores.add("src/enquiry-sent.md");
  }

  // ---- collections ---------------------------------------------------------
  const artistNames = new Map(); // slug -> display name, used for watermarks

  eleventyConfig.addCollection(
    "blog",
    (api) => api.getFilteredByGlob("src/blog/*.md").reverse(), // newest first
  );

  eleventyConfig.addCollection("artists", (api) => {
    const list = api
      .getFilteredByGlob("src/artists/*.md")
      .sort((a, b) => a.data.name.localeCompare(b.data.name, "en-GB"));
    for (const a of list) artistNames.set(a.fileSlug, a.data.name);
    return list;
  });

  eleventyConfig.addCollection("allEvents", (api) =>
    api.getFilteredByGlob("src/events/*.md").sort((a, b) => a.date - b.date),
  );

  eleventyConfig.addCollection("upcomingEvents", (api) => {
    const today = utcDay(new Date());
    return api
      .getFilteredByGlob("src/events/*.md")
      .filter((e) => utcDay(e.data.endDate || e.date) >= today)
      .sort((a, b) => a.date - b.date);
  });

  // An event gets its own details page when its file has text below the top (--- ---) section.
  const hasDetails = (e) => String(e.rawInput ?? "").trim().length > 0;
  eleventyConfig.addCollection("eventPages", (api) =>
    api.getFilteredByGlob("src/events/*.md").filter(hasDetails),
  );
  eleventyConfig.addFilter("hasDetails", hasDetails);
  eleventyConfig.addFilter("eventUrl", (e) => `/events/${e.fileSlug}/`);

  // Events that finished within the last two months, most recent first (the "rolling" part of the calendar).
  eleventyConfig.addCollection("recentEvents", (api) => {
    const now = new Date();
    const today = utcDay(now);
    const cutoff = new Date(today);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - RECENT_MONTHS);
    return api
      .getFilteredByGlob("src/events/*.md")
      .filter((e) => {
        const end = utcDay(e.data.endDate || e.date);
        return end < today && end >= cutoff.getTime();
      })
      .sort((a, b) => b.date - a.date);
  });

  // ---- filters -------------------------------------------------------------
  eleventyConfig.addFilter("displayDate", (d) => midDate.format(d));
  eleventyConfig.addFilter("isoDate", (d) => d.toISOString().slice(0, 10));
  eleventyConfig.addFilter("head", (arr, n) => (arr || []).slice(0, n));

  eleventyConfig.addFilter("dateRange", (event) => {
    const start = event.date;
    const end = event.data.endDate;
    if (!end || utcDay(end) === utcDay(start)) return longDate.format(start);
    return `${midDate.format(start)} – ${midDate.format(end)}`;
  });

  eleventyConfig.addFilter("monthGroups", (events) => {
    const groups = [];
    for (const e of events || []) {
      const label = monthLabel.format(e.date);
      let g = groups[groups.length - 1];
      if (!g || g.label !== label) {
        g = { label, events: [] };
        groups.push(g);
      }
      g.events.push(e);
    }
    return groups;
  });

  // Artist contact details (optional `website` and `email` in an artist's profile file).
  eleventyConfig.addFilter("webUrl", (s) => {
    const raw = String(s || "").trim();
    if (!raw) return "";
    const url = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    return /^https?:\/\//i.test(url) ? url : ""; // refuse javascript:, mailto: and the like
  });
  eleventyConfig.addFilter("webLabel", (s) =>
    String(s || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .replace(/\/+$/, ""),
  );
  // Splits an email address so the page can assemble the link in the browser (keeps simple
  // address-harvesting bots from reading it straight out of the HTML).
  eleventyConfig.addFilter("emailParts", (s) => {
    const m = String(s || "")
      .trim()
      .match(/^([^@\s]+)@([^@\s]+\.[^@\s]+)$/);
    return m ? { user: m[1], domain: m[2] } : null;
  });

  // Home-page pictures: lets the browser pick a different random hero on each visit.
  eleventyConfig.addFilter("artistName", (slug) => artistNames.get(slug) || "");
  eleventyConfig.addFilter("featuredJson", (items) => {
    const prefix = PATH_PREFIX.replace(/\/$/, "");
    return JSON.stringify(
      (items || []).map((f) => ({
        title: f.title,
        alt: f.alt,
        large: prefix + f.large,
        artistName: artistNames.get(f.artist) || "",
        url: prefix + (f.artist ? `/artists/${f.artist}/` : "/artists/"),
      })),
    ).replace(/</g, "\\u003c");
  });

  // iCalendar helpers (all-day events; DTEND is exclusive)
  eleventyConfig.addFilter("icsStart", (e) => ymd(e.date));
  eleventyConfig.addFilter("icsEnd", (e) => {
    const end = new Date(
      utcDay(e.data.endDate || e.date) + 24 * 60 * 60 * 1000,
    );
    return ymd(end);
  });
  eleventyConfig.addFilter("icsNow", () =>
    new Date().toISOString().replace(/[-:]|\.\d{3}/g, ""),
  );
  eleventyConfig.addFilter("icsText", (s) =>
    String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n"),
  );

  // ---- watermarked image pipeline -----------------------------------------
  eleventyConfig.on("eleventy.after", async ({ dir }) => {
    await processImages({ outputDir: path.resolve(dir.output) });
  });

  if (club.form.accessKey === "YOUR_ACCESS_KEY") {
    console.warn(
      "[art-club] Commission form access key is still the placeholder – see the committee documentation.",
    );
  }

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    pathPrefix: PATH_PREFIX,
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
