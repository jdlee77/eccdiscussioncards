// Tests for the agency links spreadsheet. Run with: node tests/links.test.js
const assert = require('assert');
global.window = {};
require('../js/cards.js');
require('../js/cardio.js');
const T = window.TOPICS, IO = window.CardIO;

// every card the app knows about
const cards = T.flatMap((t) => t.prompts.map((text, i) => ({ key: `${t.id}-${i + 1}`, topic: t.id, text })));
cards.push({ key: 'agency-1', topic: 'plans', text: 'Where is our backup center key?', agency: true });

// ---- URL handling
assert.strictEqual(IO.normalizeUrl('www.cisa.gov'), 'https://www.cisa.gov/');
assert.strictEqual(IO.normalizeUrl('county.gov/sops/radio.pdf'), 'https://county.gov/sops/radio.pdf');
assert.strictEqual(IO.normalizeUrl('\\\\srv\\SOPs\\radio.pdf'), 'file://srv/SOPs/radio.pdf');
assert.strictEqual(IO.normalizeUrl('ops@county.gov'), 'mailto:ops@county.gov');
assert.strictEqual(IO.normalizeUrl('mailto:ops@county.gov'), 'mailto:ops@county.gov');
assert.strictEqual(IO.normalizeUrl('http://intranet/sops'), 'http://intranet/sops');
for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<b>x', 'vbscript:x', 'just some words', 'ftp://x.org/a'])
  assert.strictEqual(IO.normalizeUrl(bad), null, bad);
assert.strictEqual(IO.linkTitle('https://www.county.gov/x'), 'county.gov');
assert.strictEqual(IO.linkTitle('file://srv/SOPs/Radio%20Plan.pdf'), 'Radio Plan.pdf');

// ---- template round trip: downloading and re-uploading unchanged changes nothing but keeps links
const links0 = { 'gis-1': [{ text: 'GIS SOP', url: 'https://county.gov/gis.pdf' }] };
const csv = IO.linksCSV(cards, links0, T);
const rows = IO.parseCSV(csv.replace(/^﻿/, ''));
assert.deepStrictEqual(rows[0], ['card_id', 'topic', 'prompt', 'link_1_text', 'link_1_url', 'link_2_text', 'link_2_url', 'link_3_text', 'link_3_url']);
assert.strictEqual(rows.length, cards.length + 1);
let r = IO.importLinks(rows, cards, T);
assert.deepStrictEqual(r.links['gis-1'], links0['gis-1']);
assert.deepStrictEqual(r.links['sops-1'], []);          // empty row = no links
assert.strictEqual(r.newCards.length, 0);
assert.strictEqual(r.report.cardsLinked, 1);
assert.strictEqual(r.report.cleared, 0); // cards that never had links aren't "cleared"
const withLinks = cards.map((c) => (c.key === 'sops-1' ? { ...c, links: [{ text: 'x', url: 'https://x.org' }] } : c));
assert.strictEqual(IO.importLinks(rows, withLinks, T).report.cleared, 1);

// ---- filled-in sheet: ids, prompt matching, Excel hyperlink cells, new cards, bad URLs
const sheet = [
  ['Card ID', 'Topic', 'Prompt', 'Link 1 Text', 'Link 1 URL', 'Link 2 Text', 'Link 2 URL'],
  ['sops-2', '', '', 'Officer status SOP', 'county.gov/sop/status.pdf', 'Supervisor', 'sup@county.gov'],
  ['', 'GIS', cards.find((c) => c.key === 'gis-4').text, 'Z-axis guide', { text: 'Z-axis guide (click)', href: 'https://county.gov/z' }],
  ['', 'Cybersecurity', 'Who is our CISO and how do we reach them after hours?', 'CISO contacts', '\\\\files\\IT\\ciso.docx'],
  ['', 'Bogus topic', 'An agency card with a topic we do not know about', '', ''],
  ['plans-1', '', '', 'Bad', 'javascript:alert(1)', 'Good', 'https://ok.example.org'],
  ['agency-1', 'Plans', 'Where is the backup center key kept?', 'Key log', 'https://county.gov/keys'],
  ['', '', '', '', ''],
  ['nope-99', '', 'hi', '', ''],
];
r = IO.importLinks(sheet, cards, T);
assert.deepStrictEqual(r.links['sops-2'], [
  { text: 'Officer status SOP', url: 'https://county.gov/sop/status.pdf' },
  { text: 'Supervisor', url: 'mailto:sup@county.gov' }]);
assert.deepStrictEqual(r.links['gis-4'], [{ text: 'Z-axis guide', url: 'https://county.gov/z' }]);
assert.deepStrictEqual(r.links['plans-1'], [{ text: 'Good', url: 'https://ok.example.org/' }]);
assert.deepStrictEqual(r.links['agency-1'], [{ text: 'Key log', url: 'https://county.gov/keys' }]);
assert.strictEqual(r.edits['agency-1'], 'Where is the backup center key kept?');
assert.deepStrictEqual(r.newCards.map((c) => c.topic), ['cyber', 'custom']);
assert.deepStrictEqual(r.newCards[0].links, [{ text: 'CISO contacts', url: 'file://files/IT/ciso.docx' }]);
assert.deepStrictEqual(r.report.badUrls, ['row 6, link 1']);
assert.strictEqual(r.report.skipped, 1);
assert(/Links set on 4 cards/.test(IO.summarizeLinks(r.report)), IO.summarizeLinks(r.report));

// ---- =HYPERLINK cells, title defaults, 3-link cap, a single "URL" column
r = IO.importLinks([
  ['prompt', 'url', 'link 2', 'link 3', 'link 4'],
  [cards[0].text, 'https://a.org/x.pdf', 'https://b.org', 'www.c.org', 'https://d.org'],
], cards, T);
assert.deepStrictEqual(r.links['sops-1'].map((l) => l.text), ['x.pdf', 'b.org', 'c.org']);

// ---- files that aren't link spreadsheets
assert.throws(() => IO.importLinks([], cards, T), /empty/);
assert.throws(() => IO.importLinks([['foo', 'bar'], ['1', '2']], cards, T), /card_id or prompt/);
assert.throws(() => IO.importLinks([['card_id', 'prompt'], ['gis-1', 'x']], cards, T), /link columns/);

// ---- formula-escaped cells come back clean
const tricky = [{ key: 'gis-1', topic: 'gis', text: cards.find((c) => c.key === 'gis-1').text }];
const csv2 = IO.linksCSV(tricky, { 'gis-1': [{ text: '=Map viewer', url: 'https://maps.example.org' }] }, T);
r = IO.importLinks(IO.parseCSV(csv2.replace(/^﻿/, '')), cards, T);
assert.strictEqual(r.links['gis-1'][0].text, '=Map viewer');

console.log('all links tests passed');
