# release-stats — plan

A static dashboard (GitHub Pages) of the download counts of every release of the repo owner's
public repos, with a daily history kept by GitHub Actions in the `data` branch, so counts survive
the deletion of old releases.

## v0.1 (2026-12-17)

### Daily snapshot
- `tools/snapshot.mjs --owner <name> --file <history.json> [--date YYYY-MM-DD]`: lists the owner's
  repos (`/users/<owner>/repos?type=owner`, forks left out), then each repo's releases
  (`/repos/<owner>/<repo>/releases`), following `Link: rel="next"` pages, 100 at a time.
- A release's count is the sum of its assets' `download_count`; drafts and releases without a tag
  are left out; pre-releases count. Repos without releases are left out of the day.
- The day is the date in `SNAPSHOT_TZ` (default `Asia/Taipei`). A second run on the same date
  replaces that day. Days stay in date order.
- `GITHUB_TOKEN`, when set, is sent for the higher rate limit; the API is otherwise unauthenticated.
- The file is `{"owner":"…","days":[` then one JSON object per line, `]}`: a day's change is one
  line in git.

### Workflow (`.github/workflows/site.yml`)
- `test`: on pushes to `main` and pull requests, and before the other jobs: both test files.
- `snapshot`: daily at 15:50 UTC (23:50 Taiwan) and on **Run workflow**: fetches the `data` branch,
  runs the snapshot into its `history.json`, commits ("Snapshot <date>") and pushes when it
  changed. Then it re-enables the workflow (GitHub disables schedules after 60 days without
  activity).
- `deploy`: after `test` (and `snapshot` when it ran and didn't fail), on `main` only: copies the
  `data` branch's `history.json` to `site/data/` and publishes `site/` to Pages.

### The page
- Language: the browser's first language (Traditional Chinese for zh-Hant/TW/HK/MO and plain zh,
  else English); the footer switches it, remembered in `localStorage`.
- Reading the history: days sorted by date; for each release the highest count seen so far is
  kept, also after the release is deleted (it no longer appears in newer days). A repo's count on
  a day is the sum of its releases' kept counts; the total is the sum over repos. Totals never go
  down. A repo first seen later counts 0 before that.
- Tiles: all-time downloads (the newest total), the growth in the last 7 and 30 days (the newest
  total minus the total on the latest date at least that many days earlier; with a shorter
  history, since the first record, said so), repos with releases and their number of versions.
- Trend: one line (the total, or the repo chosen in the picker or by clicking its row) for the
  last 30 or 90 days, a year, or all (remembered). Y axis from 0 in 1/2/5 steps, up to six date
  labels, the newest value labeled at the end. Hovering (or focusing the chart and using ←/→)
  shows a crosshair and the date's value and its growth that day. A single day shows one point and
  says the line builds up daily.
- By repo: a table sorted by all-time downloads, with a bar per repo (one color, scaled to the
  largest), its latest version (the highest version still present, else the highest ever) and that
  version's count, and the growth over 7 and 30 days (30 days hidden on phones). The repo name
  links to its releases. Clicking a row picks the repo (again unpicks it) and lists its versions:
  count, first and last date seen, current or deleted.
- Check live counts: asks the GitHub API from the browser (unauthenticated, 60 requests an hour per
  network; the answer is kept 10 minutes in `sessionStorage`) and adds today as a live day, marked
  `*` on the axis and "live, not saved" in the tooltip. A used-up rate limit says when to try
  again; an unknown user says so.
- Another user: the header field (or `?user=<name>`) opens that user's live counts only, unless it
  is the history's owner.
- A warning shows when the newest record is two or more days old, or when there is no history.
- Layout: up to 1080 px wide; on phones the tiles go two by two and the table drops columns.
