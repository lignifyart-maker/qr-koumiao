# Contributing to QR口苗

A pasted link should be enough. Keep the QR bitmap still, make feedback interruptible and keep exported files independent of the mascot.

## Local development

Use Node.js 22 or newer with npm. From the repository root:

```sh
npm ci
npm run dev
```

Visit [the local server](http://127.0.0.1:4173/qr-koumiao/). It binds to loopback only and uses a subpath like Pages. Run `npm run build` after edits. If a previous service worker is active, reload once more after the new worker activates, or use a fresh test profile. Stop the server with Ctrl+C.

- `src/app.ts` connects the input, file exports and share sheet. The paste button reads the clipboard only on a click.
- `src/qr.ts` validates HTTP(S) links, encodes one UTF-8 byte segment at correction level M, and renders both formats from one matrix.
- `src/pocket.ts` handles file drops, selection, previews and the viewer. `src/media.ts` prepares raster thumbnails and accepts only recognized small image formats. No image server or upload is needed.
- `src/media-worker.ts` runs GIF compression and QR reading in disposable workers. `src/gif.ts` composites partial frames, keeps significant changes, preserves elapsed time where possible, and compares actual GIF encodings. `scripts/pocket-demo.mjs` animates the brand icon to produce the built-in sample.
- `src/motion.ts` and `src/sounds.ts` share the four contact times in milliseconds. Each new paste cancels the previous animation. The visual fade is never drawn into the PNG.
- `src/sw.js` caches an explicit list of same-site assets. The build derives the cache key from their contents. Avoid third-party runtime requests.
- `scripts/build.mjs` assembles the website and a fully inlined HTML file, including licenses. `node scripts/preview.mjs` uses the built app in Chromium to regenerate the social preview. Rebuild after updating the preview.

## Checks

```sh
npx playwright install chromium
npm test
```

For Firefox and WebKit install those browsers too with `npx playwright install firefox webkit`, then set `BROWSERS=chromium,firefox,webkit` before running `npm test`. In PowerShell use `$env:BROWSERS='chromium,firefox,webkit'`. Set `TEST_PORT` to move the test server from port 4191.

Tests independently decode the PNG and rasterized SVG with jsQR, compare pixels, check the margin, exercise quick pastes, simulate clipboard and sharing permissions, inspect timing and motion settings, and shut down a dedicated server to check offline reloading. The browser integrations use synthetic data. Please don't attach private links to issues.

A browser viewport is an approximation. Before a release, try the share sheet and scan a physical proof on actual devices when available. Include browser and OS versions in reports.

## Image links and capacity

Open `#media` for the file picker or `#gif` to process the sample. Keep both image link formats readable on future deployments.

- Easy scan uses `v.html#g=` and a QR numeric segment. `src/compact.ts` packs dimensions, palette, frame delays, a compressed pixel stream and a checksum. Decimal conversion uses a leading sentinel to preserve all bytes. The viewer reconstructs a looping GIF locally. The production budget of 155 bytes leaves room for the viewer address and segment headers in version 10 at level M (57 × 57 modules). Longer deployment URLs reduce that budget. Deploy the entire `dist/` directory, including `v.html`. This route loads the decoder even if an older service worker is still handling the main page.
- Still pictures, More detail and previous releases use unpadded base64url image bytes after `#p=`. These links target 2,000 ASCII characters including the viewer address. The public site has room for about 1.46 KB of binary image data. Link mode supports [2,331 bytes at version 40, level M](https://www.qrcode.com/en/about/versionPage/versionPage31_40.html).

The hosted build points image codes to the page serving the app. Use a publicly reachable URL for sharing. The standalone HTML uses the build's Pages URL for the viewer. The offline reader recovers the bytes without navigating to an embedded address. Only the app shell is cached. Fragments are visible to browsers, scanners and anyone with the link.

Opening a GIF prepares a separate download in a worker. `enlargeGif` in `src/gif.ts` composites the small image frames, resamples them to a 340-pixel long edge, and writes a GIF with a shared palette and the original frame delays and loop setting. The download uses only the thumbnail bytes, including in reduced-motion mode. The viewer cancels pending work and releases the object URL on close. `tests/check-gif.mjs` compares decoded downloads with the source thumbnail across the entire frame.

The input cap is 32 MiB. GIF processing also limits screen area, frame count and total work to bound memory and processing time. A new drop cancels the prior job. Keep `blob:` workers and `data:`/ `blob:` images available when adding a Content Security Policy. The worker is bundled into both builds.

## Self-hosting

Set `GITHUB_REPOSITORY` to `owner/repo` before building a fork so its demo URL and GitHub links point to your Pages project. The original app defaults to `lignifyart-maker/qr-koumiao`. Update the documentation links separately on forks. For custom domains, change the public home URL in the build script.

1. Run `npm run build` in a clean checkout.
2. Serve only the contents of `dist/` from the same HTTPS directory. Use relative paths and serve the service worker as JavaScript. The original project's Pages source is the root of the `gh-pages` branch.
3. Check the live sample, scan it, save a PNG and reload offline. Attach `release/qr-koumiao.html` as a release asset if desired.

The static website needs no server-side app, database or credentials. The standalone HTML works when opened directly, subject to each browser's clipboard and sharing support.

## Updating font subsets

The checked-in WOFF2 files are ready to use. This optional step is needed only when adding Chinese UI glyphs or updating typography. The fixed weights also support browser engines that ignore variable axes.

Install the locked npm dependencies, Python 3 with fonttools and brotli, and download [ChironGoRoundTC[wght].ttf](https://raw.githubusercontent.com/google/fonts/main/ofl/chirongoroundtc/ChironGoRoundTC%5Bwght%5D.ttf). The script checks its Git blob hash against the original version before subsetting.

```sh
python scripts/font.py /path/to/chiron.ttf
npm run build
```

If the upstream file changes, review the new font and its license before updating the expected hash. Keep the original font notices with redistributed copies.
