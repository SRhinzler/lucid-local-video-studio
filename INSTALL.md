# Install Lucid

Lucid is a Progressive Web App (PWA). It runs on Android and Windows in a modern browser. It installs from the browser and works offline. You do not need an app store, an API key, or an account.

## Android (Chrome)

1. Open **https://srhinzler.github.io/lucid-local-video-studio/** in Chrome.
2. Tap the **⋮** menu in the top right.
3. Tap **Add to Home screen** or **Install app**.
4. Confirm.
5. Lucid now has an icon on your home screen and opens in its own window.
6. Use it once while online so it can save the app for offline use. After that, it works without a network.

If you do not see the install option, open the site in Chrome and wait a few seconds. Look for the install icon in the address bar or the "Install app" button in the page header.

## Windows (Edge or Chrome)

1. Open **https://srhinzler.github.io/lucid-local-video-studio/** in Edge or Chrome.
2. Click the install icon in the address bar. It looks like a small screen with a down arrow.
   Or open the browser menu and choose **Install Lucid** (Chrome) or **Install this site as an app** (Edge).
3. Confirm. Lucid opens in its own window.
4. Use it once while online. After that, it works offline.

You can also click **Install app** in the top right of the Lucid page for the same result.

## Offline install file (ZIP)

The release page has a ZIP file with the built app:

**Lucid-Offline-App-v1.0.0.zip**

1. Download the ZIP from the Releases page.
2. Unzip it. You get `index.html`, `sw.js`, `manifest.webmanifest`, `assets/`, and `icons/`.
3. Host the folder on any static web server with HTTPS, or on a local web server.
4. Open the hosted address in Chrome or Edge and install it as above.

Some local options:

- `npx serve .` or `python3 -m http.server 8080` inside the unzipped folder.
- Then open `http://localhost:8080` in Chrome or Edge.

Do not open `index.html` directly from your disk. The `file://` address does not let the app use modules or the service worker, so it will not work offline.

## Offline use

After the first online load, Lucid saves itself on the device. The page header shows **Offline ready** when this is done. You can then turn off Wi-Fi and mobile data. Prompts, rendering, audio, and export stay on the device.

## Export notes

- Export records the film in real time. A 6 second film takes about 6 seconds to export.
- MP4 is tried first. WebM is the fallback.
- Keep the tab open and in front while it exports.
- The file goes to your browser Downloads folder.

## No APK or EXE

There is no Android APK or Windows EXE in this repository. GitHub Pages serves the installable app, and the browser installs it as a PWA. This keeps the app self-contained and free of app-store packaging.
