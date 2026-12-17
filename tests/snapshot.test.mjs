// Tests of tools/snapshot.mjs's pure functions. Run: node tests/snapshot.test.mjs
import assert from 'node:assert/strict';
import { releaseCounts, ownRepos, nextLink, parseHistory, upsertDay, formatHistory, dateIn } from '../tools/snapshot.mjs';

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

test('release counts add up every asset, drafts left out', () => {
  assert.deepEqual(releaseCounts([
    { tag_name: 'v1.1.0', assets: [{ download_count: 5 }, { download_count: 2 }] },
    { tag_name: 'v1.0.0', assets: [] },
    { tag_name: 'v2.0.0-beta', prerelease: true, assets: [{ download_count: 1 }] },
    { tag_name: 'v3.0.0', draft: true, assets: [{ download_count: 9 }] },
    { tag_name: '', assets: [{ download_count: 9 }] },
  ]), { 'v1.1.0': 7, 'v1.0.0': 0, 'v2.0.0-beta': 1 });
  assert.deepEqual(releaseCounts([]), {});
});

test('own repos: no forks, sorted', () => {
  assert.deepEqual(ownRepos([{ name: 'zeta' }, { name: 'fork', fork: true }, { name: 'alpha' }]), ['alpha', 'zeta']);
});

test('next page link', () => {
  assert.equal(nextLink('<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=5>; rel="last"'),
               'https://api.github.com/x?page=2');
  assert.equal(nextLink('<https://api.github.com/x?page=1>; rel="prev"'), null);
  assert.equal(nextLink(null), null);
});

test('history file: read, upsert, write', () => {
  assert.deepEqual(parseHistory('', 'me'), { owner: 'me', days: [] });
  assert.deepEqual(parseHistory('not json', 'me'), { owner: 'me', days: [] });
  let h = parseHistory('{"owner":"Me","days":[{"d":"2026-12-16","t":1,"r":{"a":{"v1":3}}}]}', 'other');
  assert.equal(h.owner, 'Me');
  h = upsertDay(h, { d: '2026-12-18', t: 3, r: { a: { v1: 5 } } });
  h = upsertDay(h, { d: '2026-12-17', t: 2, r: { a: { v1: 4 } } });
  h = upsertDay(h, { d: '2026-12-17', t: 9, r: { a: { v1: 4, v2: 1 } } });  // the same day again: replaced
  assert.deepEqual(h.days.map(d => d.d), ['2026-12-16', '2026-12-17', '2026-12-18']);
  assert.deepEqual(h.days[1], { d: '2026-12-17', t: 9, r: { a: { v1: 4, v2: 1 } } });
  const text = formatHistory(h);
  assert.equal(text.split('\n').length, 6, 'one line per day');
  assert.deepEqual(parseHistory(text, 'x'), h);
  assert.equal(formatHistory({ owner: 'x', days: [] }), '{"owner":"x","days":[\n\n]}\n');
  assert.deepEqual(parseHistory(formatHistory({ owner: 'x', days: [] }), 'y'), { owner: 'x', days: [] });
});

test('dates in a time zone', () => {
  const at = new Date(Date.UTC(2026, 11, 17, 17, 0));  // 01:00 the next day in Taiwan
  assert.equal(dateIn('Asia/Taipei', at), '2026-12-18');
  assert.equal(dateIn('UTC', at), '2026-12-17');
});

console.log(`${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
