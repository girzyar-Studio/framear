# 8th Wall engine 0.1.0 — FrameAR's pinned copy (ADR 0001)

Only the two files image tracking needs, copied unchanged from the npm package `@8thwall/engine@0.1.0`
(MIT, see LICENSE; Copyright 2026 Niantic Spatial, Inc.). Face tracking, segmentation models and the
proprietary SLAM binary are **not** included and must never be added (ADR 0001).

| File | sha256 |
|---|---|
| xr.js | e8f40d323966862ede42e090d7e271d8d466311845f802cac1f57ffed2643c4e |
| xr-tracking.js | 50d41426e7afecc25a19a1df1538369f62c27d3cdc6b189bfc497c77b70af2a7 |
| LICENSE | 0a320756838ccfc28f5652e81e9d20dec1a23428c1841d9d378af5f44c7b5cde |

Source tarball: `https://registry.npmjs.org/@8thwall/engine/-/engine-0.1.0.tgz`,
integrity `sha512-Ww+evUePP6PlrPx37fVilcRc0rt9vyAHcuh5rTZemLGdRmVWH2HrZOY6EaF9swvbE5JYouy3u9VIsHicA8uwWQ==`
(copied 2026-12-05). Check: `sha256sum xr.js xr-tracking.js LICENSE`.

Loading: `xr.js` is a classic script; `xr-tracking.js` is an ES module loaded with
`XR8.loadChunk({ name: 'slam', url })` (the name is the engine's; this build holds image targets only).
