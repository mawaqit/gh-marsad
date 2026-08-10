# Marsad — MAWAQIT engineering observatory

Static dashboard over the GitHub API for the `mawaqit` org: live activity, delivery,
PR ↔ issue traceability, issue triage, people and a period-over-period digest.
Trilingual (English / French / Arabic, RTL) with light and dark themes.

## Layout

    index.html        the whole dashboard (one file)
    support.js        runtime
    github-live.js    GitHub API client
    i18n.js           en / fr / ar dictionary
    icons.js data.js  icons and the demo dataset
    api/gh.js         serverless proxy — holds the token server-side

## Deploy on Vercel

1. Push this folder to `mawaqit/gh-marsad` (see below).
2. On vercel.com → **Add New… → Project** → import the repo.
   Framework preset: **Other**. Build command: none. Output directory: `.`
3. **Settings → Environment Variables** → add `GITHUB_TOKEN`
   (a fine-grained PAT, read-only: *Contents*, *Issues*, *Pull requests*, *Metadata*),
   for Production and Preview.
4. Redeploy. The dashboard detects `/api/gh` and loads live data with no sign-in.

The token is only ever read inside `api/gh.js` on the server. The browser calls
`/api/gh?url=…`, which forwards to `api.github.com` and nothing else.

## Access control

Anyone who can open the URL sees the org's engineering data. Either keep the
project behind **Vercel Authentication** (Settings → Deployment Protection) or
put it behind your own SSO before sharing the link.

## Local run

    npx vercel dev        # with GITHUB_TOKEN in .env.local — proxy works
    npx serve .           # static only — paste a personal token on the sign-in screen

## Push

    cd deploy
    git init -b main
    git add .
    git commit -m "Marsad: MAWAQIT engineering observatory"
    git remote add origin git@github.com:mawaqit/gh-marsad.git
    git push -u origin main
