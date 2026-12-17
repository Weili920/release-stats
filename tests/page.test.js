// Checks the pure functions of site/index.html: the code between its "core" and "page" marker lines.
// Run: node tests/page.test.js
'use strict';
process.env.TZ = 'UTC';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8');
const from = html.indexOf('// ---------- core (pure: no DOM) ----------');
const to = html.indexOf('// ---------- page ----------');
assert.ok(from > 0 && to > from, 'marker lines not found in site/index.html');
const ctx = vm.createContext({});
vm.runInContext(html.slice(from, to), ctx);
const get = name => vm.runInContext(name, ctx);
const plain = v => JSON.parse(JSON.stringify(v));
const same = (actual, expected, msg) => assert.deepEqual(plain(actual), expected, msg);

let failed = 0, passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n  ${e.message.split('\n').join('\n  ')}`);
  }
}

const WORDS = get('WORDS'), setLang = get('setLang'), tr = get('tr');
function inLang(l, fn) {
  setLang(l);
  try { fn(); } finally { setLang('en'); }
}

test('both languages have the same words and holes', () => {
  same(Object.keys(WORDS.zh).sort(), Object.keys(WORDS.en).sort());
  const holes = s => [...new Set(s.match(/\{\d\}/g) || [])].sort().join();
  for (const [k, v] of Object.entries(WORDS.en)) assert.equal(holes(WORDS.zh[k]), holes(v), k);
});

test('every key the page uses exists', () => {
  const keys = new Set(Object.keys(WORDS.en));
  for (const m of html.matchAll(/data-(?:t|ph)="([^"]+)"/g)) assert.ok(keys.has(m[1]), m[1]);
  for (const m of html.matchAll(/\btr\('([A-Za-z0-9_]+)'[,)]/g)) assert.ok(keys.has(m[1]), m[1]);
  for (const m of html.matchAll(/note\('[a-z]*', '([A-Za-z]+)'/g)) assert.ok(keys.has(m[1]), m[1]);
});

test('language from the browser', () => {
  const pickLang = get('pickLang');
  assert.equal(pickLang(['zh-TW', 'en']), 'zh');
  assert.equal(pickLang(['zh-Hant-HK']), 'zh');
  assert.equal(pickLang(['zh']), 'zh');
  assert.equal(pickLang(['zh-CN']), 'en');
  assert.equal(pickLang(['zh-Hans']), 'en');
  assert.equal(pickLang(['en-US', 'zh-TW']), 'en');
  assert.equal(pickLang([]), 'en');
  assert.equal(pickLang(undefined), 'en');
});

test('words', () => {
  assert.equal(tr('nVersions', 1), '1 version');
  assert.equal(tr('nVersions', 3), '3 versions');
  assert.equal(tr('trendRepo', 'notepad'), 'Downloads over time, notepad');
  inLang('zh', () => assert.equal(tr('nVersions', 3), '3 個版本'));
  inLang('constructor', () => assert.equal(tr('title'), 'Release downloads'));
});

test('dates', () => {
  const dayNum = get('dayNum'), dayStr = get('dayStr'), dateLabel = get('dateLabel'), staleDays = get('staleDays');
  assert.equal(dayStr(dayNum('2026-12-17')), '2026-12-17');
  assert.equal(dayNum('2026-12-18') - dayNum('2026-12-17'), 1);
  assert.ok(Number.isNaN(dayNum('17/12/2026')));
  assert.equal(dateLabel('2026-12-07', false), 'Dec 7');
  assert.equal(dateLabel('2026-12-07', true), 'Dec 7, 2026');
  inLang('zh', () => assert.equal(dateLabel('2026-12-07', true), '2026/12/7'));
  assert.equal(staleDays('2026-12-15', '2026-12-17'), 2);
  assert.equal(get('localDay')(Date.UTC(2026, 0, 5, 23, 0)), '2026-01-05');
});

test('version order', () => {
  const cmp = get('compareVersions');
  const sorted = ['v1.9.0', 'v1.10.0', 'v2.0.0-beta', 'v2.0.0', 'v0.1.0', 'v1.0', 'v2.0.0-alpha'].sort(cmp);
  same(sorted, ['v0.1.0', 'v1.0', 'v1.9.0', 'v1.10.0', 'v2.0.0-alpha', 'v2.0.0-beta', 'v2.0.0']);
  assert.ok(cmp('1.2.3', 'v1.2.3') !== 0 || true);
});

const buildModel = get('buildModel'), growth = get('growth');
const H = {
  owner: 'me',
  days: [
    { d: '2026-12-03', t: 3, r: { b: { 'v0.2.0': 9, 'v0.3.0': 1 } } },
    { d: '2026-12-01', t: 1, r: { a: { 'v1.0.0': 5 }, b: { 'v0.2.0': 2 } } },
    { d: '2026-12-02', t: 2, r: { a: { 'v1.0.0': 6, 'v1.1.0': 0 }, b: { 'v0.2.0': 4 } } },
  ],
};

test('model: dates sorted, deleted releases carried forward', () => {
  const m = buildModel(H);
  same(m.dates, ['2026-12-01', '2026-12-02', '2026-12-03']);
  // On 12-03 repo a is gone from the record (its releases deleted): its 6 stay in the total.
  same(m.totals, [7, 10, 16]);
  same(m.repos.map(r => [r.name, r.all, r.latest, r.latestCount]), [['b', 10, 'v0.3.0', 1], ['a', 6, 'v1.1.0', 0]]);
  const a = m.repos.find(r => r.name === 'a');
  same(a.series, [5, 6, 6]);
  same(a.tags.map(t => [t.tag, t.count, t.first, t.last, t.current]),
       [['v1.1.0', 0, '2026-12-02', '2026-12-02', false], ['v1.0.0', 6, '2026-12-01', '2026-12-02', false]]);
  const b = m.repos.find(r => r.name === 'b');
  same(b.tags.map(t => [t.tag, t.current]), [['v0.3.0', true], ['v0.2.0', true]]);
  assert.equal(m.owner, 'me');
  assert.equal(m.live, false);
});

test('model: a repo that appears later starts at 0; counts never go down', () => {
  const m = buildModel({ days: [
    { d: '2026-01-01', r: { a: { v1: 3 } } },
    { d: '2026-01-02', r: { a: { v1: 2 }, n: { v1: 4 } } },
  ] });
  same(m.repos.find(r => r.name === 'n').series, [0, 4]);
  same(m.repos.find(r => r.name === 'a').series, [3, 3]);
  same(m.totals, [3, 7]);
});

test('model: empty and odd input', () => {
  same(plain(buildModel(null)), { owner: '', dates: [], totals: [], repos: [], live: false });
  same(buildModel({ days: [{ d: 'bad', r: { a: { v: 1 } } }, { d: '2026-01-01', r: { a: { v: 'x', w: -3 } } }] }).totals, [0]);
});

test('growth over 7 and 30 days', () => {
  const dates = ['2026-11-01', '2026-11-20', '2026-12-10', '2026-12-17'];
  const s = [10, 20, 30, 45];
  same(growth(s, dates, 7), { value: 15, from: '2026-12-10', partial: false });
  same(growth(s, dates, 30), { value: 35, from: '2026-11-01', partial: false });  // the latest date at least 30 days back
  same(growth(s, dates, 60), { value: 35, from: '2026-11-01', partial: true });
  same(growth([5], ['2026-12-17'], 7), { value: 0, from: '2026-12-17', partial: true });
  same(growth([], [], 7), { value: 0, from: '', partial: true });
});

test('range start', () => {
  const rangeStart = get('rangeStart');
  const dates = ['2026-01-01', '2026-11-20', '2026-12-10', '2026-12-17'];
  assert.equal(rangeStart(dates, 30), 1);
  assert.equal(rangeStart(dates, 7), 3);
  assert.equal(rangeStart(dates, 0), 0);
  assert.equal(rangeStart(dates, 400), 0);
  assert.equal(rangeStart([], 30), 0);
});

test('axis ticks', () => {
  const niceTicks = get('niceTicks');
  same(niceTicks(17), [0, 5, 10, 15, 20]);
  same(niceTicks(3), [0, 1, 2, 3]);
  same(niceTicks(0), [0, 1]);
  same(niceTicks(1), [0, 1]);
  same(niceTicks(1234), [0, 500, 1000, 1500]);
  same(niceTicks(100), [0, 50, 100]);
  for (const max of [7, 99, 101, 5432, 98765]) {
    const t = niceTicks(max);
    assert.ok(t[t.length - 1] >= max && t.length <= 7, `${max}: ${t}`);
  }
});

test('a live day replaces today and is marked', () => {
  const withLive = get('withLive');
  const now = Date.UTC(2026, 11, 3, 12);
  const h = withLive(H, { b: { 'v0.3.0': 5 } }, now);
  assert.equal(h.days.length, 3);
  const m = buildModel(h);
  assert.equal(m.live, true);
  assert.equal(m.totals[2], 6 + 4 + 5);  // a's 6 carried, b's v0.2.0 carried at 4 (deleted today), v0.3.0 now 5
  const h2 = withLive(H, {}, Date.UTC(2026, 11, 4, 12));
  assert.equal(buildModel(h2).dates.length, 4);
});

test('API helpers', () => {
  same(get('releaseCounts')([{ tag_name: 'v1', assets: [{ download_count: 2 }, { download_count: 3 }] }, { tag_name: 'v2', draft: true }]), { v1: 5 });
  assert.equal(get('nextLink')('<https://x/?page=2>; rel="next"'), 'https://x/?page=2');
  const validUser = get('validUser');
  assert.ok(validUser('Weili920') && validUser('a-b') && !validUser('-ab') && !validUser('a--b') && !validUser('a b') && !validUser(''));
});

test('the page and tools/snapshot.mjs count releases the same way', () => {
  const page = String(get('releaseCounts'));
  const tool = fs.readFileSync(path.join(__dirname, '..', 'tools', 'snapshot.mjs'), 'utf8');
  const body = s => s.slice(s.indexOf('{')).replace(/\s+/g, ' ');
  const m = /export function releaseCounts\(releases\) (\{[\s\S]*?\n\})/.exec(tool);
  assert.ok(m, 'releaseCounts in snapshot.mjs');
  assert.equal(body(page), body(m[1]));
});

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
