# engine_sim

手機與電腦互動式賽車引擎／換檔／改裝調校模擬器，提供 Yamaha、Kawasaki、Aprilia、Ducati、Suzuki、Honda、BMW、Triumph 共 91 組現售、歷代及二行程經典重機（含 `NSR250R`、`TZR250R`、`RS 250`、`Daytona Moto2 765`），以及 28 款傳奇公路跑車（含 `Impreza 22B-STi` 不等長芭蕉水平對臥、`Bugatti Chiron` 四渦輪 W16、`Supra A80`、`R34／R35 GT-R`、`RX-7`、`Lexus LFA`、`Carrera GT`、`Challenger Hellcat`）、9 款歷代 F1 與 8 款利曼耐力賽車（共 136 款陸上車＋航太台架）。頂部支援切換「🔥 熱血紅線／⚡ 灣岸霓虹／🕹️ 街機像素」三種賽車遊戲主題，全車配備 `D–X` 性能分級徽章、240° 圓弧指針轉速錶與水溫／渦輪增壓／NOS 副儀表群。

[Vercel 正式站](https://enginesim-ten.vercel.app/) · [M7 HTTPS Preview](https://engine-bb88cxk6b-choco-7242.vercel.app/)

「改裝工坊」提供 ECU、渦輪、腹內、輕量化及 NOS 選項，可調終傳齒比、增壓與彈射轉速。油門與煞車可類比滑動，鍵盤支援 `W/↑`、`S/↓`、`Q/E` 換檔及按住 `N` 噴射 NOS。「直線 PK」支援遊戲版 `0.4 s` 逐盞黃燈、起跑反應時間、搶跑判定與 3D 雙車道。「電控與路況」另提供濕地、原地燒胎與手動補油挑戰。未補油退檔的後輪反拖聲、改裝增益與散熱為模擬。 [M30 驗證報告](docs/M30_REPORT.md)

頂部可切換機車、汽車、F1、耐力賽、飛機與航天。公路車包括 Supra A80 與 GR Supra、R34／R35 GT-R、RX-7、Integra Type R DC2、Lexus LFA、Carrera GT、Challenger SRT Hellcat、911 GT3。9 款 F1 從 312 T、MP4/4、F2004 到 RB19、SF-26，支援踩煞車線控回充與高速收油引擎煞車回充（MGU-K Overrun）。8 款耐力賽車收錄勒芒四轉子冠軍 **Mazda 787B** 與 LMDh／LMH 混合動力原型車。飛機與航天台架涵蓋活塞、渦槳、渦扇、渦噴及海平面／真空單機火箭推進（RS-25、RL10C-1）。

儀表頂部配備 F1／仿賽 12 段超轉換檔序列燈條，並可一鍵展開「馬力圖」追蹤馬力與扭力曲線、「賽道刷圈」由 AI 於鈴鹿／蒙札／利曼／筑波自動演繹直線拉轉與入彎重煞連續退檔補油，或開啟「直線 PK」任選庫內對手進行同物理引擎 `0–400 m` 直線對決（3D 模式下隔壁車道同步出現對手 3D 實車並排競速）。音訊採用雙聲道立體聲與物理空間摺積殘響（「開放道路／隧道炸街／馬力機房」），並支援可選「進階抓地／孤輪」、「TCS 循跡防滑（跳缸點火切割音）」與「原地燒胎（Line-Lock）」。

在「3D 實車」採用多截面放樣曲面（Lofted Mesh）呈現挖空輪拱與各車系專屬特徵（現代定風翼／90 年代雙圓燈仿賽、蛙眼 911、四圓尾燈 GT-R、肌肉車、F1 與利曼原型車），支援「透視實車／實心車殼／純引擎」與四種鏡頭（「自由環繞／騎士座艙 POV／車尾追尾／場邊追焦 Fly-by 343 m/s 都卜勒音效」）；前後輪依真實輪速獨立旋轉，支援重機孤輪抬頭、重煞碟盤燒紅與燒胎白煙。電腦與外接鍵盤支援 `W/↑` 油門、`S/↓` 煞車、`Q/E` 換檔。

「操作重播・量測與原聲參考」可錄製 120 Hz 操作，在同一改裝設定下切換音色做同軌重播。JSON 包含完整輸入，CSV 的轉速與車速約 40 Hz，另記錄換檔。重點車款附原廠／賽事測速錨點、CC0 參考試聽與原聲連結。 [錄音與量測來源](docs/SOURCES.md#m23m26-物理聲學合成同軌重播與擴充車款)

道路物理與操作錄製在獨立 Web Worker 執行。正式站首次連線載入並顯示「可離線」後，可在斷網時重新開啟同一頁使用模擬器、3D 與內建聲音。快取依網站版本更新，需以 `npm run build` 產生正式版資源。 [手機驗收清單](docs/MOBILE_QA.md)

「耐力賽」提供 Cadillac V-Series.R、Porsche 963、BMW M Hybrid V8、Acura ARX-06、499P、GR010 Hybrid 和 Valkyrie AMR-LMH。按「出站待命」後依車型出站。回站前降到 60 km/h 以下，進入維修區後到指定位置煞停。 [完整計畫書](PLAN.md) · [車速核對表](data/SPEED_AUDIT.csv)

模型以指定版本的原廠規格為基礎。跨市場傳動、近似斷油點與實測缺項列在來源。後輪採純滾動，車速納入煞車、滾阻與風阻。3D 幾何、聲浪、完整動力曲線及故障閾值採近似。 [車款清單](data/MODEL_CATALOG.csv) · [來源與模擬車速](docs/SOURCES.md)

## 本機啟動

使用 Node.js 24。在 `engine_sim` 根目錄執行下列命令，然後開啟 [本機控制台](http://localhost:3000)。Windows PowerShell 停用 npm 指令碼時，可改用 `npm.cmd`。

```sh
npm ci
npm run dev
```

## 驗證

GitHub Actions 在推送 `main` 或對 `main` 開啟 PR 時執行安裝、型別檢查、測試及正式建置。本機可用相同命令重現。

```sh
npm ci
npm run typecheck
npm test
npm run build
```

## Vercel 預覽與上線

1. 在 Vercel 以 **Add New → Project** 匯入 GitHub 的 `engine_sim`。選用 Next.js、保留根目錄設定與預設建置指令，並在 **Settings → Build and Deployment** 確認 Node.js 為 `24.x`。
2. 用分支提出 PR，從 Vercel 檢查或 PR 中開啟 HTTPS Preview。以 iOS Safari 與 Android Chrome 真機檢查直橫屏、多指與放手、音訊解鎖、背景恢復及 3D。 [手機驗收清單](docs/MOBILE_QA.md)
3. 確認 CI 與手機 QA 後合併至 `main`。當 `main` 設為 Production Branch 時，Vercel 會觸發正式部署。 [Vercel GitHub 整合文件](https://vercel.com/docs/git/vercel-for-github) · [Vercel Node.js 版本文件](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

本機、GitHub、Vercel 與真機的驗證結果見 [開發進度](docs/PROGRESS.md)。
