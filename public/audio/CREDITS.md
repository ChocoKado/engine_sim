# 引擎錄音來源

以下四段錄音由作者在 Freesound 以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 釋出。遊戲採用公開的高品質預覽音檔，剪輯、濾波、調整音量與音高，並將持續音製作成無縫循環。各段合併為單聲道 24 kHz、16 位元的 `motor-bank.wav`。

| 檔內起始取樣位置 | 原始錄音與作者 | 遊戲用途 |
| ---: | --- | --- |
| 0 | [car idle](https://freesound.org/people/seth-m/sounds/269771/) ／ seth-m | 2002 Mini Cooper 四缸暖車怠速 |
| 48000 | [Classic Car Idle.wav](https://freesound.org/people/jackthemurray/sounds/348430/) ／ jackthemurray | 350 Rocket V8 怠速 |
| 96000、132000 | [Import car revs on Chassis Dyno with Turbo.wav](https://freesound.org/people/editboy23/sounds/496171/) ／ editboy23 | Toyota Supra 馬力機中、高轉錄音，依各引擎的點火頻率混入加速聲 |
| 156000 | [Turbo Spooling and Blow Off.WAV](https://freesound.org/people/EwanPenman11/sounds/659544/) ／ EwanPenman11 | 增壓後收油的洩壓聲 |

錄音與即時合成的排氣脈衝、進氣、渦輪和皮帶驅動增壓器聲音混合。混合動力原型車起步所用的 `traction.wav`（電機驅動音）與 `catch.wav`（V8 接合點火聲）為本專案合成產生之單聲道音效，主引擎聲浪仍沿用原有架構。遊戲中的車型共用部分音色，並非每輛實車各自的完整錄音。
