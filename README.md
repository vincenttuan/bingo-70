# 基甸賓果 70

獨立的紙本賓果活動抽號系統。玩家使用現成 5×5 卡片；主持人透過手機抽出 1–70 不重複號碼，電視顯示動畫、音效與紀錄。

- 主持端：https://vincenttuan.github.io/bingo-70/host.html
  - LINE 開啟一般網址時，頁面會自動嘗試轉交外部瀏覽器；手機預設為 Chrome 即使用 Chrome。若 LINE 阻擋自動切換，可用頁面的開啟／複製按鈕。
  - 分享時也可加上 `?openExternalBrowser=1`，讓 LINE 在開啟連結時直接請求外部瀏覽器。
- 第二主持端：https://vincenttuan.github.io/bingo-70/host2.html
- 電視端：https://vincenttuan.github.io/bingo-70/display.html
- 操作說明：https://vincenttuan.github.io/bingo-70/docs/guide.html
- Windows 程式：[基甸Bingo遊戲電視控制.exe](https://vincenttuan.github.io/bingo-70/downloads/%E5%9F%BA%E7%94%B8Bingo%E9%81%8A%E6%88%B2%E9%9B%BB%E8%A6%96%E6%8E%A7%E5%88%B6.exe)
- ZIP／版本紀錄：https://github.com/vincenttuan/bingo-70/releases/latest

## 技術與隔離

純 HTML/CSS/JavaScript，GitHub Pages；Firebase Authentication + Realtime Database；Windows C#/.NET 10 WinForms + WebView2。Firebase 專案 `gideon-bingo-70`，新加坡資料庫，Spark 免費方案，未連結計費帳戶。不使用 Cloud Functions、Cloud Storage 或付費後端。Firebase Web API key 是公開設定，存取由後端規則控管。

僅 `vincenttuan@gmail.com`、`gideonwarriors.publisher@gmail.com` 的已驗證 Google 登入可取得主持權。單一活動、單一目前場次；控制權可轉移。顯示端匿名讀取，僅能寫入自己的就緒狀態。程式與原聖經問答資料、設定和桌面識別碼獨立。

每次抽號使用加密隨機數與無偏取樣，交易防止衝突，規則驗證結果不重複及歷史不可改寫。所有顯示端共用揭曉時間。斷線時不接受新操作，超過時限的寫入會被拒絕。活動紀錄只保留目前一局，重新開局後不提供舊局回溯。

## 台上第二主持人

`host2.html` 使用 `vincenttuan@gmail.com` 或 `gideonwarriors.publisher@gmail.com` 完成網站 Google 登入後，可免審核直接抽號；同一瀏覽器、同一網站已登入 `host.html` 時會沿用登入，不會接管主主持權。僅登入 Chrome 個人資料不代表已登入網站，首次請按「使用 Google 帳號直接抽號」。兩頁共用網站登入，登出也會同步影響同一瀏覽器的主主持頁。

其他使用者使用獨立 Firebase app 的匿名身分，輸入手機名稱並申請後，由目前持有主持權的 Google 主持人在 `host.html` 核對六碼核准。核准後提供大圓形抽號按鈕、目前進度與電視遊戲規則控制，不需分享 Google 帳號。「關閉所有台上手機」只撤銷此類核准，不影響兩個授權 Google 帳號。

`host2Requests` 儲存申請，`host2Presence` 以每個分頁獨立連線登記並在離線時移除；`host2Access` 由目前主控交易更新，一般手機授權綁定 UID、client 與接手時間，最長 12 小時。換手、主控登出、到期或關閉後失效。免審核路徑以 Firebase 已驗證 email、Google provider 與白名單判定，未持有主主持權時也只能依設定的動畫時間附加一個不重複號碼；禁止重置、修復、歷史修改、設定與現場指令。示範模式可測試 Google 身分切換及原有申請／核准／撤銷流程，不會呼叫真正 Google 登入。

## 電視遊戲規則

主主持與第二主持頁可顯示／關閉固定遊戲說明：一條橫、直或斜線即 BINGO，主持人核對後取最快完成的前 3 位，同時完成由現場判定。紙卡與名次由主持人核對，系統不自動判獎。

`rulesScreen` 是持續同步的畫面狀態，綁定目前 round operation，重新整理仍可取得；新局或修復會自動失效。主主持頁與第二主持頁皆按一下直接顯示，不需確認；開獎中不可顯示，顯示期間伺服器拒絕所有抽號路徑。指令以 previousId 比對目前版本，避免重複點擊與舊分頁覆蓋。已核准匿名手機及兩個授權 Google 帳號才可寫入此固定結構，不開放其他現場指令。

顯示端回報 rulesId/rulesVisible，主持頁顯示確認數量；關閉後待就緒電視回報返回號碼畫面，再恢復抽號。無電視／離線不能開啟，但授權主持仍可送出關閉；一般第二主持的權限撤銷後，由主主持頁關閉。EXE 載入線上 display.html。v1.0.20 控制台有「關閉電視畫面」，收起視窗並保留進度；按「顯示所有選定螢幕」恢復。

目前持有主持權的 host.html 也可遠端「關閉電視畫面／恢復電視畫面」，控制所有已連線的 v1.0.20 以上 EXE。關閉時停止播放音效，保留控制台及開獎進度；開獎中禁止關閉。EXE 透過原生計時器持續回報實際可見狀態，主持頁顯示指令確認數，未回報不視為完成。舊版 EXE 需更新，一般瀏覽器不受此指令影響。EXE 已結束時不能由手機啟動，需在電腦重新開啟。黑幕功能另外保留，解除黑幕不等於恢復已收起的 EXE 視窗。

## 本機開發與測試

```powershell
npm ci
npm test
npm run check
npm run serve
npx -y firebase-tools@latest emulators:exec --only database --project demo-bingo-70 "npm run test:rules"
```

本機預覽預設 `http://127.0.0.1:4177`。示範：`host.html?mode=demo` 和 `display.html?mode=demo`，必須同一瀏覽器設定檔。示範使用獨立 localStorage，不是跨手機正式模式。正式頁面須由 HTTP(S) 開啟，不能直接雙擊 HTML。

## Windows 建置

```powershell
dotnet run --project desktop/PolicyTests/PolicyTests.csproj -c Release
dotnet publish desktop/BingoStage/BingoStage.csproj -c Release -o dist/win-x64
```

發布檔名為「基甸Bingo遊戲電視控制.exe」；本機建置後將 `BingoStage.exe` 改為此名稱，CI 會自動複製成此發布檔名。GitHub Release 附件只保留 ASCII 名稱作為建置來源，Pages 部署會依 `scripts/package-exe.mjs` 的版本與 SHA256 核對後提供中文檔名直接下載；更新 EXE 版本時須同步更新該腳本。ZIP 內也使用完整中文檔名。自帶 .NET 執行環境，仍需 Microsoft WebView2 Runtime。預設所有非主螢幕；單螢幕使用主螢幕。新版 EXE 由指定的一個 WebView 播放音效，與跑燈共用音訊時鐘；其餘 WebView 靜音。控制視窗的試聽按鈕使用內嵌音檔。資料在 `%LOCALAPPDATA%\GideonBingo70\Stage`。不需管理員權限。現場請確認 Windows 預設音訊輸出。

## 部署

Pages 工作流程只發布 HTML、js、assets、操作說明，不發布測試與桌面建置檔。推送 main 後先執行邏輯與靜態檢查再部署。Firebase 部署必須明確指定專案：

```powershell
npx -y firebase-tools@latest deploy --only database,auth --project gideon-bingo-70
```

更改白名單時，同時更新 `js/core.js` 和 `scripts/build-rules.mjs`，產生規則後執行權限測試再部署。不要把服務帳號、OAuth token 或登入密碼放進儲存庫。費用防線是保持 Spark 且不連結 Cloud Billing；免費額度用盡會限制服務。

測試結果與實機限制見 [測試紀錄](docs/test-results.md)。

音效來源：使用者提供的「小瑪莉BAR台.rar」中的 Run／Bingo／Bingo2，處理方式與來源紀錄見 [assets/audio/README.md](assets/audio/README.md)。

主持人可在「主持人進度修復」手動勾選已開號碼並確認儲存；Firebase 規則限制為目前主持裝置，包含重複號碼、過期修改與併發保護。
