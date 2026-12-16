# 🐾 QR口苗

**貼上網址，或把照片、GIF 拖進來，讓貓掌幫你印一張 QR Code。**

[**立即使用 →**](https://lignifyart-maker.github.io/qr-koumiao/) · [English](README.md) · [下載單檔離線版](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) · [電腦與手機捷徑](guides/shortcuts.md)

[![一隻橘白貓用肉球拍出 QR Code](media/preview.png)](https://lignifyart-maker.github.io/qr-koumiao/)

第一掌有點淡。小貓趕緊補了三掌，剛好印清楚。四下只要 **0.23 秒**，第一下就能下載完整黑白圖。

## 試試把 GIF 裝進一張碼

[**讓小貓送你一顆愛心 →**](https://lignifyart-maker.github.io/qr-koumiao/#gif) · [選自己的照片或 GIF](https://lignifyart-maker.github.io/qr-koumiao/#media)

1. 把一個原始 `.gif` 檔拖到頁面任何地方。手機點「照片 / GIF」→「選檔」，也能選 JPG、PNG 和靜態 WebP。
2. GIF 預設用**好掃版**，QR Code 最多 57 × 57 格。貓掌會調整尺寸、色彩和影格，點「預覽小動圖」就能看朋友會收到的版本。想多留一點細節，可切到「細節版」，碼會比較密。
3. 點 QR Code 放大給朋友掃，或分享下載的 PNG。**朋友掃碼點開連結，縮圖就會放大播放，點圖還能看全螢幕。** 不用先下載。開啟「減少動態效果」時，按「播放 GIF」就會動。
4. 點「存 GIF」就能下載放大的動圖。長邊固定為 **340 像素**，另一邊依原比例縮放。檔案只含動圖，保留縮圖的播放速度和循環方式。即使現在看的是靜態預覽，也能存成動畫。

以內建小貓為例，好掃版把 128 × 128 像素的 9 格動畫縮成 13 × 13 像素、8 格動作。點「存 GIF」下載的檔案是 **340 × 340 像素、8 格動作**。放大後仍會有些模糊。放大只在看圖裝置上進行，已經分享的碼也能用。

圖檔在裝置上處理。縮圖資料放在看圖網址的 [`#` 後面](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)，原檔不會上傳。拿到碼或完整連結的人都能看到小圖。第一次開啟看圖頁通常需要網路。若收到的是手機裡的 QR 圖，可在網頁或單檔離線版選「照片 / GIF」→「讀取 QR 圖」，直接讀回小圖。

**適合簡單貼圖、表情和小照片。** 一次一個檔案，上限 32 MB。縮圖最長邊 96 像素，動畫最多保留 16 格，透明區域會變成白底。較複雜的 GIF 會更小或跳格，部分過大或無法保留動作的檔案會顯示提示。無法從碼裡取回原檔。要分享完整畫質，請改用原檔的分享網址。照片和細節版的碼可能很密，請將白邊一起掃入，或複製看圖網址。

## 把網址變成 QR Code

1. 複製網址，打開 QR口苗，直接貼上。也可以按「用範例網址試試」。
2. 點圖放大，讓朋友用手機掃。要貼進簡報就按「複製圖片」。
3. 下載 PNG 直接用，或點旁邊的小箭頭下載 SVG 向量圖。支援系統分享的手機還能把圖片直接送到其他 App。

點右上角的喇叭可以靜音。手動打字時不會每個字都響。開啟系統的「減少動態效果」就會直接顯示成品。還有一個小彩蛋，試試摸小貓的頭。

## 印完之後

- 網址模式直接寫入原網址，沒有 QR口苗的中繼轉址、掃描額度或訂閱。只要原本的連結有效，印好的碼就能用。若網站搬家、短網址到期或原連結需要登入，掃描結果仍會受到影響。
- 匯出的黑白碼沒有浮水印或音效。四周有四格白邊，排版時請保留。大量印刷前請先用手機掃一張實際尺寸的樣張。
- 所有網址都在裝置上處理。程式不連進你貼上的網站，也不建立網址歷史。拿到 QR 圖的人可以讀出完整網址，請留意分享範圍。
- 瀏覽器會記住語言與音效選擇。第一次上網載入後，點頁尾盾牌可查看離線快取狀態。GitHub Pages 代管服務可能記錄對本站的連線資訊。
- 想完全離線保存，下載 [單檔 HTML](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html)，雙擊即可使用。若瀏覽器限制剪貼簿或分享，仍可手動貼上與下載圖片。

## 帶進每天的工作

[電腦桌面、書籤列、iPhone 和 Android 教學](guides/shortcuts.md) · [給你家 AI 讀的整合範例](guides/for-ai.md)

開發者可安裝 Node.js 22 以上版本，執行 `npm ci` 和 `npm run dev`。[建置、測試和自己架站](CONTRIBUTING.md)

喜歡這隻貓，歡迎在 [GitHub](https://github.com/lignifyart-maker/qr-koumiao) 給牠一顆星 ⭐

[MIT 授權](LICENSE) · [字型與第三方授權](THIRD_PARTY.md)
