export function Footer() {
  return (
    <footer className="colophon">
      <p className="formula">
        Libby est. wait = (holds / copies) × 14 days; Physical = (holds / copies) × 21 days. Weeks on the
        shelf are those day counts divided by seven.
      </p>
      <p>
        GitHub Actions republishes this site every morning. The scheduled run fetches the public Libby
        and BiblioCommons catalogs, then rewrites the shelf. The stamp in the header says when the count
        is still the bundled sample. When a catalog omits the hold queue, copies currently checked out
        stand in as a lower bound.
      </p>
      <p className="quiet">Set in Fraunces, Plus Jakarta Sans, and IBM Plex Mono.</p>
    </footer>
  );
}
