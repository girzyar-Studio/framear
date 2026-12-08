# Phase 4 phone session (step 4.6): one bundled session

Replaces the separate Phase 3 session (`phase3-phone-session.md`, kept for its details). One session per phone: the founder's Android, then one iPhone (a friend, remote). About 15 minutes each. Nothing to install or upload: both pages are already online.

## You need
- **The demo photo, printed** (A4 or A5, matte paper if you can): [apps/viewer/experiences/demo/photo.png](https://github.com/girzyar-Studio/framear/blob/main/apps/viewer/experiences/demo/photo.png). Use the **same file** on the phone for part A (save it to the phone). One print does both parts.
- Good room light, no strong glare on the print (KNOWN-ISSUES K13).
- A screen recording of the whole session helps a lot (Android: quick settings → Screen record; iPhone: Control Centre → Screen Recording, with the mic on for part B).

**Hold the phone close:** the photo should fill about half the screen. From farther away it is not found (KNOWN-ISSUES K16). The whole camera picture is shown now (no zoom), so what you see is what the tracker sees.

## Part A — tracking checks (test page)
Open https://girzyar-studio.github.io/framear/ → **Photo to track** → choose the saved `photo.png` → **Start camera** → allow the camera.
1. **Resting (10 s):** print flat, phone propped so the whole print is in view. Green outline on the print's edges? Steady?
2. **Slow move (10 s):** move slowly around the print. Does the outline **trail behind** the print (K12)?
3. **Sideways (10 s):** turn the phone to landscape. Outline still on the edges (K9)?
4. **Fast, then still:** wave the phone for 2–3 s, then hold it on the print. How long until the outline is back (K11)?
5. **Steep angle:** tilt slowly until the outline is lost. Roughly what angle (K13)?
6. Tap **Download report** and send the file.

## Part B — the video on the photo (customer page)
Open https://girzyar-studio.github.io/framear/v/?e=demo → wait for **Tap to start** → tap → allow the camera → point at the print.
7. Does the video appear **on** the print and stay there while you move slowly?
8. **Sound:** do you hear the test tone? (Phone not on silent; iPhone: side switch off.)
9. Point away from the print, then back. Does the video pause, then continue?
10. Does it stutter or look smooth? Any message on screen? (A screenshot of any message.)
11. Also try opening the link from **WhatsApp** (send it to yourself, tap it). Does the camera start inside WhatsApp, or does the page say to open it in Chrome/Safari?

## Send back, per phone
- Phone model, and Chrome or Safari.
- The report file (step 6) and the screen recording.
- Short answers: outline on the edges (yes / off by … mm) · trailing (no / slightly / clearly) · sideways OK · back after the fast move (… s) · lost at about … degrees · video on the print (yes / off) · sound (yes / no) · pause and continue (yes / no) · smooth (yes / stutters) · WhatsApp (works / says to open in browser / nothing happens).

## Pass (Phase 4 exit, with step 4.7)
Both phones: the video sits on the print, plays with sound after the tap, pauses when the print leaves the view. Results go into `docs/testing/phone-results.md`; K3, K9, K11, K12, K13, K15 get updated.
