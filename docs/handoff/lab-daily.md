# 交接：AI 模擬交易（每天的操作）

（2026-12-01 台灣 21:00 寫的交接。原本的排程已在當天晚上應使用者要求刪除。下面「現況」是 2026-12-04 補上的。）

## 現況（2026-12-04）

- AI 模擬交易實驗已在 2026-12-04 結算結束；每天操作的排程已停用。
- 實驗工具沒有封鎖任何頁面（`/lab`、`/analysts` 都可以打開）。
- 行情更新由外部排程在台北時間週一到週六 05:33、15:33，用 `workflow_dispatch`（`only_if_changed=true`）觸發 `update-and-deploy.yml`。GitHub 內建的每小時 cron 仍在，但不穩。
- 下面從「這是什麼」起是 12/1 的交接原文，當時的進度與環境請當歷史紀錄看。

## 這是什麼

- 網站「技術分析學堂」：Vite＋React＋TypeScript，部署在 GitHub Pages。
  - repo：`bello820309-alt/Personal_trading`。
  - 分支：只能推 `ccr-34fbc3aa-8mup3g`，不要開 PR。push 之後 GitHub Actions 會自動部署。
- 實驗內容：五個 AI「新手」各拿 NT$100 萬做一個月的模擬交易，標的是 0050、VOO、比特幣。
  - 每個平日，由主持人（一個 Claude Code 對話）同時開 5 個子代理操作，再根據他們「看不懂」的地方，當天修正、補充網站說明。
  - 五位參加者：

    | 代號 | 名字 | 可以買賣 |
    |---|---|---|
    | a | 新手 A | 三檔都可以 |
    | b | 新手 B | 三檔都可以 |
    | c | 0050 專攻 | 只有 0050 |
    | d | VOO 專攻 | 只有 VOO |
    | e | 比特幣專攻 | 只有比特幣 |

  - 實驗設定在 `public/lab/experiment.json`：開始 2026-11-04、最後交易日 2026-12-03、結算日（wrapUp）2026-12-04。
- 完整流程都寫在 repo 裡，以這幾份為準：
  - `docs/lab/coordinator.md`：主持人每天的流程。
  - `docs/lab/agent.md`：參加者的說明。主持人不要改，參加者也不能讀 coordinator.md。
  - `docs/lab/site-updates.md`：每天的網站更新紀錄，最新的在最上面。

## 原本的排程

- **名稱：**「AI 模擬交易：每天的操作」。
- **時間：**週一到週五，台灣時間 15:43（`CRON_TZ=Asia/Taipei 43 15 * * 1-5`）。
- **送到哪裡：**每次都送進同一個 Claude Code 對話，保留前後文。
- **prompt 原文：**

  > 【AI 模擬交易】今天的例行工作。先讀 /home/user/Personal_trading/docs/lab/coordinator.md，照裡面的流程做：準備（bash scripts/lab/prep.sh，會先拉最新的程式和資料）→ 五位參加者同時操作 → 檢查 → commit/push → 檢查網站內容（有錯就修、說明不夠就補）→ 用繁體中文簡短回報。日期一律以台灣時間為準；如果今天已經過了結算日，照說明的最後一節收尾並停用這個排程。

- **只在平日跑**：使用者 11/14 的決定，為了節省用量。
- **沒跑的日子算缺席、不補跑**：補跑等於事後才下單。通知延遲到隔天才到時，只跑當天。

## 現在的進度（12/1 跑完第 28 天）

- **最後的 commit：**
  - `b834e46`：第 28 天的紀錄。
  - `659859b`：網站修正。
  - `e86e6f3`：更新紀錄。
- **成績（12/1 收盤估算）：**

| 參加者 | 總資產（報酬） | 同一檔分批買進不動 |
|---|---|---|
| 新手 A | NT$1,000,755（+0.08%） | — |
| 新手 B | NT$997,197（−0.28%） | — |
| 0050 專攻 | NT$1,024,598（+2.46%） | +0.87% |
| VOO 專攻 | NT$1,004,322（+0.43%） | −0.29% |
| 比特幣專攻 | NT$914,768（−8.52%） | −12.90% |
| 買了不動（對照） | NT$958,925（−4.11%） | |

- **還沒跑：**
  - 12/2（三）：第 29 天。五位的規則大多是「週三下單」，這天會有不少單。
  - 12/3（四）：第 30 天，最後交易日。
  - 12/4（五）：結算日。
- **之前的缺席：**11/12、11/13、11/17～11/20 都算缺席，紀錄裡已經寫了。

## 接手的人每天要做的事

### 環境

- **主持人要能同時開 5 個彼此獨立的 AI 參加者：**用同一份 prompt，互相看不到對方，人工做不來。
  - Claude Code 用 Agent 工具開 `general-purpose` 子代理；用其他 AI 工具的話，要有同樣的能力。
- **路徑：**文件和 prompt 裡寫死 `/home/user/Personal_trading`。最好 clone 到同一個路徑；不行的話，coordinator.md 和參加者 prompt 裡的路徑要一起換掉。
  - clone 之後先跑 `npm ci`。
