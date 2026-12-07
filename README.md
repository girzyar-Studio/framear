# FrameAR

Web AR for printed photos: point a phone's browser at a photo and 3D content or video appears on it — no app install.
Work in progress (Phase 3 of the [roadmap](ROADMAP.md)).

- **Test page (phones):** https://girzyar-studio.github.io/framear/ — published automatically from `main` (GitHub Actions).
- How it is built: [ARCHITECTURE.md](ARCHITECTURE.md) · decisions: [docs/decisions/](docs/decisions/) · tests: [TESTING.md](TESTING.md) · open issues: [KNOWN-ISSUES.md](KNOWN-ISSUES.md)

## Run locally
Node 24, then:
```
corepack pnpm install
corepack pnpm test        # unit tests
corepack pnpm e2e         # browser tests (Chrome)
corepack pnpm bench       # tracking benchmark (Chrome + Python)
corepack pnpm phone       # test page over HTTPS on your Wi-Fi
```

## Licence
Copyright 2026 the FrameAR authors. **All rights reserved** — the code is public to read, not licensed for reuse.
Exception: `packages/tracking-image/vendor/8thwall-engine-0.1.0/` is the 8th Wall engine, MIT licence (see its LICENSE).
