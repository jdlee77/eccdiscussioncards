// Reads the first worksheet of an Excel .xlsx file, or a .csv file, into rows
// of cells. No libraries: .xlsx is a zip of XML files, unpacked with the
// browser's built-in DecompressionStream and DOMParser.
// A cell is { text, href } where href is a hyperlink on the cell, if any.
(function (root) {
  "use strict";

  async function readSheetFile(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
    if (isZip || /\.xlsx$/i.test(file.name)) {
      if (!isZip) throw new Error("That file isn't a valid .xlsx workbook.");
      return readXlsx(bytes);
    }
    if (/\.(xls|numbers|ods)$/i.test(file.name)) {
      throw new Error("Save the spreadsheet as Excel Workbook (.xlsx) or CSV, then upload it again.");
    }
    const text = new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
    return root.CardIO.parseCSV(text).map((r) => r.map((t) => ({ text: t, href: "" })));
  }

  // ---------------------------------------------------------------- zip
  function unzipIndex(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("That file isn't a valid .xlsx workbook.");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = new Map();
    const dec = new TextDecoder();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const size = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      files.set(name.toLowerCase(), { method, size, local });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return { dv, files };
  }

  async function readEntry(bytes, zip, name) {
    const e = zip.files.get(name.toLowerCase());
    if (!e) return null;
    const { dv } = zip;
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const data = bytes.subarray(start, start + e.size);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method !== 8) throw new Error("This .xlsx uses a compression this app can't read. Try saving it as CSV.");
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  }

  // ---------------------------------------------------------------- xml helpers
  const parseXml = (s) => new DOMParser().parseFromString(s, "application/xml");
  const els = (node, name) => Array.from(node.getElementsByTagNameNS("*", name));
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relId = (el) => el.getAttributeNS(REL_NS, "id") || el.getAttribute("r:id");

  async function readRels(bytes, zip, path) {
    const xml = await readEntry(bytes, zip, path);
    const map = new Map();
    if (!xml) return map;
    for (const r of els(parseXml(xml), "Relationship")) map.set(r.getAttribute("Id"), r.getAttribute("Target"));
    return map;
  }

  function resolvePath(base, target) {
    if (target.startsWith("/")) return target.slice(1);
    const parts = base.split("/").slice(0, -1);
    for (const seg of target.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg !== ".") parts.push(seg);
    }
    return parts.join("/");
  }

  const colIndex = (ref) => {
    const letters = (ref.match(/^[A-Z]+/i) || ["A"])[0].toUpperCase();
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  // Text of a shared/inline string, skipping phonetic hints.
  const richText = (node) => els(node, "t")
    .filter((t) => !t.parentNode || t.parentNode.localName !== "rPh")
    .map((t) => t.textContent).join("");

  // =HYPERLINK("https://...", "Title") -> https://...
  const formulaLink = (f) => {
    const m = /HYPERLINK\(\s*"((?:[^"]|"")*)"/i.exec(f || "");
    return m ? m[1].replace(/""/g, '"') : "";
  };

  // ---------------------------------------------------------------- workbook
  async function readXlsx(bytes) {
    const zip = unzipIndex(bytes);
    const wbXml = await readEntry(bytes, zip, "xl/workbook.xml");
    if (!wbXml) throw new Error("That file isn't a valid .xlsx workbook.");
    const wbRels = await readRels(bytes, zip, "xl/_rels/workbook.xml.rels");
    const firstSheet = els(parseXml(wbXml), "sheet")[0];
    let sheetPath = "xl/worksheets/sheet1.xml";
    if (firstSheet && wbRels.get(relId(firstSheet))) sheetPath = resolvePath("xl/workbook.xml", wbRels.get(relId(firstSheet)));

    const shared = [];
    const ssXml = await readEntry(bytes, zip, "xl/sharedStrings.xml");
    if (ssXml) for (const si of els(parseXml(ssXml), "si")) shared.push(richText(si));

    const sheetXml = await readEntry(bytes, zip, sheetPath);
    if (!sheetXml) throw new Error("Couldn't find the first worksheet in that file.");
    const doc = parseXml(sheetXml);

    // hyperlinks inserted with Insert > Link live in the sheet's relationships
    const relsPath = sheetPath.replace(/([^/]+)$/, "_rels/$1.rels");
    const sheetRels = await readRels(bytes, zip, relsPath);
    const links = new Map();
    for (const h of els(doc, "hyperlink")) {
      const target = sheetRels.get(relId(h));
      if (target && h.getAttribute("ref")) links.set(h.getAttribute("ref").split(":")[0].toUpperCase(), target);
    }

    const rows = [];
    for (const row of els(doc, "row")) {
      const r = +row.getAttribute("r") || rows.length + 1;
      const cells = [];
      let next = 0;
      for (const c of els(row, "c")) {
        const ref = c.getAttribute("r");
        const i = ref ? colIndex(ref) : next;
        next = i + 1;
        const type = c.getAttribute("t");
        const v = els(c, "v")[0]?.textContent ?? "";
        let text;
        if (type === "s") text = shared[+v] ?? "";
        else if (type === "inlineStr") text = richText(c);
        else if (type === "b") text = v === "1" ? "TRUE" : "FALSE";
        else text = v;
        const href = (ref && links.get(ref.toUpperCase())) || formulaLink(els(c, "f")[0]?.textContent);
        cells[i] = { text, href };
      }
      for (let i = 0; i < cells.length; i++) if (!cells[i]) cells[i] = { text: "", href: "" };
      rows[r - 1] = cells;
    }
    return rows.filter(Boolean).filter((r) => r.some((c) => c.text.trim() || c.href));
  }

  root.SheetReader = { readSheetFile };
})(window);
