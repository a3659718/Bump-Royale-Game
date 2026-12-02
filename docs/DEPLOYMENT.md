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
`manifest.webmanifest`, icons, `og-image.png`, `_headers` and `_redirects`.
Asset paths are relative (`base: './'`), so the same build works at a domain root or a sub-path
(set `BASE_PATH=/repo-name/` when building for GitHub Pages if you prefer absolute paths).

## Option A — Cloudflare Pages (primary)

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
   `.github/workflows/deploy.yml` deploys `dist/` after the CI workflow passes on `main`.

`public/_headers` sets the CSP, `nosniff`, referrer policy, frame options, long-lived immutable caching for hashed
`/assets/*` and `no-cache` for `index.html`/`version.json` (so new versions are picked up immediately).
`public/_redirects` sends unknown paths to `index.html`. HTTPS is automatic. If a deployment fails, Cloudflare keeps
serving the previous successful one.

## Option B — Vercel

```bash
npx vercel          # preview
npx vercel --prod   # production
```

`vercel.json` sets the build command, `dist` output, SPA rewrite and caching/security headers.

## Option C — GitHub Pages

Build with `npm run build` and publish `dist/` (e.g. with `actions/upload-pages-artifact` + `actions/deploy-pages`).
GitHub Pages cannot set custom headers; the CSP still applies through the meta tag.

## After deploying — smoke check

```bash
curl -s https://<your-domain>/version.json
node scripts/smoke.mjs https://<your-domain>
BASE_URL=https://<your-domain> npx playwright test   # optional; edit playwright.config baseURL / webServer
```

## Current status

Not deployed: the development environment had no GitHub, Cloudflare or Vercel credentials. All configuration is in
place; one of the options above needs the owner's login or API token (step 2–4 of option A is the minimum).
