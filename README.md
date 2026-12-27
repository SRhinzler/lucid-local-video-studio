# Lucid — Local video studio

Lucid turns a sentence into a short animated film. It runs fully on your device. There is no cloud model, no API key, and no upload.

**Open and install: [srhinzler.github.io/lucid-local-video-studio](https://srhinzler.github.io/lucid-local-video-studio/)**

![Lucid — Local video studio](docs/screenshot.jpg)

## Install on Android

Lucid is a Progressive Web App (PWA). It installs from Chrome, with no app store.

1. Open the link above in Chrome.
2. Tap the **⋮** menu.
3. Tap **Add to Home screen** or **Install app**.
4. Confirm. Lucid gets an icon and opens in its own window.
5. Use Lucid once while online. After that, it works offline.

## Install on Windows

1. Open the link above in Edge or Chrome.
2. Click the install icon in the address bar. Or open the browser menu and choose **Install Lucid** / **Install this site as an app**.
3. Confirm. Lucid opens as a desktop app and works offline.

## Offline install file

Do you want the built app as a file? Open [Releases](../../releases) and download **Lucid-Offline-App-v1.0.0.zip**.

- Unzip the folder.
- Serve the folder with any static web server, or put it on a static web host.
- Do not open `index.html` directly from disk. Browsers block service workers and modules on `file://` URLs.

A full guide is in [INSTALL.md](INSTALL.md).

## What it does

- Turns a text prompt into a short animated film with a built-in generative engine.
- Has 8 scene families: cosmos, ocean, peaks, forest, desert, meadow, city, and abstract.
- Has 6 looks: Cinematic, Neon, Anime, Watercolor, Noir, and Retro.
- Supports 16:9, 9:16, and 1:1 frames, 3–12 second films, seeds, and storyboard shots.
- Synthesizes a soundtrack on the device with the Web Audio API.
- Exports a video file with the browser encoder. MP4 is tried first, then WebM.
- Works offline after the first load.

## Limits

- The engine is procedural generative animation. It is **not** a neural video model. It paints stylized landscapes and abstract worlds. It cannot make photo-real footage or arbitrary characters.
- There is no APK or EXE installer. Installation uses the browser PWA flow.
- Export records in real time. The export takes as long as the film. On slow devices, the browser may drop frames.
- Audio must be encoded by the browser. If audio encoding fails, try the export with the soundtrack off or use Edge or Chrome.

## Run from source

You need Node.js 20 or newer.

```bash
npm install
npm run dev       # local dev server
npm run build     # typecheck and build to dist/
npm run preview   # preview the production build
```

On each push to `main`, GitHub Actions builds the app, deploys it to GitHub Pages, and attaches the offline ZIP to the `v1.0.0` release.

## Privacy

Prompts, settings, and films stay in your browser. Settings are saved in `localStorage`. Nothing is sent to a server.

## Tech

- Vite + TypeScript, no runtime dependencies.
- Canvas 2D procedural renderer.
- Web Audio API soundtrack synthesis.
- MediaRecorder + `canvas.captureStream` export.
- Service worker for offline use.

## License

MIT. See [LICENSE](LICENSE).
