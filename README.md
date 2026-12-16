# 🐾 QR口苗

**Paste a link or drop a file. A cat stamps your QR code in four tiny taps.**

[**Try QR口苗 →**](https://lignifyart-maker.github.io/qr-koumiao/) · [繁體中文](README.zh-Hant.md) · [Download one offline HTML file](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) · [Phone & desktop shortcuts](guides/shortcuts.md)

[![QR口苗 pasting a URL, stamping the code and copying the image](media/demo.gif)](https://lignifyart-maker.github.io/qr-koumiao/)

The first paw leaves a faint print. Three quick taps darken it. **The download is ready on the first tap.** Try the sample link, turn on sound, and pet the cat.

## Give a quick preview during a talk

[**Choose a file →**](https://lignifyart-maker.github.io/qr-koumiao/#media) On a phone use **File / GIF → Choose**. On desktop drop one file anywhere.

Try a slide deck. Tap the small preview to check the excerpt. Then enlarge the QR code so your audience can scan it and open the link. The slides appear as a short GIF. No sign-in or original file download is needed.

| Scan or [open a sample](https://lignifyart-maker.github.io/qr-koumiao/f.html#f=262568607699487036327542808928685771863105030354353629420218149405406825155588735817163417410982147509690519569150680939659821559150833129468019591679265461411250682160736436721848436074132400264509153416314157339660838107135582453677539094746932188696954862293893532072574) | What the recipient sees |
| --- | --- |
| <img src="media/cat-walk-qr.png" width="244" alt="Sample QR code for a three-slide walk itinerary"> | <img src="media/cat-walk-preview.gif" width="244" alt="A three-slide excerpt in Traditional Chinese about a Sunday walk"> |

| Input | What gets shared |
| --- | --- |
| A pasted or dragged link | The destination itself |
| GIF, JPG, PNG, still WebP | Sampled animation, or a photo with a soft passing highlight in Easy scan |
| PDF, Word, presentations | Text excerpts from up to two PDF pages or three slides. A PDF with no usable text may become a picture of page one |
| Spreadsheets, CSV, plain text | A few cells or an excerpt. Links inside files stay plain text |
| Video or audio | A few silent frames or a waveform and duration |
| ZIP or other files | Selected file types and counts for ZIP. Type and size only when preview is unavailable |

Common DOCX, PPTX, XLSX, ODT, ODP and ODS files are supported. Limits for content previews are 12 MiB for PDFs, 32 MiB for Office, ZIP and images, 128 MiB for video, and 6 MiB and two minutes for audio. Media support depends on browser codecs. Locked, large or unreadable files show a file card or a warning. **Info only** is available for any file. The preview is a quick summary. To share the full file, paste a sharing link with suitable access controls.

### Before sharing

- Before presenting or selecting anything sensitive, choose **File / GIF → Info only**. This only reads the extension and size. The app never adds the original filename to a preview.
- Documents may include hidden text. Short messages may fit in full. Tap the thumbnail, expand **Review all text in this code** and check it before sharing. Changing the options cannot revoke existing copies.
- The preview lives in the [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). The original stays on the device. **Previews are unencrypted** and anyone with the code or complete link can save or forward them. Scanner apps can keep copies. Only open files from sources you trust.
- Check the destination before opening a QR link. Hosted previews at `lignifyart-maker.github.io/qr-koumiao/` never ask for payment, passwords or software installation. Link codes point directly to the chosen site. [FTC advice on QR phishing](https://consumer.ftc.gov/consumer-alerts/2023/12/scammers-hide-harmful-links-qr-codes-steal-your-information)

## Put an animated GIF inside a QR code

[**Try the animated cat →**](https://lignifyart-maker.github.io/qr-koumiao/#gif) · [Choose your own photo or GIF](https://lignifyart-maker.github.io/qr-koumiao/#media)

1. Drop one original `.gif` anywhere on the page. On a phone, tap **File / GIF → Choose**. JPG, PNG and still WebP also work.
2. GIFs default to **Easy scan**, which limits the QR grid to 57 × 57 modules. Tap **Preview GIF** to see what someone will receive. Choose **More detail** to trade a denser code for more image data.
3. Tap the QR code to enlarge it or send its PNG. **Scan and open the link to see the animation enlarged. Tap the image for a full-screen view.** No download required. With reduced motion enabled, tap **Play GIF**.
4. Tap **Save GIF** to download just the animation. Its longer side will be **340 pixels**. The file keeps the thumbnail’s proportions, timing and loop settings, even if the viewer is showing a still.

The viewer scales the thumbnail smoothly to fit the screen. The result may look soft. For example, Easy scan turns the 128 × 128, nine-frame cat sample into a 13 × 13 animation with eight frames. Saving it produces a **340 × 340 GIF with eight frames**. Enlargement happens on the receiving device and works with previously shared codes.

The original file stays on your device. The viewer link carries the small image in its [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). Anyone with the code or the full link can view it. The first visit normally needs an internet connection to load the viewer. Already have the QR image on your phone? Open **File / GIF → Read QR** to recover it locally, even in the standalone edition.

**Best for stickers, reactions and tiny photos.** Choose an image up to 32 MiB. More detail keeps photos still. The thumbnail in the QR fits within 96 × 96 pixels and 16 frames, with transparent areas flattened onto white. Detailed animation may get much smaller or skip frames. The app reports oversized inputs and animations that lose all motion. Only the small version can be recovered. To share the original, use its sharing link. If the dense code is hard to scan, enlarge it or copy the viewer link.

## Make a code for a link

1. Paste a web address anywhere on the page. Bare domains get `https://`.
2. Tap the code to enlarge it. Copy the image into slides, save a PNG, or use the arrow beside **Save PNG** for vector SVG.
3. On supported phones, **Share** sends the PNG to the system share sheet. Otherwise it opens a larger code with copy and download options.

**No account, ads, tracking redirect or watermark.** In Link mode, the code contains your original web address. It keeps working as long as the destination works, even if this generator disappears. Anyone with the image can read the entire link. Keep sensitive links to yourself.

- **Private.** All encoding and sound synthesis happen on your device. QR口苗 never fetches a preview, stores a URL history or calls a QR service. The web host can log requests for the app itself.
- **Offline.** Open the [live app](https://lignifyart-maker.github.io/qr-koumiao/) once and check the shield in the footer for cache readiness. For a permanent local copy, save the [standalone HTML](https://github.com/lignifyart-maker/qr-koumiao/releases/latest/download/qr-koumiao.html) and open it directly.
- **PDF previews.** The web app downloads its PDF reader only when you first preview a PDF. The document stays on your device. Preview one PDF online to cache the reader for offline use. Without the reader, you still get a card with the file type and size. Scanning a preview and choosing **Info only** both work without it. The standalone file includes the reader.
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
