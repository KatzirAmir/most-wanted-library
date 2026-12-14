export function Footer() {
  return (
    <footer className="colophon">
      <p className="formula">
        Libby est. wait = (holds / copies) × 14 days; Physical = (holds / copies) × 21 days. Weeks on the
        shelf are those day counts divided by seven.
      </p>
      <p>
        To refresh from live daily snapshots, run <code>python pipeline/fetch_snapshots.py</code>, then{" "}
        <code>duckdb -c &quot;.read pipeline/build_metrics.sql&quot;</code> from the repository root. The
        fetch writes <code>data/snapshots/YYYY-MM-DD.json</code>. The SQL reads the last 14 of those files
        and rewrites <code>public/data/silicon_valley_latest.json</code>. When a public catalog omits the
        hold queue, the fetcher records copies currently checked out as a lower bound.
      </p>
      <p className="quiet">
        Figures in this edition are a sample shelf, composed for the page — not a live pull from the
        circulation desk. Set in Fraunces, Plus Jakarta Sans, and IBM Plex Mono.
      </p>
    </footer>
  );
}
