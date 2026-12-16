import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");
const production = process.env.CONTEXT === "production";
const canonical = "https://davidcolavita.com";
const publicFiles = [
  "index.html", "privacy.html", "thank-you.html", "header.html",
  "footer.html", "robots.txt", "sitemap.xml"
];

// Fail before publishing an incomplete site.
const homepage = readFileSync(join(root, "index.html"), "utf8");
for (const name of ["mortgage-inquiry", "newsletter-signup"]) {
  const form = homepage.match(/<form\b[^>]*>/g)?.find(tag => tag.includes('name="' + name + '"'));
  assert(form && form.includes('data-netlify="true"') &&
    form.includes('netlify-honeypot="bot-field"') &&
    form.includes('action="thank-you.html"'), "Missing Netlify form: " + name);
}
assert(homepage.includes('href="' + canonical + '/"'), "Unexpected homepage canonical");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const file of publicFiles) cpSync(join(root, file), join(out, file));
cpSync(join(root, "assets"), join(out, "assets"), { recursive: true });

let headers = readFileSync(join(root, "_headers"), "utf8");
assert(headers.startsWith("/*\n"), "Expected global header block");
if (!production) {
  // Fail closed for previews, branch deploys and unknown/local contexts.
  // Do not disallow crawling: crawlers must be able to see the noindex header.
  headers = headers.replace("/*\n", "/*\n  X-Robots-Tag: noindex\n");
  writeFileSync(join(out, "robots.txt"), "User-agent: *\nAllow: /\n");
}
writeFileSync(join(out, "_headers"), headers);

// Keep the preview on its own host. Never redirect a preview to production.
// Only enable the production alias rule when Netlify confirms the canonical
// primary domain, so an unexpected domain setting cannot create a loop.
if (production && process.env.URL?.replace(/\/$/, "") === canonical) {
  cpSync(join(root, "_redirects"), join(out, "_redirects"));
} else if (production) {
  console.warn("Canonical alias redirect not enabled: verify Netlify primary URL.");
}

// Guard the visual and functional contract: published HTML is byte-identical.
for (const file of publicFiles.filter(name => name.endsWith(".html"))) {
  assert(readFileSync(join(root, file)).equals(readFileSync(join(out, file))), file + " was modified");
}
console.log("Static build ready: " + (production ? "production" : "non-production (noindex)"));
