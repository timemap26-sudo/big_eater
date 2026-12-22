# 大胃王

用 iPad 鏡頭玩的大食比賽：把手往嘴裡塞，塞越快，一口吃越多。

**開始玩：https://timemap26-sudo.github.io/big_eater/**（用 iPad 的 Safari 開，允許使用相機）

## 玩法

- 選一道菜、人數（一個人對三位電腦選手，或兩人對戰）和時間。
- 臉和雙手入鏡，先練習塞兩口，倒數後開始。
- 手離開嘴邊再送回嘴裡算一次，雙手可以輪流。
- 每秒 2 次以上，一次吃 2 口；每秒 3.5 次以上，一次吃 3 口。

鏡頭畫面只在裝置上辨識，不會上傳。最佳紀錄存在瀏覽器裡。

## 開發

純靜態網頁，不用建置。推到 `main` 就會由 GitHub Pages 發佈。

```bash
python3 -m http.server 8000
node --test test/*.mjs
```

| 檔案 | 內容 |
| --- | --- |
| `js/bite.js` | 「一口」的判定和速度檔位，手感在這裡調 |
| `js/tracker.js` | MediaPipe 姿勢辨識，找嘴巴和手 |
| `js/stage.js` | 食物、腮紅、盤子塔的繪圖 |
| `js/main.js` | 流程、計分、電腦選手的速度 |
| `tools/subset-font.py` | 改了介面文字後，重新產生字型 |
| `tools/og.html` | 分享預覽圖 `assets/og.png` 的原稿 |

網址加 `?delegate=gpu` 可以改用 GPU 辨識。

## 授權

`vendor/mediapipe` 是 Google MediaPipe（Apache 2.0），字型 Chiron GoRound TC 使用 SIL OFL 1.1。
