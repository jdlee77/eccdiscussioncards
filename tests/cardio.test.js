// Tests for card import/export. Run with: node tests/cardio.test.js
const assert = require('assert');
global.window = {};
require('../js/cards.js');
require('../js/cardio.js');
const T = window.TOPICS, IO = window.CardIO;
const cards = [
  { topic: 'gis', text: 'Where do "callers" say, they are?' },
  { topic: 'custom', text: '=SUM(A1) is not a formula here' },
  { topic: 'ecosystems', text: 'Line one\nline two, with comma' },
  { topic: 'sops', text: '- starts with dash and has ’curly’ quotes' },
];
// CSV round trip
const csv = IO.toCSV(cards, T);
assert(csv.startsWith('﻿topic,prompt'));
assert(csv.includes("\"'=SUM(A1) is not a formula here\"") || csv.includes("'=SUM(A1)"));
let r = IO.importText(csv, 'x.csv', T, []);
assert.deepStrictEqual(r.cards.map(c=>c.topic), ['gis','custom','ecosystems','sops']);
assert.strictEqual(r.cards[1].text, '=SUM(A1) is not a formula here');
assert.strictEqual(r.cards[2].text, 'Line one line two, with comma');
assert.strictEqual(r.cards[3].text, '- starts with dash and has ’curly’ quotes');
// JSON round trip + duplicates against existing
const json = IO.toJSON(cards, T);
r = IO.importText(json, 'x.json', T, [{ topic: 'gis', text: 'where do "callers"   say, they are?' }]);
assert.strictEqual(r.report.added, 3); assert.strictEqual(r.report.duplicates, 1);
// duplicates within file
r = IO.importText('topic,prompt\nGIS,Same prompt here\ngis,same prompt  here\n', 'a.csv', T, []);
assert.strictEqual(r.report.added, 1); assert.strictEqual(r.report.duplicates, 1);
// topic aliases, unknown, too short, too long, no header, single column, alt header names
r = IO.importText('Category,Question\nSOP,Alias test one\nTraining and Exercises,Alias test two\nGeospatial Information Systems,Alias three\nEcosystems,Alias four\nBogus Topic,Unknown topic card\nPlans,hi\nPlans,' + 'x'.repeat(281) + '\n', 'b.csv', T, []);
assert.deepStrictEqual(r.cards.map(c=>c.topic), ['sops','training','gis','ecosystems','custom']);
assert.strictEqual(r.report.unknownTopic, 1); assert.strictEqual(r.report.tooShort, 1); assert.strictEqual(r.report.tooLong, 1);

r = IO.importText('Resources,No header row card\nMy Cards,Another one here', 'c.csv', T, []);
assert.deepStrictEqual(r.cards.map(c=>c.topic), ['resources','custom']);
r = IO.importText('Just one column prompt\nSecond single col', 'd.csv', T, []);
assert.deepStrictEqual(r.cards.map(c=>c.topic), ['custom','custom']);
// JSON plain array of strings and objects with prompt key
r = IO.importText('["A plain string card", {"topic":"PLANs","prompt":"Object with prompt key"}]', 'e.json', T, []);
assert.deepStrictEqual(r.cards.map(c=>c.topic), ['custom','plans']);
// bad files
assert.throws(() => IO.importText('{not json', 'f.json', T, []), /not valid JSON/);
assert.throws(() => IO.importText('{"foo":1}', 'g.json', T, []), /no list of cards/);
r = IO.importText('', 'h.csv', T, []); assert.strictEqual(IO.summarize(r.report), 'That file has no cards in it.');
// template imports cleanly
r = IO.importText(IO.csvTemplate(T), 't.csv', T, []); assert.strictEqual(r.report.added, 2);
// Windows CRLF + quoted CRLF
r = IO.importText('topic,prompt\r\nGIS,"multi\r\nline card"\r\n', 'w.csv', T, []); assert.strictEqual(r.cards[0].text, 'multi line card');
console.log('all cardio tests passed');
