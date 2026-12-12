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

  // ================================================================ pop-up notes
  // An agency can add free text to any card. Staff see it in a pop-up on the
  // game board. The spreadsheet has one row per card with a popup_text column.
  const MAX_NOTE = 2000;

  // Keep line breaks (they matter in notes), but tidy the rest.
  function cleanNote(s) {
    return String(s ?? "")
      .replace(/\r\n?/g, "\n")
      .split("\n").map((l) => l.replace(/[ \t ]+/g, " ").trimEnd()).join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // cards: [{ key, topic, text }]; notes: { key: text }
  function notesCSV(cards, notes, topics) {
    const byId = Object.fromEntries(topics.map((t) => [t.id, t]));
    const rows = [["card_id", "topic", "prompt", "popup_text"]];
    for (const c of cards) rows.push([c.key, byId[c.topic]?.name || c.topic, c.text, notes[c.key] || ""]);
    return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  function noteColumns(header) {
    const norm = (h) => clean(h).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const cols = { id: -1, topic: -1, prompt: -1, note: -1 };
    header.forEach((h, i) => {
      const n = norm(h);
      if (/^(card id|card|id|card number)$/.test(n)) cols.id = i;
      else if (/^(topic|category|deck)$/.test(n)) cols.topic = i;
      else if (/^(prompt|question|card text|discussion prompt)$/.test(n)) cols.prompt = i;
      else if (/^(popup text|pop up text|popup|pop up|notes?|agency notes?|info|information|details|answer|guidance)$/.test(n)) cols.note = i;
    });
    return cols;
  }

  /**
   * Apply a pop-up text spreadsheet.
   * rows: arrays of cells (strings, or { text } from an .xlsx).
   * cards: every card that exists now, [{ key, topic, text, agency, note }].
   * Returns { notes, newCards, edits, report }:
   *   notes    - { key: text } for every row that named a card ("" = clear)
   *   newCards - rows with a prompt but no matching card: [{ topic, text, note }]
   *   edits    - agency cards whose prompt text changed: { key: text }
   */
  function importNotes(rows, cards, topics) {
    const cellRaw = (c) => String(typeof c === "object" && c ? c.text : c ?? "");
    if (!rows.length) throw new Error("That spreadsheet is empty.");
    const cols = noteColumns(rows[0].map(cellRaw));
    if (cols.prompt < 0 && cols.id < 0) throw new Error("Couldn't find a card_id or prompt column. Start from the downloaded spreadsheet.");
    if (cols.note < 0) throw new Error("Couldn't find a popup_text column. Start from the downloaded spreadsheet.");

    const resolve = topicResolver(topics);
    const byKey = new Map(cards.map((c) => [String(c.key).toLowerCase(), c]));
    const byText = new Map(cards.map((c) => [keyOf(c.topic, c.text), c]));
    const byTextAny = new Map(cards.map((c) => [clean(c.text).toLowerCase(), c]));
    const notes = {};
    const newCards = [];
    const edits = {};
    const report = { set: 0, cleared: 0, unchanged: 0, newCards: 0, tooLong: [], skipped: 0 };

    rows.slice(1).forEach((row, idx) => {
      const rowNo = idx + 2;
      const get = (i) => (i >= 0 ? cellRaw(row[i]) : "");
      const id = clean(get(cols.id));
      const text = unFormula(clean(get(cols.prompt)));
      const topicCell = clean(get(cols.topic));
      let note = cleanNote(unFormula(get(cols.note)));
      if (!id && !text && !note) return; // blank row
      if (note.length > MAX_NOTE) { report.tooLong.push(`row ${rowNo}`); note = note.slice(0, MAX_NOTE).trimEnd(); }

      let card = id ? byKey.get(id.toLowerCase()) : null;
      if (!card && text) {
        const tid = topicCell ? resolve(topicCell) : null;
        card = (tid && byText.get(keyOf(tid, text))) || byTextAny.get(text.toLowerCase());
      }
      if (card) {
        if (card.agency && text && text !== clean(card.text) && text.length >= MIN_LEN && text.length <= MAX_LEN) edits[card.key] = text;
        notes[card.key] = notes[card.key] ? `${notes[card.key]}\n\n${note}`.trim() : note;
        return;
      }
      if (text.length >= MIN_LEN && text.length <= MAX_LEN) {
        newCards.push({ topic: (topicCell && resolve(topicCell)) || "custom", text, note });
        return;
      }
      report.skipped++;
    });

    for (const [k, v] of Object.entries(notes)) {
      const had = byKey.get(k.toLowerCase())?.note || "";
      if (v === had) report.unchanged++;
      else if (v) report.set++;
      else report.cleared++;
    }
    report.newCards = newCards.length;
    return { notes, newCards, edits, report };
  }

  function summarizeNotes(r) {
    const s = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const parts = [];
    parts.push(r.set ? `Pop-up text added or updated on ${s(r.set, "card", "cards")}.` : "No new pop-up text in that spreadsheet.");
    if (r.cleared) parts.push(`Removed pop-up text from ${s(r.cleared, "card", "cards")} whose cell is now empty.`);
    if (r.newCards) parts.push(`Added ${s(r.newCards, "new agency card", "new agency cards")}.`);
    if (r.tooLong.length) parts.push(`Shortened text over ${MAX_NOTE} characters: ${r.tooLong.slice(0, 5).join(", ")}${r.tooLong.length > 5 ? ", …" : ""}.`);
    if (r.skipped) parts.push(`${s(r.skipped, "row", "rows")} skipped: no matching card and no usable prompt.`);
    return parts.join(" ");
  }

  root.CardIO = {
    toJSON, toCSV, csvTemplate, importText, summarize, parseCSV, topicResolver, MAX_LEN,
    MAX_NOTE, cleanNote, notesCSV, importNotes, summarizeNotes,
  };
})(typeof window !== "undefined" ? window : globalThis);
