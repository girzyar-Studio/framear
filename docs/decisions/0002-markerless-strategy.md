# ADR 0002 — Markerless AR (3D on a floor or table, no printed photo)

- **Status:** Accepted — approved by the founder on 2026-12-03
- **Date:** 2026-12-03
- **Evidence:** [phase-0-feasibility.md §4](../research/phase-0-feasibility.md), [8thwall-licence.md](../research/8thwall-licence.md), sources below. Tags: [V] verified from a source, [K] known platform behaviour, [A] assumption.

## Decision

FrameAR does **not** build its own markerless tracking. It uses what each phone already has:

| Phase | Android | iPhone |
|---|---|---|
| Until Phase 6 | Google's `<model-viewer>` web component (Apache-2.0): opens AR in Chrome (WebXR), or Google's Scene Viewer as fallback | Same component: opens **Apple AR Quick Look** (needs a USDZ copy of the model) |
| Phase 6 onward | FrameAR's own WebXR module in Chrome: hit-test + anchors, FrameAR-branded reticle and controls | Unchanged: AR Quick Look |
| Phase 7 | — | Re-check whether a better iPhone option exists; only paid option known today is Variant Launch (App Clip) |

What FrameAR will **not** sell: markerless AR inside the iPhone browser page, identical look on Android and iPhone, or content that stays placed between visits.

## Why

1. **iPhone Safari has no in-page markerless AR.** WebXR `immersive-ar` is not available in iOS Safari [V — majority of 2026 sources; one blog claims otherwise, not confirmed by Apple or WebKit, treated as unreliable]. Apple's route is AR Quick Look, which leaves the web page and opens Apple's viewer [V].
2. **Android Chrome has it built in.** WebXR `immersive-ar` with hit-test and anchors works on ARCore phones [V].
3. **All in-page iPhone alternatives are ruled out or expensive:** the 8th Wall SLAM binary (licence bars competing products, ADR 0001) [V]; AlvaAR (GPLv3, would force FrameAR's SDK open) [V]; custom SLAM (months of research); Variant Launch (paid, App Clip prompt) [V, pricing unverified].
4. **`<model-viewer>` covers both platforms with one component and no tracking code** [K/V], which is the cheapest way to offer markerless 3D early.

## Risks and what we do

1. **Instagram / WhatsApp in-app browsers.** AR Quick Look does not open from iPhone in-app browsers that use WKWebView (Instagram reported to load forever; WebKit says this path is unsupported; feature detection falsely reports support) [V — WebKit bugs and Apple forums, 2022–2024; no newer status found].
   *Mitigation:* detect in-app browsers (already done in `tools/device-probe`) and show an "Open in Safari / Chrome" screen before starting AR. Must be checked on a phone before the pilot (same open item as ADR 0001).
2. **Not tested on our phones.** The planned `<model-viewer>` smoke test (P0-9) was not run — phone testing closed by founder decision on 2026-12-03. First real check happens when markerless is built.
3. **USDZ files needed for iPhone.** Studio must produce a USDZ next to every GLB. `<model-viewer>` can generate one in the browser [A — verify in Phase 5]; otherwise convert at upload.
4. **Different experience on Android and iPhone.** Customers must be told up front that iPhone opens Apple's viewer.
5. **Older or cheap Android phones without ARCore** get no AR [K]. *Mitigation:* fall back to a 3D viewer with a clear message.

## Consequences

- No markerless work before Phase 5/6; Phase 6 builds only the Android WebXR module.
- The renderer must support two drawing loops from the start: FrameAR's own (image tracking) and the browser's WebXR loop (Android markerless) — see feasibility report §5.
- Studio (Phase 10) stores GLB + USDZ per 3D model.

## Sources (checked 2026-12-03)
- WebXR browser support 2026: <https://threejsresources.com/webxr/browsers>, <https://threejsresources.com/blog/webar-explained-browser-ar>; dissenting claim: <https://tobias-weiss.org/content/webxr-ai-2026-platform-state/>
- `<model-viewer>` docs: <https://developers.google.com/ar/develop/webxr/model-viewer>, npm <https://npmjs.com/package/@google/model-viewer>
- Quick Look in in-app browsers: <https://bugs.webkit.org/show_bug.cgi?id=239135>, <https://bugs.webkit.org/show_bug.cgi?id=240117>, <https://developer.apple.com/forums/thread/670043>
