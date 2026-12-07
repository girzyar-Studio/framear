# Phase 3 phone session (step 3.6)

One session per phone: the founder's Android, and one iPhone (friend). About 10 minutes each.

## Before
- **Hosted copy of the playground** (works for both phones, no Wi-Fi setup): `corepack pnpm build`, then upload the folder `apps/playground/dist` to a static HTTPS host (Netlify drag-and-drop, as in Phase 0). It holds the page, the engine files (~5 MB) and the MIT notice.
- The **original image file** that was printed (on each phone), and the **print** itself (paper; a photo shown on a monitor also works, as in Phase 2).

## On each phone
1. Open the link. Tap **Photo to track** and choose the image file. Tap **Start camera**, allow the camera.
2. **Resting (10 s):** lay the print flat, prop the phone so the whole print is in view. Look: does the green outline sit on the print's edges? Is it steady?
3. **Slow move (10 s):** move slowly around the print. Look: does the outline and cube **trail behind** the print while moving (KNOWN-ISSUES K12)?
4. **Sideways (10 s):** turn the phone to landscape and keep pointing at the print. Look: outline still on the edges (K9)?
5. **Fast, then still:** wave the phone quickly for 2–3 s, then hold it still on the print. Look: how long until the outline comes back (K11)?
6. Tap **Download report** and send the file. A screen recording of steps 2–5 helps a lot.

The line above the buttons shows `engine … ms/frame · picture copy … ms · camera … fps · every frame / every 2nd frame · found … %`.

Since 2026-12-07 the camera picture is shown one frame late on purpose, so the outline no longer trails it (K12). Re-check step 3 with the new upload.

## Questions to answer per phone
- Outline on the print's edges? (yes / off by about … mm)
- Trailing while moving? (no / slightly / clearly)
- Sideways OK? (yes / no)
- Back after the fast move within ~1 s? (yes / … s / no)
- Engine ms/frame and fps from the line (also in the report).

## Pass (Phase 3 exit)
Both phones: tracks the print, outline on its edges, engine keeps up with the camera (or every-second-frame mode on and still smooth). Results go into `docs/testing/` and the open issues K3, K9, K11, K12 get updated.
