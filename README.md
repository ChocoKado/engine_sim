# engine_sim

手機騎乘控制台，提供 Yamaha、Kawasaki、Aprilia、Ducati、Suzuki、Honda、BMW 共 90 組現售、歷代及二行程經典車型（含 `NSR250R`、`TZR250R`、`RS 250`）。品牌下方可從「全部車款」直接選車，標示年式與市場。各車支援多指油門、煞車、撥片換檔和虛擬 AT，並依車款區分「傳統手排／電控快排 QS／雙離合 DCT／單離合序列 ASG／賽車序列無縫」換檔性格；換車時保留音訊解鎖與 3D 檢視狀態。物理聲學合成與 3D 剖面共用唯一物理狀態，涵蓋二行程膨脹室共鳴、有限寬度吹降波、進氣喇叭口共鳴、大能量收油／升檔放炮、H2／H2R 離心式增壓與 Hellcat 魯式雙螺旋增壓嘯叫。

[Vercel 正式站](https://enginesim-ten.vercel.app/) · [M7 HTTPS Preview](https://engine-bb88cxk6b-choco-7242.vercel.app/)

油門和煞車可各自按住上下滑動並附刻度標記；電腦與外接鍵盤亦支援 `W/↑` 油門、`S/↓` 煞車、`Q/E` 升降檔。開啟「彈射起步 LC」可在原地鎖定起步轉速（渦輪車觸發 Anti-Lag 偏時點火滿壓待命），起步後自動實測 `0–100 km/h`、`0–200 km/h` 與 `0–400 m` 加速秒數；儀表上方並可一鍵展開「馬力圖」即時追蹤馬力與扭力曲線光點。

頂部可切換機車、汽車、F1、耐力賽、飛機與航天。26 款公路車包括 Supra A80 與 GR Supra、R34／R35 GT-R、RX-7、Integra Type R DC2、Lexus LFA、Carrera GT、Challenger SRT Hellcat、911 GT3。9 款 F1 從 312 T、MP4/4、F2004 到 RB19、SF-26，支援踩煞車線控回充與高速收油引擎煞車回充（MGU-K Overrun）；8 款耐力賽車收錄勒芒四轉子冠軍 **Mazda 787B** 與 LMDh／LMH 混合動力原型車。飛機與航天台架涵蓋活塞、渦槳、渦扇、渦噴及海平面／真空單機火箭推進（RS-25、RL10C-1）。

儀表頂部配備 F1／仿賽 12 段超轉換檔序列燈條，並可一鍵展開「馬力圖」追蹤馬力與扭力曲線、「賽道刷圈」由 AI 於鈴鹿／蒙札／利曼／筑波自動演繹直線拉轉與入彎重煞連續退檔補油，或開啟「直線 PK」任選庫內對手進行同物理引擎 `0–400 m` 直線對決（3D 模式下隔壁車道同步出現對手 3D 實車並排競速）。音訊採用雙聲道立體聲與物理空間摺積殘響（「開放道路／隧道炸街／馬力機房」），並支援可選「進階抓地／孤輪」、「TCS 循跡防滑（跳缸點火切割音）」與「原地燒胎（Line-Lock）」。

在「3D 實車」採用多截面放樣曲面（Lofted Mesh）呈現挖空輪拱與各車系專屬特徵（現代定風翼／90 年代雙圓燈仿賽、蛙眼 911、四圓尾燈 GT-R、肌肉車、F1 與利曼原型車），支援「透視實車／實心車殼／純引擎」與四種鏡頭（「自由環繞／騎士座艙 POV／車尾追尾／場邊追焦 Fly-by 343 m/s 都卜勒音效」）；前後輪依真實輪速獨立旋轉，支援重機孤輪抬頭、重煞碟盤燒紅與燒胎白煙。電腦與外接鍵盤支援 `W/↑` 油門、`S/↓` 煞車、`Q/E` 換檔。

「操作重播・量測與原聲參考」可錄製 120 Hz 油門、煞車與換檔軌跡，在切換排氣／進氣音色後做同軌重播比較，並匯出 CSV 或 JSON 物理紀錄；重點車款另附原廠／賽事測速錨點、CC0 參考試聽與原聲連結。 [錄音與量測來源](docs/SOURCES.md#m23m26-物理聲學合成同軌重播與擴充車款)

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
