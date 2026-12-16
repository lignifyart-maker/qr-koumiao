# 讓你家的 AI 幫忙 · QR Meow for assistants

[QR Meow](https://lignifyart-maker.github.io/qr-meow/) works without AI. If you already use a coding assistant, here is a small task it can help with.

## 複製這段給你的 AI

> 請讀 https://github.com/lignifyart-maker/qr-meow 的 README 和 guides/shortcuts.md。我常把連結放進簡報、活動海報或作品介紹。依照我平常使用的裝置和工具，推薦最省步驟的做法。先列出一個現在就能用的方式和一個可選捷徑。如果要改我的裝置設定，先說明如何還原，等我決定再設定。請用公開範例網址示範。

> Read the QR Meow README and shortcuts guide. Recommend the quickest way to generate a QR code in my existing workflow, plus one optional shortcut. Show me a public example and explain how to undo any changes before you change my settings.

## Example integrations

- **Slides** — Paste the event URL, copy the PNG into the slide, and add the original clickable link for remote attendees.
- **Print** — Export SVG, keep the white margin, and scan a printed proof.
- **Desktop** — Bookmark QR Meow, pin the installed web app or use the optional bookmarklet. To use a local HTML download, point a desktop shortcut to that file.
- **Public links** — Construct a URL in the browser using this pattern.

```js
const home = 'https://lignifyart-maker.github.io/qr-meow/'
const link = 'https://example.org/event?day=2&tag=貓#map'
const launch = home + '#url=' + encodeURIComponent(link)
```

QR Meow reads a single `#url=` fragment and then removes it using the history API. Encode the payload once. Preserve its full query string and any nested fragment. The launcher and browser may retain it. Avoid credentials and private links. Use the offline file and manual paste for sensitive local work.

There is no server API or tracking redirect. The app does not need an API token, browser extension, environment secret or account.
