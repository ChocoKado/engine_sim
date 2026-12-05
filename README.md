# engine_sim

手機與電腦互動式賽車引擎、換檔與改裝調校模擬器。車庫包含 **144 款陸上車**，分為 94 款機車、31 款公路車、10 款 F1 和 9 款耐力賽車，另有航空及航天台架。M42 加入 AE86 四喉高轉改裝、Evo VI TME、RX‑7 FC3S、YZF‑R7 OW‑02 及 Honda RC211V V5。頂部可切換賞金生涯、自由沙盒與三種介面主題。[車款來源](docs/SOURCES.md#m42-五款經典車2026-12-05)

[Vercel 正式站](https://enginesim-ten.vercel.app/) · [M7 HTTPS Preview](https://engine-bb88cxk6b-choco-7242.vercel.app/)

全站採 *Pixel Car Racer* 風格**單畫面 `100dvh` 零捲動遊戲架構**，電腦寬螢幕與手機**直向／橫向全螢幕掌機握持**皆免滑動下拉即可看到完整像素車與操控介面；頂部一鍵切換 **「🏠 車庫改裝 ／ 📈 馬力機房（含馬力單＋齒比掉轉與實測誤差表） ／ 🏁 出發競速（自由炸街／直線 PK／`D–X` 八級錦標賽淘汰賽／賽道刷圈／灣岸車流／孤輪挑戰） ／ ✈️ 航太台架」**，次要面板以彈窗開啟，並內建「📱 手機外放防破音／🎧 耳機全頻重低音」輸出聽感保護。車庫支援分頁瀏覽改裝卡，涵蓋 **狂暴偏時電腦、雙增壓 Twincharger、突出引擎蓋 Pro-Mod 巨型增壓塔、引擎蓋直出衝天火焰煙囪管、側出短管、等長頭段、強化缸體／高轉腹內、NHRA 皺壁巨胎＋車尾防孤輪架、冰水箱循環、全碳單體車殼、四階段紫紅電漿笑氣、24K 土豪金／變色龍塗裝與 Time Attack 雙層空力套件**，並可在多工位全景車庫頂高機旁直接發動空催試聽！鍵盤支援 `W/↑`、`S/↓`、`Q/E`、`N`。 [M30 驗證報告](docs/M30_REPORT.md)

「車庫改裝 → 改裝零件廠 → 調校」可調整每個前進檔與終傳比，即時查看紅線車速及升檔落點。純燃油公路車停妥及熄火後，亦可在「動力 → 移植」選擇 **2JZ、RB26、13B、LFA V10、Ninja H2R、Hellcat 6.2 魯式增壓 V8、Mazda 787B 利曼四轉子、Ferrari F2004 萬九轉 F1 V10 或 Bugatti Chiron 四渦輪 W16** 共 9 款傳奇引擎。移植保留車體與變速箱，套用供體引擎、增壓架構及聲浪。安裝重量及轉接能力為遊戲近似。[移植來源與近似](docs/SOURCES.md#m37-引擎移植與逐檔齒比)

- **直線 PK** 可入一檔後原地暖胎，使用 `85–105°C` 遊戲抓地區。引擎過載會累積損耗，停妥熄火後可維修。展開「改裝配方與幽靈車」即可產生配方碼，或在綠燈後完成 400 公尺再產生軌跡碼。
- **外觀改裝** 可選雙色下擺、條紋、車號、黃燈膜與底盤光。生涯決賽勝出後可在改裝廠開啟 Boss 收藏箱。
- **灣岸車流** 支援手機變道、`A/D` 或方向鍵。標準映射手把使用 `R2／RT` 油門、`L2／LT` 煞車及肩鍵換檔。選重機可進入孤輪距離挑戰。

頂部可切換機車、汽車、F1、耐力賽、飛機與航天。公路車包括 Supra A80 與 GR Supra、R34／R35 GT-R、Impreza 22B-STi、Bugatti Chiron、RX-7、Integra Type R DC2、Lexus LFA、Carrera GT、Challenger SRT Hellcat、911 GT3。近代混動 F1 支援煞車線控和收油回充，耐力賽車收錄四轉子 **Mazda 787B** 與 LMDh／LMH 混合動力原型車。飛機與航天台架涵蓋活塞、渦槳、渦扇、渦噴及海平面／真空單機火箭推進（RS-25、RL10C-1）。

座艙內建 *Pixel Car Racer* 風格 `320×112` 2D 像素動態舞台（`PixelStage`），依十大車系呈現專屬像素側面輪廓與特徵（現代仿賽／90 年代經典重機與趴車騎士、四圓尾燈 GT-R、蛙眼斜背 911、魯式增壓凸起肌肉車、外掛大渦輪前置中冷器 FMIC、Halo F1 與利曼原型車），隨聲學空間切換「灣岸夜道／橘光隧道／馬力機房滾輪」視差背景，並支援輪框按真實輪速旋轉、重煞碟盤發紅、重機孤輪抬頭、排氣回火／NOS 藍焰、燒胎白煙／雨天水霧，以及「🎥 場邊追焦」`343 m/s` 都卜勒呼嘯音效。下方可一鍵展開「馬力圖」或「賽道刷圈」（鈴鹿／蒙札／利曼／筑波 AI 自動加減速退檔補油）。

「操作重播・量測與原聲參考」可錄製 120 Hz 操作，在同一改裝設定下切換音色做同軌重播。JSON 包含完整輸入，CSV 的轉速與車速約 40 Hz，另記錄換檔。重點車款附原廠／賽事測速錨點、CC0 參考試聽與原聲連結。 [錄音與量測來源](docs/SOURCES.md#m23m26-物理聲學合成同軌重播與擴充車款)

道路物理與操作錄製在獨立 Web Worker 執行。正式站首次連線載入並顯示「可離線」後，可在斷網時重新開啟同一頁使用模擬器、像素舞台與內建聲音。快取依網站版本更新，需以 `npm run build` 產生正式版資源。 [手機驗收清單](docs/MOBILE_QA.md)

「耐力賽」提供 Cadillac V-Series.R、Porsche 963、BMW M Hybrid V8、Acura ARX-06、499P、GR010 Hybrid 和 Valkyrie AMR-LMH。按「出站待命」後依車型出站。回站前降到 60 km/h 以下，進入維修區後到指定位置煞停。 [完整計畫書](PLAN.md) · [車速核對表](data/SPEED_AUDIT.csv)

模型以指定版本的原廠規格為基礎。跨市場傳動、近似斷油點與實測缺項列在來源。預設採純滾動，車速納入煞車、滾阻與風阻。像素車體、聲浪、完整動力曲線及故障閾值採近似。 [車款清單](data/MODEL_CATALOG.csv) · [來源與模擬車速](docs/SOURCES.md)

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
