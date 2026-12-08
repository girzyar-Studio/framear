# Setting up customer hosting (ROADMAP 4.7) — click by click

> **Later (founder, 2026-12-08):** testing continues on GitHub Pages first; this setup is done before the first paying customer. Until then only your own test photos and videos, never a customer's (GitHub Pages is public).

Decision: [ADR 0004, amendment 2026-12-08](decisions/0004-hosting.md). Result: customer page at `https://ar.<domain>/`, customer photos and videos at `https://media.<domain>/`. Cost: the domain (~$10–15 a year); everything else on free plans.

**You** do the steps marked 👤 (sign-ups, payments, authorisations). Below, `<domain>` means the domain you buy, e.g. `framear.in`. Cloudflare's screens change now and then; if a button has another name, look for the nearest match or send a screenshot.

## 1. 👤 Cloudflare account (5 min)
1. Go to https://dash.cloudflare.com/sign-up and sign up with the **FrameAR email** (not the work email). Verify the email.
2. Turn on two-factor login: profile icon → **My Profile** → **Authentication**.

## 2. 👤 The domain (10 min)
Choose a short name you will keep for years, because printed QR codes point to it.
- **Easiest:** buy it inside Cloudflare: **Domain Registration** → **Register Domains** → search. Cloudflare charges the registry price with no markup. If your ending (e.g. `.in`) is not offered there, buy it anywhere else (e.g. GoDaddy, Namecheap). Then in Cloudflare choose **Add a domain**, pick the **Free** plan, and at the seller's site replace the two "nameservers" with the two Cloudflare shows you. It can take up to a day to switch over.
- Done when the domain shows **Active** in Cloudflare.

## 3. 👤 Storage for photos and videos (R2) (10 min)
1. Left menu **R2 Object Storage** → turn it on. It may ask for a payment card even though use stays inside the free allowance (10 GB). Tell me if it does.
2. **Create bucket** → name `framear-media` → location **Automatic** → storage class **Standard** → Create.
3. In the bucket: **Settings** → **Custom Domains** → **Add** → `media.<domain>` → Continue → **Connect Domain**. Wait until it shows **Active**.
   Leave **Public Development URL (r2.dev)** turned **off**.
4. Still in **Settings** → **CORS Policy** → **Add CORS policy** → **JSON** tab, paste this (with your domain), then Save:
   ```json
   [{ "AllowedOrigins": ["https://ar.<domain>"], "AllowedMethods": ["GET", "HEAD"] }]
   ```
   The customer page needs this rule to draw the video.

## 4. 👤 The customer page (Cloudflare Pages, connected to GitHub) (10 min)
1. Left menu **Workers & Pages** → **Create application** → the **Pages** tab ("Continue to Pages") → **Import an existing Git repository** → **GitHub**.
2. GitHub asks to install the Cloudflare app: sign in as **girzyar-Studio**, choose **Only select repositories** → `framear` → Install.
3. Back in Cloudflare: pick `girzyar-Studio/framear` → **Begin setup**, then fill in:
   | Field | Value |
   |---|---|
   | Project name | `framear-ar` |
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `pnpm install --frozen-lockfile && pnpm build:customer` |
   | Build output directory | `apps/viewer/dist` |
   | Environment variables | `SKIP_DEPENDENCY_INSTALL` = `1` · `PNPM_VERSION` = `12.26.0` · `VITE_CONTENT_URL` = `https://media.<domain>/` |
4. **Save and Deploy**. The first build takes a few minutes. If it fails, send me the build log (copy the text).
5. When it is green: project → **Custom domains** → **Set up a custom domain** → `ar.<domain>` → Continue → confirm the DNS record (Cloudflare adds it; do not add it yourself first).
6. Check: `https://ar.<domain>/?e=demo` shows the demo.

From now on every push to `main` updates both pages: the test page (GitHub Pages) and the customer page (Cloudflare).

## 5. First check with a real store folder
1. Make a random folder name in PowerShell:
   ```powershell
   -join ((48..57) + (97..122) | Get-Random -Count 12 | ForEach-Object { [char]$_ })
   ```
2. In R2 → `framear-media` → **Upload** → create a folder with that name and upload the three demo files from `apps/viewer/experiences/demo/` (`photo.png`, `video.mp4`, `experience.json`).
3. Open `https://ar.<domain>/?e=<folder name>`: it should look the same as the demo. Tell me the domain and I will also check it from the PC.

After that, customer experiences follow [experiences.md](experiences.md) section 4. Nothing of a customer's goes into the GitHub repository.
