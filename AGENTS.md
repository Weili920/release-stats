# AGENTS.md

Project notes for coding agents. The full notes (in Traditional Chinese) are in [CLAUDE.md](CLAUDE.md);
the shared rules for every project here are in the parent folder's `CLAUDE.md`, and the parallel-work
rules in `../.automation/README.md`.

- This is a web page, not a C++ desktop app: no exe, no `build.ps1`, no Release. A push to `main`
  runs the tests and `.github/workflows/site.yml` publishes `site/` to GitHub Pages.
- The history lives in `history.json` on the `data` branch, written once a day by the `snapshot`
  job (`tools/snapshot.mjs`); `deploy` copies it into `site/data/`. Never commit it to `main`.
- `site/index.html` is the whole page; its pure section (between the `core` and `page` marker
  lines) is tested by `node tests/page.test.js`. `node tests/snapshot.test.mjs` tests the tool.
- A release's count is carried forward after the release is deleted; totals never go down.
- `releaseCounts` exists in both the page and the tool and must stay the same (a test compares them).
- UI language: English and Traditional Chinese, following the browser, switchable in the footer.
