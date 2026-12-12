# 星之卡比減脂助手 ⭐（GitHub Pages ＋ iPhone PWA 部署包）

此壓縮檔為「星之卡比減脂助手」的純靜態前端部署包，支援直接部署至 **GitHub Pages**，並可在 **iPhone Safari** 加入主畫面以接近原生 App 的全螢幕 PWA 體驗運作。

---

## 一、部署到 GitHub Pages 步驟

1. **建立 GitHub Repository**
   - 登入 GitHub，建立一個新的 Repository（例如命名為 `kirby-diet`）。
   - 若使用免費帳號，建議設為 **Public**（公開 Repository 可免費啟用 GitHub Pages）。

2. **解壓並上傳全部檔案到 Repository 根目錄**
   - 將本壓縮檔解壓縮。
   - 務必將解壓後的所有檔案與資料夾（包括隱藏檔 `.nojekyll`、`index.html`、`manifest.webmanifest`、`sw.js`、`css/`、`js/`、`games/`、`data/`、`assets/`、`README.md`）上傳／推送到 Repository 的 `main` 分支根目錄。
   - **重要**：請確認 `.nojekyll` 檔案有一起上傳（於 macOS／Windows 檔案總管預設可能隱藏點號開頭檔案，建議使用 `git add -A` 或確認顯示隱藏檔後上傳）。

3. **開啟 GitHub Pages**
   - 進入 Repository 的 **Settings** → 左側選單 **Pages**。
   - 在 **Build and deployment** → **Source** 選擇 **Deploy from a branch**。
   - **Branch** 選擇 `main`、資料夾選擇 `/ (root)`，點擊 **Save**。
   - 等待約 1–2 分鐘重新整理頁面，上方會顯示專屬網址：
     `https://<你的帳號>.github.io/<Repository名稱>/`

---

## 二、iPhone Safari「加入主畫面」PWA 安裝教學

1. 請使用 iPhone 原生 **Safari** 瀏覽器開啟上述 GitHub Pages 網址（請勿使用 LINE、Instagram 或微信內建瀏覽器）。
2. 等待頁面首次載入完成後，點擊 Safari 底部工具列的 **分享按鈕**（正方形加上箭頭圖示）。
3. 向下滑動選單，點選 **「加入主畫面」（Add to Home Screen）**。
4. 確認圖示與名稱（預設為「**卡比減脂**」），點擊右上角 **「新增」**。
5. 返回 iPhone 主畫面，即可點擊卡比粉紅圖示以全螢幕模式啟動，並享受靜態素材離線快取與安全區域適配。

---

## 三、選用：雲端雙向同步設定

- 本前端可完全於瀏覽器本機（`localStorage`）離線運作。
- 如需跨裝置同步與進階雲端功能，可於右上角 **⚙️ 系統設定** 貼上你自己部署的 Google Apps Script Web App URL，前端只會透過 HTTPS 與該端點通訊，不會影響 GitHub Pages 靜態託管安全。
