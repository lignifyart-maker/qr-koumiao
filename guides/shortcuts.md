# 把 QR口苗放到手邊 · Shortcuts

[開啟 QR口苗 / Open QR口苗](https://lignifyart-maker.github.io/qr-koumiao/) · [README](../README.md)

## 電腦 · Desktop

- **書籤**　打開 QR口苗，按 Windows 的 `Ctrl+D` 或 Mac 的 `⌘+D`。
- **桌面捷徑**　Chrome 右上角選單 →「投放、儲存及分享」→「建立捷徑」。若顯示可安裝，亦可在 QR口苗「加入捷徑」中按「安裝 QR口苗」。
- **把現在看的網站直接轉成碼**　在 QR口苗按「加入捷徑」→「電腦」，把「用 QR口苗印這頁」拖到書籤列。打開要分享的公開網頁，點這個書籤。QR口苗會在新分頁顯示結果。Chrome 可按 `Ctrl/⌘ + Shift + B` 切換書籤列。

The desktop bookmarklet reads the address of the current page only when clicked. Drag **Print with QR口苗** from **Add a shortcut → Desktop** to your bookmarks bar. Click it on a public page to open QR口苗 in a new tab. If your browser blocks it, paste normally. The shortcut contains no third-party scripts.

瀏覽器內建頁面、部分網站或內建瀏覽器可能不允許書籤腳本。若沒有反應，改用複製貼上。避免把含登入憑證、私人文件或限時存取權的網址交給書籤。

<a id="ios"></a>
## iPhone / iPad

**加到主畫面**　用 Safari 開啟 QR口苗 → 分享 → 加入主畫面 → 若有「打開為網頁 App」則開啟 → 加入。若從 Threads 或 LINE 點進來找不到此選項，先改用 Safari 開啟。

**選用的分享選單捷徑**　希望瀏覽文章時直接製作 QR Code，可以用 Apple「捷徑」手動設定。動作名稱依系統版本略有差異。

1. 在「捷徑」建立名為「用 QR口苗印」的捷徑。在詳細資訊開啟「在分享表單中顯示」，將接收的輸入類型設為網址。
2. 加入「取得輸入中的 URL」，再用「取得列表中的項目」取第一個網址。
3. 加入「URL 編碼」，模式設為編碼，輸入用上一步的網址。只編碼這一次。
4. 加入「文字」動作，貼入以下前綴。緊接著插入上一步編碼輸出的變數，中間不要加空格或換行。

   ```text
   https://lignifyart-maker.github.io/qr-koumiao/#url=
   ```

5. 將這段文字交給「打開 URL」。在 Safari 分享一個公開網頁，選「用 QR口苗印」。先用範例頁試一次，確認 QR口苗顯示的網址正確。

**English.** In Safari use Share → Add to Home Screen. For a Share Sheet shortcut, accept URLs, extract the first URL, URL-encode it once, append the result to the prefix above using Text and pass the text to Open URLs. Share just one public link at a time. This recipe is provided for manual setup.

[Apple 主畫面教學](https://support.apple.com/zh-tw/guide/iphone/iphea86e5236/ios) · [Apple 分享表單](https://support.apple.com/zh-tw/guide/shortcuts/apd163eb9f95/ios)

## Android

使用 Chrome 開啟 QR口苗，點右上角 ⋮ →「安裝並建立捷徑」或「加到主畫面」→「安裝」或「建立捷徑」。日後複製網址，點主畫面的貓咪，再按「貼上」。若剪貼簿權限關閉，長按輸入框貼上即可。

In Chrome, open the menu and choose Add to Home screen or Install. Copy the link, launch QR口苗 and tap Paste. Long-press the field to paste if your browser denies clipboard access.

[Chrome 網站捷徑](https://support.google.com/chrome/answer/15085120?co=GENIE.Platform%3DDesktop&hl=zh-Hant) · [Android 網頁應用程式](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=zh-hant)

## 離線與分享 · Offline and sharing

首次使用時先連線，按頁尾盾牌確認離線快取已就緒。若要離線預覽 PDF，請先連線預覽一份 PDF，讓瀏覽器另外快取閱讀程式。清除網站資料可能移除快取。也可以下載內建閱讀程式的 [單檔 HTML](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html)。

Open the app online and check the shield in the footer before going offline. To preview PDFs offline, preview one PDF while connected so your browser can cache the reader. Clearing site data can remove this cache. The [standalone HTML](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) includes the reader.

Touch the code to enlarge it. On compatible devices, **Share** hands the PNG to the system. If another person is reading on the same phone, include the original clickable URL alongside the image.
