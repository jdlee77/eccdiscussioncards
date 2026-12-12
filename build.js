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

// 3. Inline the stylesheet and scripts.
const safeScript = (js) => js.replace(/<\/script/gi, "<\\/script");
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/, (m, href) =>
  `<style>\n${read(href).replace(/url\("\.\.\/assets\/[^"]+"\)/g, "none")}</style>`);
let first = true;
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  const pre = first ? `<script>${safeScript(loader)}\n</script>\n  ` : "";
  first = false;
  return `${pre}<script>\n${safeScript(read(src))}</script>`;
});
if (/\s(src|href)="(css|js|assets)\//.test(html)) throw new Error("A local file reference was left in the bundle.");

const banner = `<!-- Built by build.js from index.html, css/, js/ and assets/. Edit those files, then run: node build.js -->\n`;
html = html.replace("<!DOCTYPE html>\n", `<!DOCTYPE html>\n${banner}`);
fs.writeFileSync(OUT, html);
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${Object.keys(assets).length} images embedded)`);
