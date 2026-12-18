# REV ROOM 引擎工房

[開啟手機測試版](https://enginesim-sepia.vercel.app/) · [錄音來源和授權](public/audio/CREDITS.md)

使用 TypeScript、HTML5 Canvas 960 × 540 與 Web Audio。像素車身與場景以程式繪製，車型名稱僅供辨識。建議先用低音量試聽。

## 操作

- 車名左右箭頭可以換車。點「車庫」可查看其他車款、維修及冷卻。
- 按電源可聽怠速。按住油門是全開，手指向左滑可降低開度，放開即收油。
- 馬力機選「自動拉轉」可測出峰值。改裝後再測一次，在「紀錄」以虛線比對上一條曲線。
- 「改裝」可選進氣、增壓、缸徑、行程、壓縮比、凸輪、排氣、供油與點火。「剖面」可切換分解圖，V8 以攤平的示意圖顯示。
- 加速測試採自動換檔，記錄 0–100、0–200 km/h 和 400 m 經過時間。若無法達到 200 km/h，測試最長 36 秒。
- 選擇生涯模式，完成馬力機或道路測試賺取獎金，再購買車輛或零件。沙盒及生涯各自保留該頁面中的狀態。重新整理會清空進度，尚未加入帳號或雲端存檔。
- 電腦可用空白鍵或 W 踩油門、I 點火、D 自動測試、Esc 重設。開啟選單及切換到背景會停止引擎。

## 模型與限制

引擎以每 6 度曲軸角為一步，分缸計算壓縮、燃燒熱釋放與膨脹做功，並估算摩擦和輪上負荷。進排氣使用簡化填充效率曲線。增壓器有獨立的轉速與壓力反應。過熱、爆震與高活塞速度會累積磨損，可在設定切換損壞功能。性能、耐久、售價及路面抓地力是遊戲參數，不適合用來設定實車。

四段 CC0 錄音與即時點火脈衝、進排氣共鳴、渦輪和機械增壓聲混音。各車共用部分錄音，沒有每台車完整的負載音源。支援 AudioWorklet，若無法使用會切換到預排的 PCM 緩衝區。

目前可改裝三具既有引擎，未包含完全自訂品牌、從零組裝引擎與獨立零件損壞。參考資料包括 [Honda S2000](https://hondanews.com/en-US/honda-automobiles/releases/release-1731f2d3f03cd0ad1cb963004c34c89c-2001-honda-s2000-specifications)、[Supra A80](https://www.2jz.se/application/files/2014/3781/4776/1997TechSpec.pdf) 及 [Mustang GT](https://www.caranddriver.com/ford/mustang/specs/2018/ford_mustang_ford-mustang-gt-coupe_2018)。

## 開發與部署

使用 Node.js 24 及 npm。在專案根目錄執行 `npm ci`，再執行 `npm run dev`。執行 `npm test` 測試引擎與音訊，`npm run build` 進行型別檢查及正式建置，`npm run preview` 預覽建置結果。

Vercel 連接 GitHub 的 main 分支。專案根目錄為 `./`，框架 Vite，安裝 `npm ci`，建置 `npm run build`，輸出 `dist`。設定在 [vercel.json](vercel.json)，無需環境變數。
