# Marsad

**Engineering observatory for the `mawaqit` GitHub organization.**
Static dashboard, live GitHub data, trilingual (EN / FR / AR).

![status](https://img.shields.io/badge/deploy-vercel-black) ![license](https://img.shields.io/badge/data-read--only-blue)

## Features

**Live activity** — who is working on what right now, per person: open PRs, assigned issues, latest commits and reviews. Windows from 1h to 14d.

**Overview** — merged PRs, closed issues, median cycle time, unlinked PRs, each with sparkline and period-over-period delta. Daily PR/issue chart with drill-down. Per-repository table.

**Delivery** — releases and the PRs inside them, resolved by commit range. Merged-but-unreleased queue, untraceable merges, in-flight PRs with review state, issue table with delivery status.

**Traceability** — PR ↔ issue linkage by `Closes #n`, body mention or branch name. Unlinked share over time, worst offenders by author, full unlinked list.

**People** — contribution and review load per member across three metric sets (delivery, review, balance). Per-member profile: working hours, weekday pattern, contribution mix, repo split, night/weekend signals.

**Issue triage** — stale and likely-closable issues, idle-duration histogram, open issues by label, every row deep-linked to a scoped GitHub search.

**Digest** — one-sentence verdict plus scorecard, merge-volume chart, top contributors and risks, all compared against the preceding period of equal length.

**Also** — multi-repository filter with saved views, 7d/30d/90d/custom ranges that widen the fetch automatically, light and dark themes, full RTL layout in Arabic, name anonymization for external sharing.

## Deploy

1. Import the repo on Vercel. Framework **Other**, no build command, output directory `.`
2. Add env var `GITHUB_TOKEN` — fine-grained PAT, read-only: *Contents*, *Issues*, *Pull requests*, *Metadata*.
3. Redeploy.

The token is read only inside `api/gh.js` on the server; the browser calls `/api/gh` and never sees it. Turn on **Vercel Authentication** (Settings → Deployment Protection) before sharing the URL — anyone who can open it sees the org's engineering data.

## Local

```bash
npx vercel dev     # GITHUB_TOKEN in .env.local
npx serve .        # static only — paste a personal token on the sign-in screen
```

## Files

```
index.html        the whole dashboard
support.js        runtime
github-live.js    GitHub API client
i18n.js           en / fr / ar dictionary
icons.js data.js  icons, demo dataset
api/gh.js         serverless token proxy
```
