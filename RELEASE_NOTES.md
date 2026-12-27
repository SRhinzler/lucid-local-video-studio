Lucid v1.1.0 — script mode, story scenes, and real installers.

## Downloads
- **Lucid-Setup-1.1.0-x64.exe** — Windows 10/11 installer (x64).
- **Lucid-Android-v1.1.0.apk** — Android 8.0+ APK.
- **Lucid-Offline-App-1.1.0.zip** — built web app for self-hosting.

## What is new
- **Prompt box accepts full scripts.** The limit is now 4000 characters (was 240).
- **Script mode.** Write shots with lengths, for example `4. Facing parents 8 sec ...`. Lucid uses each written length and shows the shot times on the timeline and storyboard.
- **Illustrated story shots.** Built-in drawings of family and school scenes: people, expressions, a marksheet with the score, a result board, a 2014-era home or school, camera motion, and captions.
- **Actions follow the words.** Search/discover, hesitate/hide/show, and disappointed/hand over/silence each have their own motion.
- **Windows desktop app** (Electron) and **Android app** (Capacitor). Both load the built app from the package and need no network.
- **Android saves exports to Documents** and opens the share sheet.

## Try it
Use the **Marksheet story** idea button, or paste this:

```text
He searches the results and discovers he scored just 42%.
4. Facing parents 8 sec He hesitates, hides the marksheet, then gathers courage to show his parents.
5. Disappointment 10 sec His father looks disappointed, hands the marksheet to his mother, and both silently express their disappointment.
Visual style: Photorealistic, cinematic Indian drama, 2014-era surroundings, natural lighting, authentic emotions, subtle background music.
The boy will wear ordinary everyday clothing. No religious stereotypes or exaggerated characterisation.
use a serious, emotionally grounded storytelling approach rather than melodrama.
```

## Limits
- Lucid is a procedural generator, not a neural video model. People are stylised 2D drawings, not photo-real footage. They do not speak; captions show each script line.
- Export records in real time.
- The EXE is not code-signed. The APK uses the Android debug key. Uninstall an older Lucid before installing a newer APK.

## Checks done
- Web app built and typechecked. Prompt, script parsing, shot lengths (5/8/10 s), timeline, storyboard, and rendered frames were checked in Chromium.
- A 13 second portrait test film exported as H.264 + Opus MP4 with sound and the new story frames.
- Installer files are built by GitHub Actions on each push.
