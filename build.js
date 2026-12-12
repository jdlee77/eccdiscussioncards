#!/usr/bin/env node
// Bundles the app into one self-contained HTML file: styles, scripts, and
// images are all embedded, so the file opens offline with a double-click.
// Usage: node build.js   ->   writes ecc-discussion-cards.html
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const OUT = path.join(ROOT, "ecc-discussion-cards.html");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const MIME = { ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp" };

let html = read("index.html");

// 1. Every image under assets/ becomes a data URI, stored once in window.ASSETS.
const assets = {};
(function walk(dir) {
  for (const name of fs.readdirSync(path.join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
    else if (MIME[path.extname(name)]) {
      assets[rel] = `data:${MIME[path.extname(name)]};base64,${fs.readFileSync(path.join(ROOT, rel)).toString("base64")}`;
    }
  }
})("assets");

// 2. Static <img src> and the favicon are filled in from ASSETS at load time,
//    so each image is embedded only once.
html = html.replace(/(<(?:img|link)\b[^>]*?)\s(src|href)="(assets\/[^"]+)"/g, (m, pre, attr, p) => {
  if (!assets[p]) throw new Error(`Missing asset: ${p}`);
  return `${pre} data-asset-${attr}="${p}"`;
});
const loader = `
window.ASSETS = ${JSON.stringify(assets)};
(function () {
  document.querySelectorAll("[data-asset-src]").forEach(function (el) { el.src = ASSETS[el.getAttribute("data-asset-src")]; });
  document.querySelectorAll("[data-asset-href]").forEach(function (el) { el.href = ASSETS[el.getAttribute("data-asset-href")]; });
  document.documentElement.style.setProperty("--card-back", 'url("' + ASSETS["assets/card-back.png"] + '")');
})();`;

// 3. Inline the stylesheet, and merge all scripts into one block at the end of
//    the page. Its first line copies the page's HTML (before any script changes
//    it) so "Save customized app" can write out a customized copy of this file.
const safeScript = (js) => js.replace(/<\/script/gi, "<\\/script");
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/, (m, href) =>
  `<style>\n${read(href).replace(/url\("\.\.\/assets\/[^"]+"\)/g, "none")}</style>`);
const sources = [];
html = html.replace(/[ \t]*<script src="([^"]+)"><\/script>\n?/g, (m, src) => {
  sources.push(src);
  return sources.length === 1 ? "@@APP_SCRIPT@@\n" : "";
});
const snapshot = `window.__APP_SOURCE = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML;`;
const bundle = [snapshot, loader, ...sources.map((src) => `// ---- ${src}\n${read(src)}`)].join("\n");
html = html.replace("@@APP_SCRIPT@@", () => `  <script>\n${safeScript(bundle)}\n</script>`);
if (!/<script id="agency-config" type="application\/json">/.test(html)) throw new Error("index.html needs the agency-config block.");
if (/\s(src|href)="(css|js|assets)\//.test(html)) throw new Error("A local file reference was left in the bundle.");

const banner = `<!-- Built by build.js from index.html, css/, js/ and assets/. Edit those files, then run: node build.js -->\n`;
html = html.replace("<!DOCTYPE html>\n", `<!DOCTYPE html>\n${banner}`);
fs.writeFileSync(OUT, html);
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${Object.keys(assets).length} images embedded)`);

// Hosting instructions as a standalone page, from the same source the app uses.
const Hosting = require("./js/hosting.js");
fs.writeFileSync(path.join(ROOT, "HOW-TO-HOST.html"), Hosting.page());
console.log("Wrote HOW-TO-HOST.html");
