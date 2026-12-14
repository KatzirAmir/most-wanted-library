# Most Wanted at the Library

Silicon Valley Edition. An editorial shelf of the books readers are waiting for on Libby and on the physical shelf, across Palo Alto, Santa Clara County, San José, Sunnyvale, and Menlo Park / Peninsula.

The page ships with a labeled sample shelf at `public/data/silicon_valley_latest.json`. It is not a live circulation pull.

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

`.github/workflows/daily_shelf_refresh.yml` is a template for that same daily run. It does not add tokens.

To regenerate the bundled sample (instead of a live pull):

```bash
python pipeline/generate_sample.py
```
