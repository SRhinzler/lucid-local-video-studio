# Lucid — Local video studio

Lucid turns a prompt or a short script into a short animated film. It runs fully on your device. There is no cloud model, no API key, and no upload.

**Open the web app: [srhinzler.github.io/lucid-local-video-studio](https://srhinzler.github.io/lucid-local-video-studio/)**

![Lucid — Local video studio](docs/screenshot.jpg)

## Install

Open [Releases](../../releases/tag/v1.1.0) and pick a file:

| Platform | File | Notes |
| --- | --- | --- |
| Windows 10/11 (x64) | `Lucid-Setup-1.1.0-x64.exe` | Installer. Run it and follow the steps. |
| Android 8.0 or newer | `Lucid-Android-v1.1.0.apk` | Open the file on your phone and allow install from this source. |
| Any browser | `Lucid-Offline-App-1.1.0.zip` | Static files for self-hosting. |

You can also install Lucid as a Progressive Web App from Chrome or Edge on the link above. A full guide is in [INSTALL.md](INSTALL.md).

## What it does

- **Prompt mode**: a sentence becomes a short animated film. The engine reads places, time of day, weather, and mood.
- **Script mode**: write shots with lengths, characters, and actions. Lucid keeps each shot length and draws an illustrated scene for each line.
- 8 landscape scene families: cosmos, ocean, peaks, forest, desert, meadow, city, and abstract.
- Illustrated story shots for family and school scripts. It draws people, a marksheet with a score, a result board, an Indian home or school, and captions with the shot length.
- 6 looks: Cinematic, Neon, Anime, Watercolor, Noir, and Retro.
- 16:9, 9:16, and 1:1 frames. Simple prompts use a 3–12 second length. Scripts use the lengths written in the script.
- A soundtrack made on the device with the Web Audio API.
- A storyboard with the real shot times and lines.
- Video export with the built-in encoder. MP4 is tried first, then WebM.
- Works offline after install.

### Script example

```text
He searches the results and discovers he scored just 42%.
4. Facing parents 8 sec He hesitates, hides the marksheet, then gathers courage to show his parents.
5. Disappointment 10 sec His father looks disappointed, hands the marksheet to his mother, and both silently express their disappointment.
Visual style: Photorealistic, cinematic Indian drama, 2014-era surroundings, natural lighting, authentic emotions, subtle background music.
```

Paste this into the prompt box and press **Generate video**. Lucid makes three shots of 5, 8, and 10 seconds. Shot 2 shows the boy hiding the marksheet and then holding it out. Shot 3 shows the father holding the marksheet, passing it to the mother, and both going silent. The **Marksheet story** button loads this example.

## Limits

- The engine is a built-in procedural generator. It is **not** a neural video model. It does not make photo-real footage.
- Story people are stylised 2D drawings. They show actions, expressions, props, and timing, but they are not actors and do not speak. Captions show the script line.
- Export records in real time. A 23 second film takes about 23 seconds to export.
- The APK is signed with the Android debug key so it installs without an app store. If you install a new version later, uninstall the old one first.
- The EXE is not code-signed. Windows SmartScreen may show a warning. Choose **More info → Run anyway**.
- Audio must be encoded by the device. If audio encoding fails, export with the soundtrack off.

## Run from source

You need Node.js 20 or newer.

```bash
npm install
npm run dev          # local dev server
npm run build        # typecheck and build to dist/
npm run preview      # preview the production build
npm run dist:win     # build the Windows installer to release/
npm run dist:apk     # build the Android APK (needs JDK 21 and the Android SDK)
```

On each push to `main`, GitHub Actions builds the app, deploys it to GitHub Pages, and attaches the offline ZIP, the Windows installer, and the Android APK to the `v1.1.0` release.

## Privacy

Prompts, settings, and films stay on your device. Settings are saved in `localStorage`. Nothing is sent to a server. The APK does not ask for the Internet permission.

## Tech

- Vite + TypeScript. Runtime packages: Capacitor core, Filesystem, and Share (for the Android app).
- Canvas 2D renderer.
- Web Audio API soundtrack.
- MediaRecorder + `canvas.captureStream` export.
- Electron shell for Windows. Capacitor shell for Android.
- Service worker for offline use in the browser and PWA.

## License

MIT. See [LICENSE](LICENSE).