- **瀏覽器：**參加者用 `npm run -s lab:browse -- "/路徑"` 看網站，需要 Playwright＋Chromium。Claude Code 雲端環境預設就有。
- **GitHub（只限 Claude Code 雲端環境）：**內建的 GitHub MCP 已停用，只能用 `gh api`（REST）。
  - `gh pr`、`gh issue`、GraphQL 都不能用。

### 流程（細節見 `docs/lab/coordinator.md`）

1. **準備：**跑 `cd /home/user/Personal_trading && bash scripts/lab/prep.sh`。
   - 會拉最新程式和資料、建置、在背景啟動網站、結算成交，最後印出成績和誰寫了心得。
2. **確認資料：**正常情況下，0050 是今天、VOO 是前一個美股交易日、比特幣是昨天。
   - 資料不是最新的，就觸發更新：
     ```bash
     gh api -X POST repos/bello820309-alt/Personal_trading/actions/workflows/update-and-deploy.yml/dispatches \
       -f ref=ccr-34fbc3aa-8mup3g -f 'inputs[only_if_changed]=true'
     ```
   - 大約 3 分鐘後 `git pull --rebase`，再跑一次 `npm run -s lab -- settle`。
3. **五位操作：**同時開 5 個參加者（Claude Code 是在同一則訊息裡開 5 個 `general-purpose` 子代理）。
   - prompt 模板在 coordinator.md 第 4 節，五位一字不差，只有專攻的三位多一行。
   - 工作資料夾用 scratchpad 底下的 `lab/<日期>/<代號>`。
   - **天數：**用 `npm run -s lab -- check` 標題印的「第 N 天」。
   - **12/2 那次：**把 `docs/lab/site-updates.md` 最上面「2026-12-01（第 28 天的回報）」那節的「告訴參加者」，原封不動加在五位 prompt 的最後。之後每天都加前一天那節的。
   - **12/4 結算日：**prompt 最後加一句「今天是結算日，不能下單，請照說明寫整個月的總結心得。」
4. **存檔：**
   - 先跑 `npm run -s lab -- check && npm run -s lab -- today`。五位都要「已寫」，最後要是「檔案檢查沒有問題」。
   - 再 `git add public/lab`，commit 訊息寫「lab: 第 N 天（YYYY-MM-DD）五位新手的操作與心得」，然後 push。
   - push 失敗就先 `git pull --rebase origin ccr-34fbc3aa-8mup3g` 再推，最多重試 4 次。
5. **修網站：**看五位的「看不懂」和他們提到的網站問題，到網站、程式、資料裡逐一確認。
   - 網站有錯就修；說明不夠就補。
   - 跑 `npm test`、`npm run typecheck`、`npm run build`，再用 `lab:browse` 確認畫面上看得到。
   - 和實驗紀錄分開 commit。
   - 在 `docs/lab/site-updates.md` 最上面加一節：寫改了什麼、是誰回報的，加一段「告訴參加者」。
   - 最後 `pkill -f "[v]ite preview"`。
6. **回報使用者：**用繁體中文，簡短。格式見 coordinator.md 第 7 節。
   - 最後一段是「分析師追蹤」，見另一份交接 `docs/handoff/analyst-nightly.md`。

### 結算日（12/4）之後

- 照 coordinator.md 最後一節「實驗結束之後」，寫整個月的總結給使用者：
  - 三方的最後成績。
  - 五位做法的差異。
  - 大家學到的東西。
  - 實驗期間修正的錯誤和補上的說明。
  - 網站還可以改進的地方。
- 原本的排程已經刪了。接手的人如果自己另外設了排程，結束後要記得停掉。
- 實驗已結束。實驗工具沒有封鎖任何頁面（`/lab`、`/analysts` 都可以打開）；`scripts/lab/browse.cjs` 與 `docs/lab/agent.md` 已改成這個現況。

## 一定要遵守

- **不能給參加者任何投資建議或提示**，也不能改他們寫的心得。主持人只處理操作上的問題和網站本身。
- **網站修正也不能變成建議**：不能談現在行情該怎麼做，也不能只對某一位有利，因為大家看的是同一個網站。
- **不憑印象寫「常常、通常會、容易反彈」**：要從資料數出來，或寫「一般的說法」「本站沒有驗證過」。
  - 想說「之後怎麼走」，用 `src/indicators/math/after.ts`。
  - `scripts/lib/indicatorWording.test.ts` 會擋掉這類用語。
- **實驗已結束，實驗工具沒有封鎖任何頁面**（`/lab`、`/analysts` 都可以打開）。
- **不要改 `.github/workflows/update-and-deploy.yml` 的 cron 那一行**：使用者自己改的。
- **不要編造資料。**commit 訊息和程式碼裡不要寫模型名稱或 ID。
- **使用者目前不開電腦**：不要叫他到電腦上核准任何東西。

## 行情資料怎麼更新

- **GitHub 內建排程不穩：**workflow `update-and-deploy.yml` 有 GitHub 自己的排程（每小時第 13 分），但仍不穩。
  - 12/1 最近 10 次更新裡，只有台灣 10:00 那次是它跑的。
- **現在的做法：**由外部排程在台北時間週一到週六 05:33、15:33，用 `workflow_dispatch`（`only_if_changed=true`）觸發 `update-and-deploy.yml`。
  - 也可以照 README 改用 cron-job.org 這類外部服務定時觸發。
