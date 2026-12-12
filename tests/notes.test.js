// Tests for the pop-up text spreadsheet. Run with: node tests/notes.test.js
const assert = require('assert');
global.window = {};
require('../js/cards.js');
require('../js/cardio.js');
const T = window.TOPICS, IO = window.CardIO;

const cards = T.flatMap((t) => t.prompts.map((text, i) => ({ key: `${t.id}-${i + 1}`, topic: t.id, text })));
cards.push({ key: 'agency-1', topic: 'plans', text: 'Where is our backup center key?', agency: true });

// ---- cleanNote keeps line breaks, tidies spaces
assert.strictEqual(IO.cleanNote('  SOP 4.2\r\n\r\n\r\n- Binder A   \n- Call x123 \t '), 'SOP 4.2\n\n- Binder A\n- Call x123');

// ---- template round trip changes nothing
const notes0 = { 'gis-1': 'GIS SOP 7.1, page 4.\nAsk the GIS coordinator (ext. 2210).' };
const csv = IO.notesCSV(cards, notes0, T);
const rows = IO.parseCSV(csv.replace(/^﻿/, ''));
assert.deepStrictEqual(rows[0], ['card_id', 'topic', 'prompt', 'popup_text']);
assert.strictEqual(rows.length, cards.length + 1);
let r = IO.importNotes(rows, cards.map((c) => ({ ...c, note: notes0[c.key] || '' })), T);
assert.strictEqual(r.notes['gis-1'], notes0['gis-1']);
assert.strictEqual(r.report.set, 0);
assert.strictEqual(r.report.unchanged, cards.length);
assert.strictEqual(r.newCards.length, 0);

// ---- filled-in sheet: ids, prompt matching, new cards, clearing, too long, formulas
const long = 'x'.repeat(2100);
const sheet = [
  ['Card ID', 'Topic', 'Prompt', 'Pop-up text'],
  ['sops-2', '', '', 'Status check SOP 3.4.\n\n- Try the radio twice\n- Then notify the shift supervisor'],
  ['', 'GIS', cards.find((c) => c.key === 'gis-4').text, { text: 'Z-axis: see the GIS binder, tab 6.' }],
  ['', 'Cybersecurity', 'Who is our CISO and how do we reach them after hours?', 'IT on-call list is on the supervisor desk.'],
  ['', 'Bogus topic', 'An agency card with a topic we do not know about', ''],
  ['plans-1', '', '', long],
  ['agency-1', 'Plans', 'Where is the backup center key kept?', "'=Lockbox code is with the director"],
  ['gis-1', '', '', ''],
  ['', '', '', ''],
  ['nope-99', '', 'hi', 'orphan'],
];
r = IO.importNotes(sheet, cards.map((c) => ({ ...c, note: c.key === 'gis-1' ? 'old note' : '' })), T);
assert.strictEqual(r.notes['sops-2'], 'Status check SOP 3.4.\n\n- Try the radio twice\n- Then notify the shift supervisor');
assert.strictEqual(r.notes['gis-4'], 'Z-axis: see the GIS binder, tab 6.');
assert.strictEqual(r.notes['plans-1'].length, 2000);
assert.strictEqual(r.notes['agency-1'], '=Lockbox code is with the director');
assert.strictEqual(r.edits['agency-1'], 'Where is the backup center key kept?');
assert.strictEqual(r.notes['gis-1'], '');
assert.deepStrictEqual(r.newCards.map((c) => [c.topic, c.note]), [['cyber', 'IT on-call list is on the supervisor desk.'], ['custom', '']]);
assert.deepStrictEqual(r.report.tooLong, ['row 6']);
assert.strictEqual(r.report.cleared, 1);
assert.strictEqual(r.report.set, 4);
assert.strictEqual(r.report.skipped, 1);
assert(/added or updated on 4 cards/.test(IO.summarizeNotes(r.report)), IO.summarizeNotes(r.report));

// ---- multi-line text with commas and quotes survives CSV both ways
const tricky = { 'gis-2': 'Line one, with comma\n"Quoted" line two\n=not a formula' };
const back = IO.importNotes(IO.parseCSV(IO.notesCSV(cards.filter((c) => c.key === 'gis-2'), tricky, T).replace(/^﻿/, '')), cards, T);
assert.strictEqual(back.notes['gis-2'], tricky['gis-2']);

// ---- not a notes spreadsheet
assert.throws(() => IO.importNotes([], cards, T), /empty/);
assert.throws(() => IO.importNotes([['foo', 'bar'], ['1', '2']], cards, T), /card_id or prompt/);
assert.throws(() => IO.importNotes([['card_id', 'prompt'], ['gis-1', 'x']], cards, T), /popup_text/);

console.log('all notes tests passed');
