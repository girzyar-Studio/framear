# Making an experience (Phase 4, by hand)

An experience = one printed photo + one video that plays on it. The customer opens a link, taps **Tap to start**, points the phone at the print, and the video plays on the photo with sound.

> **Warning:** everything in this repository is **public**. Put only your own demo content here, never a customer's photo or video. Customer experiences go to the customer store (section 4) once it is set up (ROADMAP 4.7).

## 1. Files
In `apps/viewer/experiences/<name>/` (`<name>`: letters, digits, `-`, `_`):

| File | What |
|---|---|
| `photo.jpg` (or `.png`) | The **same image file that is printed**. Detailed photos work; plain or low-detail ones are not found (KNOWN-ISSUES). Portrait, landscape or square are all fine. |
| `video.mp4` | H.264 video + AAC sound (plays on every phone). Keep it short and small: ≤ 1080 px, ≤ 30 s, ≤ 20 MB. |
| `experience.json` | See below. |

```json
{
  "title": "Happy birthday, Anu",
  "photo": "photo.jpg",
  "video": "video.mp4",
  "fit": "fill",
  "loop": true
}
```
- `fit`: `fill` covers the whole photo (the video is cropped if its shape differs); `fit` shows the whole video inside the photo.
- `loop`: play again from the start when it ends.

Convert any video (phone recording, `.mov`, …) with ffmpeg:
```
ffmpeg -i input.mov -vf "scale='min(1080,iw)':-2" -c:v libx264 -crf 23 -c:a aac -b:a 128k -movflags +faststart video.mp4
```

### A 3D model instead of (or together with) the video
Put a `.glb` file in the folder and name it in `experience.json`:
```json
{
  "title": "Happy birthday, Anu",
  "photo": "photo.jpg",
  "model": "model.glb",
  "place": "table",
  "size": 0.8
}
```
- `place`: `table` (photo lies flat, the model stands up out of it; the usual choice) or `wall` (photo hangs, the model faces the viewer).
- `size`: how much of the photo the model may use, 0.8 if left out. The model's own units do not matter.
- `animation`: name of the animation to play; left out, the file's first one plays. It runs while the photo is in view.
- With `video` as well, the video plays on the photo and the model stands on it.

Limits for a model (Google's own for phone AR, [Scene Viewer](https://developers.google.com/ar/develop/scene-viewer), checked 2026-12-13): at most **10 MB**, 100,000 triangles (30,000–50,000 is ideal), textures up to 2048 px. Keep it to **5 MB or less**: agreed limit, so that the page is ready to start within 5 seconds on 4G.

Make the file smaller with the free tool gltf-transform (the demo cake: 340 KB → 58 KB), and look at the result before sending it out:
```powershell
npx @gltf-transform/cli@4.5.0 optimize model-original.glb model.glb --compress meshopt --texture-compress webp --texture-size 2048
```
The page reads plain and Meshopt-compressed files, not Draco or KTX2.

Only use models you made or whose licence allows commercial use. Demo: https://girzyar-studio.github.io/framear/v/?e=demo-3d (our own cake, made by `apps/viewer/make-demo-model.mjs`; same photo as the video demo).

### A 3D model in the room, without a photo (Android only for now)
```json
{
  "title": "A cake for Anu",
  "mode": "floor",
  "model": "model.glb",
  "height": 0.25
}
```
- No `photo`. The customer taps **Tap to start**, points the phone at the floor or a table, and taps where the model should stand; tapping again moves it. Back button: leave AR.
- `height`: how tall the model stands, in metres. Left out, the model's own size is used (GLB files are in metres).
- Works in Chrome-based browsers on Android phones that support Google's AR (most newer phones). iPhones and other phones get a clear message instead (iPhone: Phase 7).

Demo: https://girzyar-studio.github.io/framear/v/?e=demo-floor

## 2. Try it on your phone (same Wi-Fi)
`corepack pnpm viewer`, then on the phone open the `https://<PC address>:5173/?e=<name>` link it prints (accept the certificate warning once).

## 3. Publish
Commit and push to `main`. About two minutes later it is live at
`https://girzyar-studio.github.io/framear/v/?e=<name>` — that link (or a QR code of it) goes to the customer.

The demo: https://girzyar-studio.github.io/framear/v/?e=demo (generated photo `apps/viewer/experiences/demo/photo.png`: print it or show it on a screen).

## 4. Customer experiences (once [hosting-setup.md](hosting-setup.md) is done)
Same three files, but **not** in this repository:
1. Pick a random folder name, e.g. `k7q2m9x4p1z8` (12+ letters and digits; never the customer's name).
2. In the Cloudflare dashboard: R2 → `framear-media` → upload the folder with `photo.jpg`, `video.mp4`, `experience.json`.
3. The customer's link: `https://ar.<domain>/?e=k7q2m9x4p1z8`.

The page finds built-in demos first, then looks in the store (`VITE_CONTENT_URL`, set where the customer page is built).
