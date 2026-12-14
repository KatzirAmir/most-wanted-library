# Most Wanted at the Library

Silicon Valley Edition. An editorial shelf of the books readers are waiting for on Libby and on the physical shelf, across Palo Alto, Santa Clara County, San José, Sunnyvale, and Menlo Park / Peninsula.

The site is published with GitHub Pages from this repository. A push to `main` rebuilds the page. Every morning, Pacific time, GitHub Actions fetches the public catalogs, commits the new shelf, and deploys again.

Until that first successful pull, the page shows the labeled sample shelf in `public/data/silicon_valley_latest.json`. The header stamp says so.

The address is [katziramir.github.io/most-wanted-library](https://katziramir.github.io/most-wanted-library/). GitHub Pages on a private repository needs GitHub Pro; on the free plan the repository has to be public before the site will answer.

## Develop

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Refresh from public catalogs

From the repository root, once a day:

```bash
python pipeline/fetch_snapshots.py
duckdb -c ".read pipeline/build_metrics.sql"
```

`pipeline/fetch_snapshots.py` writes `data/snapshots/YYYY-MM-DD.json`. It calls the public Libby/OverDrive media endpoint and each library's public BiblioCommons catalog, with a pause between requests and no secrets.

`pipeline/build_metrics.sql` reads the last 14 snapshot days and rewrites `public/data/silicon_valley_latest.json`.

Waits: Libby est. wait = (holds / copies) × 14 days; Physical = (holds / copies) × 21 days. Weeks are those day counts divided by seven.

`.github/workflows/daily_shelf_refresh.yml` is that morning job and the Pages deploy. It does not add tokens.

To regenerate the bundled sample (instead of a live pull):

```bash
python pipeline/generate_sample.py
```
