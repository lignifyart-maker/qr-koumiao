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
- `src/qr.ts` validates HTTP(S) links, uses UTF-8 bytes and an optional numeric segment at correction level M, and renders both formats from one matrix.
- `src/pocket.ts` handles file drops, selection, previews and the viewer. `src/media.ts` chooses a bounded local preview from an allowlist. Info only skips all content reads. Never follow a link found inside a file.
- `src/media-worker.ts` runs GIF compression and QR reading in disposable workers. `src/gif.ts` composites partial frames, keeps significant changes, preserves elapsed time where possible, and compares actual GIF encodings. `scripts/pocket-demo.mjs` animates the brand icon to produce the built-in sample.
- `src/motion.ts` and `src/sounds.ts` share the four contact times in milliseconds. Each new paste cancels the previous animation. The visual fade is never drawn into the PNG.
- `src/sw.js` caches an explicit list of same-site assets. The build emits SHA-256 digests so the installer can reuse exact matches from the previous app version or browser cache. Keep published bytes identical to `dist/` after HTTP decompression. Avoid third-party runtime requests.
- `scripts/build.mjs` assembles the website and a fully inlined HTML file, including licenses. `node scripts/preview.mjs` uses the built app in Chromium to regenerate the social preview. Rebuild after updating the preview.

## Checks

```sh
npx playwright install chromium
npm test
```

For Firefox and WebKit install those browsers too with `npx playwright install firefox webkit`, then set `BROWSERS=chromium,firefox,webkit` before running `npm test`. In PowerShell use `$env:BROWSERS='chromium,firefox,webkit'`. Set `TEST_PORT` to move the test server from port 4191.

Tests independently decode the PNG and rasterized SVG with jsQR, compare pixels, check the margin, exercise quick pastes, simulate clipboard and sharing permissions, inspect timing and motion settings, and shut down a dedicated server to check offline reloading. The browser integrations use synthetic data. Please don't attach private links to issues.

A browser viewport is an approximation. Before a release, try the share sheet and scan a physical proof on actual devices when available. Include browser and OS versions in reports.

## File previews and capacity

Open `#media` for the file picker or `#gif` to process the sample. Keep all four link formats readable on future deployments.

- Easy scan uses `v.html#g=` and a QR numeric segment. `src/compact.ts` packs dimensions, palette, frame delays, a compressed pixel stream and a checksum. Decimal conversion uses a leading sentinel to preserve all bytes. The viewer reconstructs a looping GIF locally. The production budget of 155 bytes leaves room for the viewer address and segment headers in version 10 at level M (57 × 57 modules). Longer deployment URLs reduce that budget. Deploy the entire `dist/` directory, including `v.html`. This route loads the decoder even if an older service worker is still handling the main page.
- Easy photos and rasterized pages use `f.html#s=` with one compact frame, rendered locally with a passing highlight. `f.html#f=` carries a versioned card with a label and bounded text, waveform, or file size. These use the same numeric segment and budget. Checksums detect broken data, not forgery. Treat every input as untrusted.
- `src/file-card.ts` validates both structure and text before drawing into a fixed 340 × 340 canvas. Only plain text can reach the review panel. File previews never create live links or markup. The GIF renderer works from pixels. Rendered fonts and some line breaks depend on the receiving device.
- Detailed still pictures, More detail GIFs and previous releases use unpadded base64url image bytes after `#p=`. These links target 2,000 ASCII characters including the viewer address. The public site has room for about 1.46 KB of binary image data. Link mode supports [2,331 bytes at version 40, level M](https://www.qrcode.com/en/about/versionPage/versionPage31_40.html).

The hosted build points image codes to the page serving the app. Use a publicly reachable URL for sharing. The standalone HTML uses the build's Pages URL for the viewer. The offline reader recovers the bytes without navigating to an embedded address. The service worker caches the app shell and the optional PDF reader. Fragments are visible to browsers, scanners and anyone with the link.

Opening a GIF prepares a separate download in a worker. `enlargeGif` in `src/gif.ts` composites the small image frames, resamples them to a 340-pixel long edge, and writes a GIF with a shared palette and the original frame delays and loop setting. The download uses only the thumbnail bytes, including in reduced-motion mode. The viewer cancels pending work and releases the object URL on close. `tests/check-gif.mjs` compares decoded downloads with the source thumbnail across the entire frame.

## File handling and security

- `src/documents.ts` reads a maximum of 12 KiB for text or 32 MiB for ZIP-based files. ZIP summaries use the central directory. Document XML is selected by path, inflated with output limits and checked against the CRC before detached parsing. Keep DTDs, external relationships, active macros and arbitrary archive paths out of previews.
- `src/pdf-reader.ts` starts a disposable PDF.js worker with a 12 MiB file cap and a seven-second timeout. The worker has only bundled character maps and takes raw bytes. It never launches a PDF viewer or executes document actions. Unsupported pages may yield only file info. Keep `pdf-reader.js` and `f.html` in deployments. Retain both PDF.js and Adobe notices.
- Keep `pdf-reader.js` out of the initial download. The service worker caches that fixed script on first use and preserves an identical copy during upgrades. An early PDF preview can ask the newly active service worker to cache the script using a fixed message. Never pass a file, URL or preview to the service worker. Check a fresh install, first use without connectivity, online retry and an offline reload.
- Images are capped at 32 MiB. GIFs also have limits on screen area, frame count and composite work. `src/file-media.ts` reads local media blobs with size checks, limited video samples and a two-minute audio cap. Unsupported codecs fall back to file info. Abort superseded jobs and revoke blob URLs.
- The build embeds a Content Security Policy with no fetch connections, object loading or form submissions from the page. Retain local and blob workers, static same-origin resources, inline script hashes and data/blob images. A separate service worker caches only named app resources. Check both the hosted build and standalone file.
- File limits and timeouts reduce exposure. They cannot promise safe processing of arbitrary files or detect every secret. Excerpts can include entire short documents or hidden content. Use synthetic fixtures only, review dependency updates and keep real documents and addresses out of logs and issues.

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
