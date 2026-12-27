# Install Lucid

Lucid runs on Android, Windows, and in a modern browser. It does not need an account, an API key, or an internet connection after install.

Open the release page: **https://github.com/SRhinzler/lucid-local-video-studio/releases/tag/v1.1.0**

## Android (APK)

1. On your phone, open the release page and download **Lucid-Android-v1.1.0.apk**.
2. Open the file from your Downloads or Files app.
3. Android asks for permission to install apps from this app. Allow it, then tap **Install**.
4. If Play Protect shows a warning, tap **Install anyway**. The APK is signed with a test key, not a store key.
5. Open Lucid from your home screen or app list.

The APK does not ask for the Internet permission. It works fully offline.

When you export a film, Lucid saves it in the **Documents** folder as `lucid-<title>-<seed>.mp4` (or `.webm`). A share sheet opens so you can send it to Gallery, Drive, or another app. The export screen also shows the saved file name.

To update: uninstall the old Lucid first, then install the new APK.

## Windows (EXE)

1. Download **Lucid-Setup-1.1.0-x64.exe** from the release page.
2. Run the file.
3. Windows SmartScreen may say "Windows protected your PC" because the file has no paid code-signature certificate. Click **More info**, then **Run anyway**.
4. Choose the folder and finish the install. Lucid adds a desktop shortcut and a Start menu entry.
5. Open Lucid.

When you export a film, Lucid saves it in your **Downloads** folder as `lucid-<title>-<seed>.mp4` (or `.webm`).

The app needs no network. Everything is inside the installed folder.

## Web app (PWA)

1. Open **https://srhinzler.github.io/lucid-local-video-studio/** in Chrome or Edge.
2. On Android: tap **⋮**, then **Add to Home screen** or **Install app**.
   On Windows: click the install icon in the address bar, or open the menu and choose **Install Lucid**.
3. Confirm. Lucid gets an icon and opens in its own window.
4. Use it once while online. After that, it works offline. The page header shows **Offline ready** when the app is saved.

Exports go to your browser Downloads folder.

## Offline ZIP (self-host)

The release also has **Lucid-Offline-App-1.1.0.zip** with the built web app.

1. Unzip it.
2. Serve the folder with any static web server, or put it on a static web host.
3. Open the address in Chrome or Edge, then install it as above.

Do not open `index.html` directly from disk. Browsers block service workers and modules on `file://` addresses. Use the EXE if you want to run from disk on Windows.

## How to write a prompt

- **Landscape prompt**: `A lighthouse on a stormy sea at dusk, cinematic`
- **Story script**: one line per shot. Add a title and a length when you want exact timing:

```text
He searches the results and discovers he scored just 42%.
4. Facing parents 8 sec He hesitates, hides the marksheet, then gathers courage to show his parents.
5. Disappointment 10 sec His father looks disappointed, hands the marksheet to his mother, and both silently express their disappointment.
Visual style: Photorealistic, cinematic Indian drama, 2014-era surroundings, natural lighting, authentic emotions, subtle background music.
```

Lucid reads the shot lengths (5, 8, and 10 seconds here). It ignores style notes as shots and uses them as look and mood hints. The prompt box accepts up to 4000 characters.

## Export notes

- Export records the film in real time. A 23 second film takes about 23 seconds.
- Keep the app in front while it exports.
- MP4 is tried first. WebM is the fallback.
- On Android, allow the share sheet to finish or close it; the file is already saved in Documents.

## Limits

- Lucid is a procedural generator, not a neural video model. It does not make photo-real video.
- Story characters are illustrations. They act, but they do not speak. The script line shows as a caption.
- The EXE is unsigned. The APK uses a debug key. Both install by sideload only.
