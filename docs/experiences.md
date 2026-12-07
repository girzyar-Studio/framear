# Making an experience (Phase 4, by hand)

An experience = one printed photo + one video that plays on it. The customer opens a link, taps **Tap to start**, points the phone at the print, and the video plays on the photo with sound.

> **Warning — until private hosting exists (ROADMAP 4.7):** everything in this repository is **public**. Put only your own demo content here, never a customer's photo or video.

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

## 2. Try it on your phone (same Wi-Fi)
`corepack pnpm viewer`, then on the phone open the `https://<PC address>:5173/?e=<name>` link it prints (accept the certificate warning once).

## 3. Publish
Commit and push to `main`. About two minutes later it is live at
`https://girzyar-studio.github.io/framear/v/?e=<name>` — that link (or a QR code of it) goes to the customer.

The demo: https://girzyar-studio.github.io/framear/v/?e=demo (generated photo `apps/viewer/experiences/demo/photo.png`: print it or show it on a screen).
