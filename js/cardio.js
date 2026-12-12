// Import and export of user-written cards as JSON or CSV.
// Pure functions (no DOM), so they can be tested on their own.
(function (root) {
  "use strict";

  const APP_ID = "ecc-discussion-cards";
  const MIN_LEN = 5;
  const MAX_LEN = 280;
  const MAX_CARDS = 1000;

  const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const keyOf = (topic, text) => `${topic}\u0000${clean(text).toLowerCase()}`;

  // ---------------------------------------------------------------- topics
  // Accepts the id ("gis"), label ("GIS"), full name, or the name without its
  // abbreviation ("Geospatial Information Systems"). Case and spacing ignored.
  function topicResolver(topics) {
    const map = new Map();
    const norm = (s) => clean(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
    for (const t of topics) {
      const names = [t.id, t.label, t.name, t.name.replace(/\s*\(.*?\)\s*/g, " ")];
      const abbr = t.name.match(/\(([^)]+)\)/);
      if (abbr) names.push(abbr[1]);
      if (t.id === "ecosystems") names.push("Ecosystems");
      if (t.id === "custom") names.push("Custom", "Mine", "Your cards");
      for (const n of names) map.set(norm(n), t.id);
      // singular/plural forgiveness (SOP / SOPs, Plan / Plans)
      for (const n of names) map.set(norm(n).replace(/s$/, ""), t.id);
    }
    return (value) => {
      const n = norm(value);
      return map.get(n) || map.get(n.replace(/s$/, "")) || null;
    };
  }

  // ---------------------------------------------------------------- export
  function toJSON(cards, topics) {
    const byId = Object.fromEntries(topics.map((t) => [t.id, t]));
    return JSON.stringify({
      app: APP_ID,
      version: 1,
      exported: new Date().toISOString(),
      cards: cards.map((c) => ({ topic: c.topic, topicName: byId[c.topic]?.name, text: c.text })),
    }, null, 2) + "\n";
  }

  // Cells that start with = + - @ could run as formulas in Excel, so they get
  // a leading apostrophe, which is removed again on import.
  function csvCell(v) {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCSV(cards, topics) {
    const byId = Object.fromEntries(topics.map((t) => [t.id, t]));
    const rows = [["topic", "prompt"]].concat(cards.map((c) => [byId[c.topic]?.name || c.topic, c.text]));
    // BOM so Excel opens it as UTF-8 (keeps curly quotes and apostrophes intact)
    return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  function csvTemplate(topics) {
    const example = topics.find((t) => t.id === "plans") || topics[0];
    return toCSV([
      { topic: example.id, text: "Your backup generator fails during a storm. What is your first call?" },
      { topic: "custom", text: "Write a prompt here. Use any topic name from the app, or My Cards." },
    ], topics);
  }

  // ---------------------------------------------------------------- parse
  function parseCSV(text) {
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
        } else cell += ch;
      } else if (ch === '"' && cell === "") q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  }

  const unFormula = (s) => (/^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s);

  function rowsFromCSV(text) {
    const rows = parseCSV(text);
    if (!rows.length) return [];
    const head = rows[0].map((h) => clean(h).toLowerCase());
    let ti = head.findIndex((h) => /^(topic|category|deck)$/.test(h));
    let pi = head.findIndex((h) => /^(prompt|text|question|card|discussion prompt)$/.test(h));
    let body = rows;
    if (ti >= 0 || pi >= 0) body = rows.slice(1);
    if (pi < 0) {
      // No prompt column named. With a topic column, the prompt is the other
      // one; with no header at all, one column = prompts only, else topic, prompt.
      if (ti >= 0) pi = ti === 0 ? 1 : 0;
      else if (rows[0].length === 1) pi = 0;
      else { ti = 0; pi = 1; }
    }
    return body.map((r) => ({ topic: ti >= 0 ? unFormula(r[ti] ?? "") : "", text: unFormula(r[pi] ?? "") }));
  }

  function rowsFromJSON(text) {
    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : Array.isArray(data?.cards) ? data.cards : null;
    if (!list) throw new Error("This JSON file has no list of cards in it.");
    return list.map((c) => (typeof c === "string" ? { topic: "", text: c }
      : { topic: c?.topic ?? c?.topicName ?? "", text: c?.text ?? c?.prompt ?? "" }));
  }

  /**
   * Turn a file's text into cards ready to merge.
   * existing: the user's current cards ({topic, text}) for duplicate checks.
   * Returns { cards, report } where report counts what happened to each row.
   */
  function importText(text, filename, topics, existing) {
    const resolve = topicResolver(topics);
    const src = String(text).replace(/^﻿/, "");
    const looksJSON = /\.json$/i.test(filename || "") || /^\s*[[{]/.test(src);
    let rows;
    try {
      rows = looksJSON ? rowsFromJSON(src) : rowsFromCSV(src);
    } catch (e) {
      throw new Error(looksJSON ? (e.message.startsWith("This JSON") ? e.message : "This file is not valid JSON.") : "This file could not be read as CSV.");
    }

    const seen = new Set((existing || []).map((c) => keyOf(c.topic, c.text)));
    const report = { added: 0, duplicates: 0, tooShort: 0, tooLong: 0, unknownTopic: 0, overLimit: 0, total: rows.length };
    const cards = [];
    for (const r of rows) {
      const body = clean(r.text);
      if (body.length < MIN_LEN) { report.tooShort++; continue; }
      if (body.length > MAX_LEN) { report.tooLong++; continue; }
      let topic = clean(r.topic) ? resolve(r.topic) : "custom";
      if (!topic) { topic = "custom"; report.unknownTopic++; }
      const k = keyOf(topic, body);
      if (seen.has(k)) { report.duplicates++; continue; }
      if (cards.length >= MAX_CARDS) { report.overLimit++; continue; }
      seen.add(k);
      cards.push({ topic, text: body });
    }
    report.added = cards.length;
    return { cards, report };
  }

  function summarize(report) {
    if (!report.total) return "That file has no cards in it.";
    const parts = [];
    parts.push(report.added ? `Added ${report.added} card${report.added === 1 ? "" : "s"}.` : "No new cards to add.");
    if (report.duplicates) parts.push(`${report.duplicates} ${report.duplicates === 1 ? "was" : "were"} already in your cards.`);
    if (report.unknownTopic) parts.push(`${report.unknownTopic} had a topic this app doesn't know, so ${report.unknownTopic === 1 ? "it went" : "they went"} into My Cards.`);
    const bad = report.tooShort + report.tooLong;
    if (bad) parts.push(`${bad} skipped (empty, too short, or over ${MAX_LEN} characters).`);
    if (report.overLimit) parts.push(`${report.overLimit} skipped: a file can add at most ${MAX_CARDS} cards.`);
    return parts.join(" ");
  }

  // ================================================================ agency links
  // An agency fills in a spreadsheet with one row per card and up to
  // MAX_LINKS links per card, saying where staff can find the answer.
  const MAX_LINKS = 3;

  // Accepts web addresses (with or without https://), email, phone, and
  // shared-drive paths. Anything else (javascript:, data:, ...) is rejected.
  function normalizeUrl(raw) {
    let s = String(raw ?? "").trim();
    if (!s) return "";
    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[a-z]:[\\/]/i.test(s);
    if (hasScheme) { /* use as is */ }
    else if (/^\\\\[^\\]/.test(s)) s = "file:" + s.replace(/\\/g, "/"); // \\server\share\file.pdf
    else if (/^[a-z]:[\\/]/i.test(s)) s = "file:///" + s.replace(/\\/g, "/"); // C:\folder\file.pdf
    else if (/^www\./i.test(s) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]|$)/i.test(s)) s = "https://" + s;
    else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) s = "mailto:" + s;
    let u;
    try { u = new URL(s); } catch { return null; }
    if (!["http:", "https:", "mailto:", "tel:", "file:"].includes(u.protocol)) return null;
    if ((u.protocol === "http:" || u.protocol === "https:") && !u.hostname.includes(".") && u.hostname !== "localhost") {
      // intranet names like http://sharepoint/ are fine, but plain words are not
      if (!/^https?:\/\//i.test(String(raw).trim())) return null;
    }
    return u.href;
  }

  function linkTitle(url) {
    try {
      const u = new URL(url);
      if (u.protocol === "mailto:") return decodeURIComponent(u.pathname);
      if (u.protocol === "tel:") return u.pathname;
      const file = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "");
      if (u.protocol === "file:" || /\.(pdf|docx?|xlsx?|pptx?)$/i.test(file)) return file || u.href;
      return u.hostname.replace(/^www\./, "");
    } catch { return url; }
  }

  // Template: every card, with any links it already has.
  // cards: [{ key, topic, text }]; links: { key: [{ text, url }] }
  function linksCSV(cards, links, topics) {
    const byId = Object.fromEntries(topics.map((t) => [t.id, t]));
    const head = ["card_id", "topic", "prompt"];
    for (let n = 1; n <= MAX_LINKS; n++) head.push(`link_${n}_text`, `link_${n}_url`);
    const rows = [head];
    for (const c of cards) {
      const row = [c.key, byId[c.topic]?.name || c.topic, c.text];
      const ls = links[c.key] || [];
      for (let n = 0; n < MAX_LINKS; n++) row.push(ls[n]?.text || "", ls[n]?.url || "");
      rows.push(row);
    }
    return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  // Works out which column is which from the header row.
  function linkColumns(header) {
    const norm = (h) => clean(h).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const cols = { id: -1, topic: -1, prompt: -1, links: [] };
    const slot = (n) => (cols.links[n] = cols.links[n] || { text: -1, url: -1 });
    header.forEach((h, i) => {
      const n = norm(h);
      let m;
      if (/^(card id|card|id|card number)$/.test(n)) cols.id = i;
      else if (/^(topic|category|deck)$/.test(n)) cols.topic = i;
      else if (/^(prompt|text|question|card text|discussion prompt)$/.test(n)) cols.prompt = i;
      else if ((m = n.match(/^(?:link|resource|reference)s? ?(\d)? ?(text|title|label|name|description)$/))) slot((+m[1] || 1) - 1).text = i;
      else if ((m = n.match(/^(?:(?:link|resource|reference)s? ?(\d)? ?(?:url|href|address|link|location)?|url ?(\d)?)$/))) slot((+(m[1] || m[2]) || 1) - 1).url = i;
    });
    cols.links = cols.links.filter(Boolean).slice(0, MAX_LINKS);
    return cols;
  }

  /**
   * Apply a links spreadsheet.
   * rows: arrays of cells; a cell is a string or { text, href } (Excel hyperlinks).
   * cards: every card that exists now, [{ key, topic, text, agency, links }].
   * Returns { links, newCards, edits, report }:
   *   links    - { key: [{ text, url }] } for every row that named a card (empty array = clear)
   *   newCards - rows with a prompt but no known card: [{ topic, text, links }]
   *   edits    - agency cards whose prompt text changed: { key: text }
   */
  function importLinks(rows, cards, topics) {
    const cellText = (c) => clean(typeof c === "object" && c ? c.text : c);
    const cellHref = (c) => (typeof c === "object" && c ? c.href || "" : "");
    if (!rows.length) throw new Error("That spreadsheet is empty.");
    const cols = linkColumns(rows[0].map(cellText));
    if (cols.prompt < 0 && cols.id < 0) throw new Error("Couldn't find a card_id or prompt column. Start from the downloaded template.");
    if (!cols.links.some((l) => l.url >= 0)) throw new Error("Couldn't find any link columns (link_1_url, link_1_text, ...). Start from the downloaded template.");

    const resolve = topicResolver(topics);
    const byKey = new Map(cards.map((c) => [String(c.key).toLowerCase(), c]));
    const byText = new Map(cards.map((c) => [keyOf(c.topic, c.text), c]));
    const byTextAny = new Map(cards.map((c) => [clean(c.text).toLowerCase(), c]));
    const links = {};
    const newCards = [];
    const edits = {};
    const report = { rows: 0, cardsLinked: 0, cleared: 0, linkCount: 0, newCards: 0, badUrls: [], skipped: 0 };

    rows.slice(1).forEach((row, idx) => {
      const rowNo = idx + 2;
      const get = (i) => (i >= 0 ? row[i] : "");
      const id = cellText(get(cols.id));
      const text = unFormula(cellText(get(cols.prompt)));
      const topicCell = cellText(get(cols.topic));
      const ls = [];
      cols.links.forEach((col, n) => {
        const urlCell = get(col.url);
        const rawUrl = cellText(urlCell);
        const title = unFormula(cellText(get(col.text)));
        // a hyperlink typed into the cell wins when the cell shows words, not an address
        let url = normalizeUrl(rawUrl);
        if (!url && cellHref(urlCell)) url = normalizeUrl(cellHref(urlCell));
        if (!url && !rawUrl && cellHref(get(col.text))) url = normalizeUrl(cellHref(get(col.text)));
        if (url) ls.push({ text: (title || linkTitle(url)).slice(0, 80), url });
        else if (rawUrl) report.badUrls.push(`row ${rowNo}, link ${n + 1}`);
      });
      if (!id && !text && !ls.length) return; // blank row
      report.rows++;

      let card = id ? byKey.get(id.toLowerCase()) : null;
      if (!card && text) {
        const tid = topicCell ? resolve(topicCell) : null;
        card = (tid && byText.get(keyOf(tid, text))) || byTextAny.get(text.toLowerCase());
      }
      if (card) {
        if (card.agency && text && clean(text) !== clean(card.text) && text.length >= MIN_LEN && text.length <= MAX_LEN) edits[card.key] = text;
        links[card.key] = (links[card.key] || []).concat(ls).slice(0, MAX_LINKS);
        return;
      }
      if (text.length >= MIN_LEN && text.length <= MAX_LEN) {
        newCards.push({ topic: (topicCell && resolve(topicCell)) || "custom", text, links: ls.slice(0, MAX_LINKS) });
        return;
      }
      report.skipped++;
    });

    for (const k of Object.keys(links)) {
      if (links[k].length) { report.cardsLinked++; report.linkCount += links[k].length; }
      else if (byKey.get(k.toLowerCase())?.links?.length) report.cleared++; // only count cards that had links
    }
    report.newCards = newCards.length;
    report.linkCount += newCards.reduce((n, c) => n + c.links.length, 0);
    return { links, newCards, edits, report };
  }

  function summarizeLinks(r) {
    const parts = [];
    parts.push(r.cardsLinked ? `Links set on ${r.cardsLinked} card${r.cardsLinked === 1 ? "" : "s"} (${r.linkCount} link${r.linkCount === 1 ? "" : "s"}).` : "No links found in that spreadsheet.");
    if (r.newCards) parts.push(`Added ${r.newCards} new agency card${r.newCards === 1 ? "" : "s"}.`);
    if (r.cleared) parts.push(`Removed links from ${r.cleared} card${r.cleared === 1 ? "" : "s"} whose link cells are now empty.`);
    if (r.badUrls.length) parts.push(`Skipped ${r.badUrls.length} link${r.badUrls.length === 1 ? "" : "s"} that ${r.badUrls.length === 1 ? "isn't a web address or file path" : "aren't web addresses or file paths"}: ${r.badUrls.slice(0, 5).join("; ")}${r.badUrls.length > 5 ? "; …" : ""}.`);
    if (r.skipped) parts.push(`${r.skipped} row${r.skipped === 1 ? "" : "s"} skipped: no matching card and no usable prompt.`);
    return parts.join(" ");
  }

  root.CardIO = {
    toJSON, toCSV, csvTemplate, importText, summarize, parseCSV, topicResolver, MAX_LEN,
    MAX_LINKS, normalizeUrl, linkTitle, linksCSV, importLinks, summarizeLinks,
  };
})(typeof window !== "undefined" ? window : globalThis);
