// Records today's download counts of every release of an owner's public repos into a history file.
// Run by .github/workflows/site.yml once a day; by hand:
//   node tools/snapshot.mjs --owner Weili920 --file history.json [--date 2026-12-17]
// GITHUB_TOKEN (optional) raises the API's rate limit from 60 to 1000+ requests an hour.
//
// history.json: { "owner": "...", "days": [ { "d": "YYYY-MM-DD", "t": ms, "r": { repo: { tag: count } } } ] }
// A day holds the releases that exist that day; the page carries a deleted release's last count
// forward, so totals never drop when old releases are deleted.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// ---------- pure ----------
// A repo's releases -> { tag: downloads of all its assets }. Drafts don't count.
export function releaseCounts(releases) {
  const out = {};
  for (const r of releases) {
    if (r.draft || !r.tag_name) continue;
    out[r.tag_name] = (out[r.tag_name] || 0) + (r.assets || []).reduce((n, a) => n + (Number(a.download_count) || 0), 0);
  }
  return out;
}

// The repos worth asking about: the owner's own, not forks.
export function ownRepos(repos) {
  return repos.filter(r => !r.fork).map(r => r.name).sort((a, b) => a.localeCompare(b));
}

// The URL of the next page in a Link header, or null.
export function nextLink(link) {
  const m = /<([^>]+)>;\s*rel="next"/.exec(link || '');
  return m ? m[1] : null;
}

// A history object from a file's text; a fresh one for `owner` when empty or unreadable.
export function parseHistory(text, owner) {
  try {
    const h = JSON.parse(text);
    if (h && Array.isArray(h.days)) return { owner: h.owner || owner, days: h.days };
  } catch {}
  return { owner, days: [] };
}

// `history` with `day` in it: a day with the same date is replaced (the newest count wins), and
// days stay in date order.
export function upsertDay(history, day) {
  const days = history.days.filter(x => x.d !== day.d).concat([day]);
  days.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  return { ...history, days };
}

// The file's text: one line per day, so a day's change is one line in git.
export function formatHistory(h) {
  return `{"owner":${JSON.stringify(h.owner)},"days":[\n${h.days.map(d => JSON.stringify(d)).join(',\n')}\n]}\n`;
}

// Today in a time zone, as YYYY-MM-DD.
export function dateIn(timeZone, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(at).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// ---------- GitHub ----------
async function getAll(url, token) {
  const out = [];
  for (let next = url; next;) {
    const res = await fetch(next, {
      headers: {
        Accept: 'application/vnd.github+json', 'User-Agent': 'release-stats', 'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${next}: ${(await res.text()).slice(0, 200)}`);
    out.push(...(await res.json()));
    next = nextLink(res.headers.get('link'));
  }
  return out;
}

// Today's counts: { repo: { tag: count } }, repos without releases left out.
export async function snapshot(owner, token) {
  const repos = ownRepos(await getAll(`https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=100&type=owner`, token));
  const r = {};
  for (const name of repos) {
    const counts = releaseCounts(await getAll(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases?per_page=100`, token));
    if (Object.keys(counts).length) r[name] = counts;
  }
  return r;
}

function arg(name) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const owner = arg('owner') || process.env.GITHUB_REPOSITORY_OWNER;
  const file = arg('file') || 'history.json';
  if (!owner) throw new Error('--owner is needed');
  const date = arg('date') || dateIn(process.env.SNAPSHOT_TZ || 'Asia/Taipei');
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const r = await snapshot(owner, process.env.GITHUB_TOKEN);
  const h = upsertDay(parseHistory(old, owner), { d: date, t: Date.now(), r });
  fs.writeFileSync(file, formatHistory(h));
  const total = Object.values(r).reduce((n, tags) => n + Object.values(tags).reduce((a, b) => a + b, 0), 0);
  console.log(`${owner} ${date}: ${Object.keys(r).length} repos with releases, ${total} downloads now -> ${file}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
