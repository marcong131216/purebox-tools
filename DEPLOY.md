# PureBox 上線與維護指南（$0 零成本版）

這個專案是「100% 純前端本地處理」的三語（英文 / 繁體中文 / 簡體中文）工具站，**無需伺服器、無需資料庫、零維運成本**，並已設定好 GitHub 自動部署。

---

## 一、如何免費上線（GitHub Pages 自動部署）

### 步驟 1：建立 GitHub 倉庫並上傳程式碼
1. 免費註冊／登入 [GitHub](https://github.com/)，點右上角 **`+` → `New repository`**。
2. Repository name 建議取名為 **`purebox-tools`**，設為 `Public`，不要勾選新增 README，直接點 `Create repository`。
3. 在本機專案資料夾打開終端機（PowerShell），執行 GitHub 頁面上顯示的推送指令（或使用 GitHub Desktop 直接把資料夾加入並 Publish）：
   ```powershell
   git init
   git branch -M main
   git add .
   git commit -m "Initial PureBox 3-language local tools"
   git remote add origin https://github.com/你的帳號/purebox-tools.git
   git push -u origin main
   ```

### 步驟 2：開啟 GitHub Pages 自動部署
1. 進入你的 GitHub 倉庫頁面，點上方 **`Settings`** → 左側 **`Pages`**。
2. 在 **Build and deployment → Source** 下拉選單，將它改成 **`GitHub Actions`**。
3. 之後每次你修改並 push 到 `main` 分支，`.github/workflows/deploy.yml` 就會在 30 秒內自動上線！
4. 上線後的免費網址會是：`https://你的帳號.github.io/purebox-tools/`

> **加分進階（可選）：改用 Cloudflare Pages**  
> 如果想讓全球（含亞洲）載入更快，可免費註冊 [Cloudflare](https://dash.cloudflare.com/) → `Workers & Pages` → `Create` → `Connect to Git` 選擇你的 `purebox-tools` 倉庫（Build command 留空、Output directory 填 `.`），即可獲得 `https://purebox-tools.pages.dev/`！

---

## 二、上線後必做的 SEO 與變現設定

### 1. 更新你的正式網址（讓 Google 收錄更精準）
打開 `site.config.json`，把 `"siteUrl"` 改成你實際上線後的網址，例如：
```json
"siteUrl": "https://你的帳號.github.io/purebox-tools"
```
改完後執行一次重建指令（更新所有頁面的 `canonical` 與 `sitemap.xml`）：
```powershell
python scripts/build.py
```
然後 `git add .`、`git commit`、`git push` 即可。

### 2. 提交給 Google 搜尋引擎（免費）
1. 登入 [Google Search Console](https://search.google.com/search-console/)。
2. 新增你的網址（網址前置字元），依提示用 HTML 標記或驗證檔案完成驗證。
3. 在左側 **Sitemap** 輸入：`sitemap.xml` 並提交。

### 3. 填入你的聯盟行銷連結與贊助按鈕（開始賺錢）
打開 `site.config.json`：
* **`supportUrl`**：填入你的 Buy Me a Coffee 或 Ko-fi 頁面網址，頂部會自動出現贊助按鈕。
* **`affiliates`**：把 `"#replace-with-your-affiliate-link"` 換成你在 Canva、VPN、密碼管理器或 PDF 軟體申請到的專屬推廣連結。
* **`adsenseClient`**：未來買了 `.com` 獨立網域並通過 Google AdSense 審核後，把 `ca-pub-xxxxxxxx` 貼進這裡，再執行 `python scripts/build.py` 即可自動全站掛上廣告。

---

## 三、本機預覽測試方法
在專案資料夾內執行：
```powershell
python -m http.server 8080
```
接著用瀏覽器打開 `http://localhost:8080/` 即可完整測試。
