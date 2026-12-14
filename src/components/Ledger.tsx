import type { ShelfEntry } from "../types";
import type { PillId, SortKey } from "../metrics";
import { deltaGlyph, formatLabel, weeksText, waitTone } from "../format";
import { entryKey } from "../metrics";
import { Cover } from "./Cover";

const PILLS: { id: PillId; label: string }[] = [
  { id: "surging", label: "Surging This Week" },
  { id: "fiction", label: "Fiction" },
  { id: "nonfiction", label: "Nonfiction" },
  { id: "ebook", label: "eBook" },
  { id: "audiobook", label: "Audiobook" },
  { id: "print", label: "Hardcover/Print" },
  { id: "shorter", label: "Shorter Line Nearby" },
];

const SORTS: { id: SortKey; label: string }[] = [
  { id: "wait", label: "Longest Wait" },
  { id: "jump", label: "Biggest 7-Day Jump" },
  { id: "holds", label: "Most Total Holds" },
  { id: "ratio", label: "Holds-per-Copy Ratio" },
];

interface LedgerProps {
  rows: ShelfEntry[];
  query: string;
  pills: Set<PillId>;
  sort: SortKey;
  onQuery: (value: string) => void;
  onToggle: (pill: PillId) => void;
  onSort: (sort: SortKey) => void;
  onOpen: (entry: ShelfEntry) => void;
}

export function Ledger({ rows, query, pills, sort, onQuery, onToggle, onSort, onOpen }: LedgerProps) {
  const maxWait = Math.max(...rows.map((row) => row.listing.est_wait_weeks), 1);
  return (
    <section className="section" aria-labelledby="ledger-heading">
      <div className="section-head">
        <div>
          <p className="index-no">04 — The ledger</p>
          <h2 id="ledger-heading">Waitlist ledger</h2>
          <p className="dek">Every tracked title on this system’s list. Search jumps the alphabet.</p>
        </div>
      </div>
      <label className="search">
        <span className="visually-hidden">Search title or author</span>
        <input
          type="search"
          value={query}
          placeholder="Search title or author across Silicon Valley..."
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <div className="pill-row" role="group" aria-label="Ledger filters">
        {PILLS.map((pill) => (
          <button
            key={pill.id}
            type="button"
            className="filter-pill"
            aria-pressed={pills.has(pill.id)}
            onClick={() => onToggle(pill.id)}
          >
            {pill.label}
          </button>
        ))}
      </div>
      <div className="sort-row" role="group" aria-label="Sort the ledger">
        {SORTS.map((item) => (
          <button key={item.id} type="button" aria-pressed={sort === item.id} onClick={() => onSort(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="empty">The card catalog has nothing under that heading. Clear a filter, or try the next branch.</p>
      ) : (
        <div className="ledger" role="table" aria-label="Waitlist ledger">
          <div className="ledger-head" role="row">
            <span>Rank</span>
            <span className="visually-hidden">Cover</span>
            <span>Title</span>
            <span>Format</span>
            <span>Copies / holds</span>
            <span>Est. wait</span>
            <span>7-day</span>
            <span>Nearby</span>
          </div>
          {rows.map((entry, index) => {
            const weeks = entry.listing.est_wait_weeks;
            const shorter = (entry.listing.wait_gap_weeks ?? 0) >= 3 && entry.listing.best_other_library_name;
            return (
              <div
                key={entryKey(entry)}
                className="ledger-row"
                role="button"
                tabIndex={0}
                onClick={() => onOpen(entry)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpen(entry);
                  }
                }}
              >
                <span className="rank">{String(index + 1).padStart(2, "0")}</span>
                <Cover
                  isbn={entry.title.isbn}
                  title={entry.title.title}
                  author={entry.title.author}
                  className="mini-cover"
                />
                <span className="who">
                  <span className="who-title">{entry.title.title}</span>
                  <span className="who-author">{entry.title.author}</span>
                </span>
                <span className="badge">{formatLabel(entry.listing.format)}</span>
                <span className="copies">
                  {entry.listing.copies_owned} {entry.listing.copies_owned === 1 ? "copy" : "copies"}
                  <small>{entry.listing.active_holds} holds</small>
                </span>
                <span className="wait-cell">
                  <span className="waitbar" aria-hidden="true">
                    <span
                      className={`waitbar-fill tone-${waitTone(weeks)}`}
                      style={{ width: `${Math.max(6, (weeks / maxWait) * 100)}%` }}
                    />
                  </span>
                  <span className="waitnum">{weeksText(weeks)} wks</span>
                </span>
                <span className={`delta ${entry.listing.holds_delta_7d > 0 ? "up" : entry.listing.holds_delta_7d < 0 ? "down" : ""}`}>
                  {deltaGlyph(entry.listing.holds_delta_7d)}
                </span>
                {shorter ? (
                  <span className="shorter-pill">Shorter in {entry.listing.best_other_library_name}</span>
                ) : (
                  <span className="nearby-quiet">—</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
