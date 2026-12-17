# release-stats

A one-page dashboard of how often every release of my GitHub repos is downloaded: per repo, per
version, and over time. Live at **<https://weili920.github.io/release-stats/>**, in English or
Traditional Chinese (following the browser).

- **All-time downloads that never shrink.** I keep only the newest release of each tool, and
  GitHub forgets the downloads of a deleted release. This records every release's count once a
  day, so a deleted version keeps its last count and the totals stay true.
- **Growth at a glance.** Downloads in the last 7 and 30 days, a trend line for all repos or one,
  and each repo's versions with when they were first and last seen.
- **No server, no keys.** A GitHub Actions run takes the daily snapshot into the `data` branch;
  the page is static on GitHub Pages. **Check live counts** asks the GitHub API from your browser
  for the numbers right now (not saved).
- **Anyone's live counts.** Type another GitHub user to see theirs (live only, no history), or
  open `?user=<name>`.

## Use it for your own repos

1. Fork this repo (or copy it), then in **Settings > Pages** choose **GitHub Actions** as the
   source.
2. Create the `data` branch with an empty history:
   ```sh
   git switch --orphan data
   echo '{"owner":"<you>","days":[]}' > history.json
   git add history.json && git commit -m "Start the history" && git push origin data
   git switch main
   ```
3. In **Actions > site**, press **Run workflow**. It records today's counts and publishes the page;
   after that it runs every day at 23:50 Taiwan time (`cron` and `SNAPSHOT_TZ` in
   `.github/workflows/site.yml`).

The owner is whoever owns the repo. Only public, non-fork repos with releases are counted; a
release's downloads are the sum of its assets' download counts (drafts left out).

GitHub turns off scheduled workflows after 60 days without activity; the workflow re-enables
itself on each run, and the page warns when the newest record is two or more days old. If that
happens, run the workflow once by hand.

## How it works

- [`tools/snapshot.mjs`](tools/snapshot.mjs) lists the owner's repos and their releases with the
  GitHub API and writes one line per day into `history.json`:
  `{"d":"2026-12-17","t":<ms>,"r":{"<repo>":{"<tag>":<downloads>}}}`. Running it twice on one day
  replaces that day.
- [`site/index.html`](site/index.html) is the whole page. It reads `data/history.json` (copied in
  by the workflow when it publishes), carries each release's highest count forward, and draws the
  numbers, the trend and the tables.
- [`.github/workflows/site.yml`](.github/workflows/site.yml): tests on every push and pull
  request; the daily snapshot; then the Pages deploy.

The full behavior is in [docs/PLAN.md](docs/PLAN.md).

## Develop

```powershell
node tests/snapshot.test.mjs   # the snapshot tool
node tests/page.test.js        # the page's logic
node tools/snapshot.mjs --owner <you> --file site/data/history.json   # real counts for a local look
```

Serve `site/` from any local web server to look at it (the page fetches `data/history.json`, which
a `file://` page can't).

## Disclaimer

Not affiliated with GitHub. Download counts are GitHub's numbers for release assets; they include
bots and repeated downloads.
