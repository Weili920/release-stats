# Release 下載數儀表板（release-stats）

一頁看完 Weili920 所有 GitHub repo 每一版的下載次數和趨勢。網頁放在 GitHub Pages（<https://weili920.github.io/release-stats/>），每天由 GitHub Actions 記一筆。功能與規則見 [docs/PLAN.md](docs/PLAN.md)。

共用規則在上一層的 [`CLAUDE.md`](../CLAUDE.md)，並行開發規則在 `../.automation/README.md`；這個專案是網頁，不是 C++ 桌面程式，例外如下：
- 沒有 exe、`build.ps1`、`src/version.h`，也不發 Release：push 到 `main`、測試過了就由 `site.yml` 的 `deploy` job 發布 `site/` 到 Pages
- 歷史資料在 **`data` 分支**的 `history.json`（不在 main）：每天的 `snapshot` job 只動那個分支，main 不會每天多一個 commit。`deploy` 時才把它複製到 `site/data/`（main 的 `.gitignore` 排除 `site/data/`）
- 刪除舊 Release 會讓 GitHub 的下載數消失，所以頁面對每個版本保留看過的最大值（`buildModel`），總數只增不減

## 結構
- `tools/snapshot.mjs`：Node 腳本，抓 API、寫 `history.json`（一天一行）。純函式匯出給 `tests/snapshot.test.mjs` 測
- `site/index.html`：整個網頁（CSS／JS 內嵌）
  - 純函式區是 `// ---------- core (pure: no DOM) ----------` 到 `// ---------- page ----------`，`tests/page.test.js` 測它
  - `releaseCounts` 在頁面和 `snapshot.mjs` 各有一份，算法要一致（測試會比對兩份的程式碼）
  - 字表 `WORDS.en`／`WORDS.zh`，鍵要一致；HTML 用 `data-t`／`data-ph`
  - 圖表照 dataviz 規則：單一序列（`--series` #338ced）、不用雙軸、十字準線＋提示框、各 repo 用表格內嵌長條（同一色）
- `site/icon.svg`：藍底三根長條

## 建置與驗證
- 沒有建置步驟。測試：`node tests/snapshot.test.mjs`、`node tests/page.test.js`
- 本機看：`node tools/snapshot.mjs --owner Weili920 --file site/data/history.json` 拿真的數字，再用本機 HTTP 伺服器開 `site/`（`file://` 讀不到 `data/history.json`）。看趨勢可以在暫存資料夾自己造多天的假歷史，別 commit
- headless Edge：用 `about:blank` 啟動時 `--window-size` 不一定生效（視窗只有 500×320），CDP 滑鼠事件打在視窗外不會觸發；先 `scrollIntoView` 再送座標
- 即時數字會真的呼叫 GitHub API（未登入每小時 60 次），測試別一直按

## 慣例
- 介面語言：英文和繁體中文（預設跟隨瀏覽器，頁尾可切換，選了會記住）
- 排程時間在 `site.yml` 的 `cron`（UTC 15:50＝台灣 23:50）和 `SNAPSHOT_TZ`
