# Deployment

Bump Royale is a static site: `npm run build` produces `dist/` (≈ 1.6 MB, ≈ 450 KB gzipped; Phaser is a lazy chunk).
No backend, database, API key or secret is needed to play.

## Build locally

```bash
npm ci
npm run build      # tsc -b && vite build → dist/
npm run preview    # http://localhost:4173
```

`dist/` contains `index.html` (with a Content-Security-Policy meta tag), hashed `assets/`, `version.json`,
`sw.js`, `.nojekyll`, `manifest.webmanifest`, icons, `og-image.png`, `_headers` and `_redirects`.
Asset paths are relative (`base: './'`), so the same build works at a domain root or a sub-path
(set `BASE_PATH=/repo-name/` when building for GitHub Pages if you prefer absolute paths).

## Option A — GitHub Pages (live, automatic)

Live URL: **https://a3659718.github.io/Bump-Royale-Game/**

`.github/workflows/deploy.yml` runs after the **CI** workflow succeeds on `main`. It rebuilds, adds `.nojekyll`
and force-pushes `dist/` to the `gh-pages` branch with the built-in `GITHUB_TOKEN` — no secrets needed. GitHub Pages
serves that branch (repo **Settings → Pages → Source: Deploy from a branch → `gh-pages` / root**). A failed CI never
replaces the live site. You can also trigger it by hand: Actions → Deploy → _Run workflow_.

GitHub Pages cannot set custom headers; the CSP still applies through the `<meta>` tag, and the service worker
(`sw.js`, generated at build time with the list of hashed files) handles offline caching and updates.

## Option B — Cloudflare Pages (optional)

One-time setup (needs your Cloudflare account):

1. Cloudflare dashboard → Workers & Pages → Create → Pages → **Direct upload** project named `bump-royale`
   (or connect the GitHub repo with build command `npm run build`, output `dist`).
2. Create an API token with **Cloudflare Pages: Edit** permission.
3. Manual deploy from your machine:
   ```bash
   npx wrangler login
   npx wrangler pages deploy dist --project-name=bump-royale --branch=main
   ```
4. Automated: add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
   The same deploy workflow then also publishes to Cloudflare Pages; without the secrets that step is skipped.

`public/_headers` sets the CSP, `nosniff`, referrer policy, frame options, long-lived immutable caching for hashed
`/assets/*` and `no-cache` for `index.html`/`version.json` (so new versions are picked up immediately).
`public/_redirects` sends unknown paths to `index.html`. HTTPS is automatic. If a deployment fails, Cloudflare keeps
serving the previous successful one.

## Option C — Vercel

```bash
npx vercel          # preview
npx vercel --prod   # production
```

`vercel.json` sets the build command, `dist` output, SPA rewrite and caching/security headers.

## After deploying — smoke check

```bash
curl -s https://<your-domain>/version.json
node scripts/smoke.mjs https://<your-domain>
BASE_URL=https://<your-domain> npx playwright test   # optional; edit playwright.config baseURL / webServer
```

## Current status

Deployed to GitHub Pages (Option A). Cloudflare Pages and Vercel are configured but not set up (they need the
owner's account).
