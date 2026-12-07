# ADR 0004 — Hosting (free-first)

- **Status:** Accepted — approved by the founder on 2026-12-03
- **Date:** 2026-12-03 (revised the same day: founder asked for a free setup)
- **Evidence:** sources below (checked 2026-12-03), [phase-0-feasibility.md §7–8](../research/phase-0-feasibility.md). Tags: [V] verified from a source, [K] known, [A] assumption.

## Decision

**Target cost: $0 per month until Phase 10, plus one domain name (~$10–15 a year).**

| What | Where | Plan |
|---|---|---|
| Customer media: photos, videos, 3D models, target files | **Cloudflare R2** (storage) | Free |
| Published experience pages, FrameAR engine files, simple marketing site | **Cloudflare** web hosting (Workers / Pages static files), same account | Free |
| Web address for experiences and QR codes | **A domain FrameAR owns** (e.g. `framear.in` — name to be chosen), connected to Cloudflare | ~$10–15/year [A] — the only paid item |
| Payments during the pilot | Razorpay Payment Links | No monthly fee, fee per sale |
| Accounts + database | **None until Phase 10.** Each experience is just files: photo, video, target file and a small settings file (JSON). The founder creates them by hand during the pilot (the "cheapest viable path" in the Phase 0 plan). | — |
| Studio website, accounts, database (Phase 10+) | Decided then — see "When free stops" | — |
| Phase 0 test site | Netlify (as now); not used for the product | Free |

## Why

1. **Video is FrameAR's heaviest cost, and R2 charges nothing for downloads.** Egress is free [V]; 10 GB storage free (≈ 300 experiences of ~30 MB [A]), then $0.015 per GB-month [V]; 10 million read operations a month free [V] (≈ 200,000–500,000 video views [A]).
2. **Static web files are free and unlimited** on Cloudflare's free plan [V]; no server code is needed while experiences are plain files.
3. **No database means nothing to pause, back up or pay for.** Supabase's free plan pauses after about a week without use [V] — avoided entirely until there is self-serve Studio.
4. **The domain is the one cost worth paying.** Printed QR codes must work for years. Cloudflare may rename free `*.pages.dev` / `*.workers.dev` addresses (with notice) [V]; that would break every printed QR code. A domain FrameAR owns never changes, and it can be moved to another host later without reprinting anything.
5. **Why not Netlify for the product:** its free plan gives 300 credits a month; a production deploy costs 15, each GB of traffic 20 [V] — about 20 deploys or 15 GB a month. Video would use that up.
6. **Why not Vercel:** its free (Hobby) tier is for non-commercial use [K, confirmed by a 2026 third-party comparison].

## Risks and what we do

1. **Video on Cloudflare's free plan.** The terms say video and large files must be served through Cloudflare's paid services — they name the Developer Platform, which includes R2 — and that free-plan sites serving video "without" them may be limited, with notice [V]. R2 *is* that route, so this setup is probably fine, but the terms are not explicit for R2 on a free account. *Fallback:* Workers Paid plan (~$5/month [A, third-party price]) if Cloudflare asks or limits us. Files are not lost either way.
2. **Cloudflare may ask for a payment card to switch on R2,** even within the free allowance [A — check when signing up]. Usage stays $0 while under the free limits.
3. **Free limits to watch:** 10 GB storage; 10 million reads a month. Crossing them costs cents, not a plan fee. Keep videos small: 720p H.264 with a size limit (Phase 4).
4. **Customer privacy.** Photos and videos are personal. *Rule:* storage private by default; unpublished files only through short-lived signed links; only published experience files get public links. India's DPDP Act review is a Phase 12 task [A].
5. **Prices and terms change.** Re-check before signing up.

## When free stops (Phase 10, self-serve Studio)

When customers sign up and store their own data, FrameAR needs logins, a database and backups. Supabase's free plan pauses after a week and has no automatic backups [V] — not acceptable for paying customers' data. Decide then, with real revenue numbers, between:
- Supabase Pro, $25/month [V] (Mumbai region [A]), or
- a free alternative (e.g. Cloudflare's own database plus a separate login service) [A — to be researched in Phase 10].

The Studio framework and its host are also decided in Phase 9–10: Cloudflare now recommends a new adapter ("vinext") over OpenNext for new Next.js apps [V], so the best Next.js-on-Cloudflare path may change before then.

## Consequences

- Phase 4 needs: a Cloudflare account and a domain name (founder creates both, in the founder's name).
- No database work before Phase 10. Experiences are described by a JSON file that the SDK reads (matches ADR 0003 rule 2).
- Video upload rules (720p H.264, size limit) are set in Phase 4.

## Sources (checked 2026-12-03)
- R2 pricing: <https://developers.cloudflare.com/r2/pricing/>, <https://r2-calculator.cloudflare.com/>
- Workers / Pages limits: <https://developers.cloudflare.com/workers/platform/pricing/>, <https://developers.cloudflare.com/pages/functions/pricing/>
- Cloudflare terms (video, subdomain renaming): <https://www.cloudflare.com/service-specific-terms-application-services/>, <https://www.cloudflare.com/service-specific-terms-developer-platform/>
- Next.js on Cloudflare: <https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/>
- Supabase: <https://supabase.com/pricing>, <https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/>
- Netlify credits: <https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/>
- Vercel Hobby non-commercial (third party): <https://dev.to/devtoolpicks/best-netlify-alternatives-for-indie-hackers-in-2026-ceo>

## Amendment — 2026-12-07 (founder decision)
- Code moves to a **public GitHub repository**; the test page is published by **GitHub Pages** on every push to `main` (`.github/workflows/pages.yml`: type check, unit tests, build, publish). Free; replaces manual Netlify uploads for test pages.
- Chosen over a private repository + Cloudflare Pages: free GitHub Pages needs a public repository. Consequence accepted: code and docs are readable by anyone (not licensed for reuse; README). Clips and target images with third-party artwork or people stay local and are never uploaded.
- Customer experiences (Phase 4+) still follow this ADR (Cloudflare R2 + own domain) unless decided otherwise.

