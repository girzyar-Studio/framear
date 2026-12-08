# Real phone clips — benchmark baseline (Phase 2.5, 2026-12-04)

> The clips and target images stay on the founder's PC (`apps/bench/clips/`, never uploaded): they show third-party artwork and people.

## Footage
- Founder's Android, Brave, playground **Record 10 s** button: 4 clips, VP8 WebM, 720x1280, ~60 fps, ~8.5 Mbit/s, 10 s each (`framear-clip-2026-12-04-17-17-50 / 18-27 / 18-46 / 19-05.webm`, kept by the founder; ~43 MB, not in git).
- The "print" was the design shown on the PC monitor (yellow "Summer is Blonde" circle), not paper.
- Target: no original image file was available, so the target was cut from the still clip (frame at 3 s, keystone removed using the white square's top and bottom edges): `apps/bench/clips/targets/target-2026-12-04.png`. Re-import: `corepack pnpm bench:import CLIP.webm apps/bench/clips/targets/target-2026-12-04.png --name android_still` (likewise `android_slow`, `android_fast`, `android_covered`).
- Bench input: 30 fps, 360x640 (long side 640, as on phones in Phase 0), run as an emulated portrait Android phone.

## Results (engine input pixels; baseline: `docs/testing/bench-baseline-real.json`)

| clip | engine | tracked | losses | first found | shake px | biggest jump px |
|---|---|---|---|---|---|---|
| still (phone resting) | 8thwall | 98 % | 1 | 100 ms | **0.48** | 4 |
| | mindar-default | 98 % | 0 | 167 ms | 3.02 | 17 |
| slow | 8thwall | 76 % | 10 | 100 ms | 7.3 | 44 |
| | mindar-default | 71 % | 6 | 200 ms | 82.3 | **3627** (20 jumps > 40 px) |
| fast | 8thwall | 10 % | 3 | 100 ms | 4.9 | 30 |
| | mindar-default | 12 % | 1 | 167 ms | 7.0 | 28 |
| partly covered by hand | 8thwall | 91 % | 3 | 100 ms | 6.5 | 271 |
| | mindar-default | 82 % | 2 | 167 ms | 7.3 | 51 |

## What it shows
1. **Phone resting: 8th Wall is ~6x steadier than MindAR** (0.48 vs 3.0 px) — same direction as Phase 0.
2. **MindAR jumps to wrong positions while moving** (slow clip: 20 jumps over 40 px, one of 3,600 px). 8th Wall's largest was 44 px. This is the "unstable" behaviour FrameAR must avoid.
3. **8th Wall's 3-frame dropout right after first detection is confirmed on real footage** (frames 6–8 in all 4 clips, as in Phase 0). Visible to users as a brief flicker at the start. Phase 3 item.
4. **Fast movement: both engines lose the target after ~1.5 s and never find it again** in the remaining 8.5 s; many of those frames are heavily blurred. Recovery after fast motion is the weakest point of both.
5. Moving-clip shake includes real hand motion the 7-frame average does not remove; compare engines and runs, not absolute values.

## Limits
- One phone, one session, a monitor instead of paper (no paper texture, but screen glare and pixel pattern).
- The target was taken from the same footage, which may flatter both engines slightly versus a clean original file.
- "tracked" counts all frames, including any where the design was out of view (not measured).
- Desktop ms/frame; phone speed not measured here.

---

# Second set — 2026-12-07 (founder's Android, Record button)

- 3 clips, VP8 720x1280, 10 s each (`framear-clip-2026-12-07-13-48-17 / -29 / -42.webm`, kept by the founder): a round illustration shown on a laptop screen. Bench names `dec7_handheld`, `dec7_moving`, `dec7_angled`; scored with the Phase 3 `ImageTracker` (start-flicker bridge on).
- Target: no image file was sent; cut from the handheld clip (sharpest near-frontal frame; the circle's outline fitted and made round, then the largest 3:4 area inside it, 375x500): `apps/bench/clips/targets/target-2026-12-07.png`. Re-import: `corepack pnpm bench:import CLIP.webm apps/bench/clips/targets/target-2026-12-07.png --name dec7_handheld` (etc.).

| clip | engine | tracked | losses | shake px | jumps > 40 px |
|---|---|---|---|---|---|
| handheld, facing the screen | 8thwall | 76 % | 4 | **2.4** | 0 |
| | mindar-default | 78 % | 2 | 17.2 | 4 (max 691) |
| moving | 8thwall | 47 % | 16 | 5.8 | 0 |
| | mindar-default | 46 % | 8 | 18.3 | 7 |
| steep angle + glare | 8thwall | **13 %** (first 1.3 s only) | 1 | 7.0 | 0 |
| | mindar-default | **51 %** (found again at 6 s) | 2 | 13.2 | 6 (max 119) |

What it shows: 8th Wall again never jumps to wrong positions and is far steadier; **but it does not find the picture again at steep angles with glare, where MindAR does** (KNOWN-ISSUES K13). Both lose the picture for ~2 s in the handheld clip (frames ~197–251). Limits as above: one phone, a screen not paper, target cut from the footage.


---

# Third set — 2026-12-08 (founder's Android, test page on GitHub Pages, Track mode)

- 1 clip from **Record 10 s**, sent through WhatsApp (re-encoded to 478x850 MP4), plus 2 screenshots. A small portrait print (third-party artwork, kept local) on a wall, phone hand-held about 1 m away: the picture fills only ~30 % of the frame width (earlier clips: ~50 %).
- On the phone (screenshots): engine 22.6–28.0 ms/frame, camera 45–52 fps, every-2nd-frame mode on, found 80 %. One screenshot shows the outline **far too big and tilted** next to the print; the other shows the print clearly with **no outline**.
- The picture file chosen on the phone was not sent. Stand-in target cut from the clip (frame at 4.2 s, print straightened, 450x810): bench name `dec8_wall_proxy`.

| clip | engine | tracked | losses | first found | shake px | outline vs true print (when tracked) |
|---|---|---|---|---|---|---|
| wall, ~1 m | 8thwall | 65 % | 3 | 2.4 s | 1.11 | median 1.3 px, worst 10 % > 2.7 px, **no wrong positions** (> 20 px: 0 of 152) |

What it shows (stand-in target): the tracker puts the outline in the right place but finds the small print late, loses it 3 times, and shakes ~4× more than on the closer clips.

**With the real picture file** (sent afterwards, 900x1600; bench `dec8_wall`): **found 0 %** — the print at 1/3 of the frame width is too small for its fine detail to match the sharp original (the stand-in, cut from the blurry footage, matched only because it is equally blurry). The earlier guess "wrong file" was wrong: the file matches the print.
**Simulated "closer"** (`dec8_wall_closer`: the clip cropped around the print so it fills ~2/3 of the width, scaled back up): 8thwall **82 %, found in 0.1 s**, 4 losses, shake 2.6 px, outline median 3.9 px from the print (4 of 89 checked frames > 20 px); mindar-default 66 %, found after 1.5 s, shake 4.2 px.

Conclusion: distance (print size in the frame) is the cause (KNOWN-ISSUES K16). The far-too-big outline on the phone was a wrong match on the too-small print. Also, the page cropped the camera picture to fill the tall screen, so the print looked ~1.3× bigger on screen than in the frame the tracker got: fixed 2026-12-08 (whole picture shown) and the on-screen text now asks for the photo to fill about half the screen.

---

# Fourth set — 2026-12-08 evening (founder's Android, after the no-zoom fix, held close)

- Test page on GitHub Pages (whole camera picture shown), same print and the real picture file (900x1600). Two **Record 10 s** clips, VP8 720x1280: held still (`dec8b_still`) and moving around (`dec8b_moving`); the print fills ~98 % of the frame width (closer than needed: its edges are often cut). Plus the page's report (21.8 s of camera).
- **Phone report:** 444 frames processed, **432 found (97 %)** (first session today: 80 %, with wrong outlines). Engine 32 ms/frame median (90 % below 44 ms), picture copy 4.4 ms; camera 720x1280 at 60 fps nominal, exposure 30 ms, ISO 250; every-2nd-frame mode on → about 20 tracking updates a second.

| clip | engine | tracked | losses | first found | shake px |
|---|---|---|---|---|---|
| held still | 8thwall | **99 %** | 0 | 0.13 s | 0.96 |
| | mindar-default | 96 % | 0 | 0.37 s | 2.81 |
| moving | 8thwall | 67 % | 6 | 0.1 s | 6.0 |
| | mindar-default | 19 % | 3 | 3.4 s | 5.8 |

Losses while moving follow **motion blur**: 8thwall found the print in 87 % of the sharpest quarter of frames, 77 % of the middle half, **24 % of the blurriest quarter** (sharpness = variance of the Laplacian). Held still: 97–100 % at every blur level. The 30 ms exposure (indoor light) smears any movement.

What it shows: holding the print close fixes finding it (K16). What remains is blur when moving in indoor light, a camera limit (K11). Ideas, not tried: brighter light; asking the camera for a shorter exposure (Chrome on Android offers manual exposure for some cameras), at the cost of a darker, noisier picture.
