# 🐾 QR口苗

**Paste a link. A cat stamps out your QR code in four tiny taps.**

[**Try QR口苗 →**](https://lignifyart-maker.github.io/qr-koumiao/) · [繁體中文](README.zh-Hant.md) · [Download one offline HTML file](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) · [Phone & desktop shortcuts](guides/shortcuts.md)

[![QR口苗 pasting a URL, stamping the code and copying the image](media/demo.gif)](https://lignifyart-maker.github.io/qr-koumiao/)

The first paw leaves a faint print. Three quick taps darken it. **The download is ready on the first tap.** Try the sample link, turn on sound, and pet the cat.

## Use it

1. Paste a web address anywhere on the page. Bare domains get `https://`.
2. Tap the code to enlarge it. Copy the image into slides, save a PNG, or use the arrow beside **Save PNG** for vector SVG.
3. On supported phones, **Share** sends the PNG to the system share sheet. Otherwise it opens a larger code with copy and download options.

**No account, ads, tracking redirect or watermark.** The code contains your original web address. It keeps working as long as the destination works, even if this generator disappears. Anyone with the image can read the entire link. Keep sensitive links to yourself.

- **Private.** All encoding and sound synthesis happen on your device. QR口苗 never fetches a preview, stores a URL history or calls a QR service. The web host can log requests for the app itself.
- **Offline.** Open the [live app](https://lignifyart-maker.github.io/qr-koumiao/) once and check the shield in the footer for cache readiness. For a permanent local copy, save the [standalone HTML](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) and open it directly.
- **Quiet when you want it.** Toggle sound in the header. Typing updates the code silently. Reduced motion skips paw animations. The site remembers your language and sound preference on this device.
- **Ready to print.** Exports have a white four-module margin. Always test a physical proof before printing a batch.

## Keep a cat on your desk

Open **Add a shortcut** for a desktop bookmarklet and phone instructions. [See the step-by-step guide](guides/shortcuts.md) or [give your coding assistant this prompt](guides/for-ai.md). No extension, account or API key is required.

To open a public link from another tool, put `encodeURIComponent(url)` after `#url=`. [Try the example](https://lignifyart-maker.github.io/qr-koumiao/#url=https%3A%2F%2Fexample.org%2F). The app reads and removes the fragment. The browser or the app that launched it may still retain the original address.

## Develop

Node.js 22+ and npm are required only for development.

```sh
npm ci
npm run dev
```

Open [the local preview](http://127.0.0.1:4173/qr-koumiao/). Run `npm run build` after editing. The build outputs a self-hostable `dist/` folder and a single `release/qr-koumiao.html`. [Tests, design notes and hosting instructions](CONTRIBUTING.md).

Made by [lignifyart-maker](https://github.com/lignifyart-maker). If QR口苗 helped you, a GitHub star helps others find the cat.

[MIT](LICENSE) · [Third-party licenses](THIRD_PARTY.md)
