import { useEffect, useState } from "react";
import type { ShelfEntry } from "../types";
import type { PillId, SortKey } from "../metrics";
import { deltaGlyph, weeksText, waitTone } from "../format";
import { entryKey } from "../metrics";
import { Cover } from "./Cover";

const PAGE_SIZE = 10;

const PILLS: { id: PillId; label: string }[] = [
  { id: "surging", label: "Surging This Week" },
  { id: "fiction", label: "Fiction" },
  { id: "nonfiction", label: "Nonfiction" },
  { id: "quick", label: "Quick Wait (≤ 6 wks)" },
  { id: "long", label: "Long Wait (16+ wks)" },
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
  totalCount: number;
  moods: string[];
  mood: string;
  query: string;
  pills: Set<PillId>;
  sort: SortKey;
  onQuery: (value: string) => void;
  onToggle: (pill: PillId) => void;
  onMood: (mood: string) => void;
  onSort: (sort: SortKey) => void;
  onClear: () => void;
  onOpen: (entry: ShelfEntry) => void;
}

export function Ledger({
  rows,
  totalCount,
  moods,
  mood,
  query,
  pills,
  sort,
  onQuery,
  onToggle,
  onMood,
  onSort,
  onClear,
  onOpen,
}: LedgerProps) {
  const [page, setPage] = useState(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setPage(0);
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const start = showAll ? 0 : safePage * PAGE_SIZE;
  const displayed = showAll ? rows : rows.slice(start, start + PAGE_SIZE);
  const maxWait = Math.max(...rows.map((row) => row.listing.est_wait_weeks), 1);
  const hasFilters = Boolean(query.trim() || pills.size > 0 || mood);

  return (
    <section className="section" aria-labelledby="ledger-heading">
      <div className="section-head">
        <div>
          <p className="index-no">04 — The ledger</p>
          <h2 id="ledger-heading">Waitlist ledger</h2>
          <p className="dek">Every tracked title on this system’s list. Filter or page through without the endless scroll.</p>
        </div>
      </div>

      <div className="ledger-controls">
        <label className="search">
          <span className="visually-hidden">Search title or author</span>
          <input
            type="search"
            value={query}
            placeholder="Search title or author across Silicon Valley..."
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
        <div className="ledger-toolbar">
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
          <div className="ledger-aside-controls">
            <label className="mood-filter">
              <span className="visually-hidden">Filter by mood</span>
              <select value={mood} onChange={(event) => onMood(event.target.value)}>
                <option value="">All moods</option>
                {moods.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            {hasFilters ? (
              <button type="button" className="clear-filters" onClick={onClear}>
                Clear filters
              </button>
            ) : null}
          </div>
        </div>
        <div className="ledger-subbar">
          <div className="sort-row" role="group" aria-label="Sort the ledger">
            {SORTS.map((item) => (
              <button key={item.id} type="button" aria-pressed={sort === item.id} onClick={() => onSort(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="ledger-count">
            {rows.length === 0
              ? "0 matching titles"
              : showAll
                ? `Showing all ${rows.length} of ${totalCount}`
                : `Showing ${start + 1}–${start + displayed.length} of ${rows.length}${
                    rows.length < totalCount ? ` (${totalCount} total)` : ""
                  }`}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="empty">The card catalog has nothing under that heading. Clear a filter, or try the next branch.</p>
      ) : (
        <>
          <div className="ledger">
            <div className="ledger-head" aria-hidden="true">
              <span>Rank</span>
              <span className="visually-hidden">Cover</span>
              <span>Title</span>
              <span>Copies / holds</span>
              <span>Est. wait</span>
              <span>7-day</span>
              <span>Nearby</span>
            </div>
            {displayed.map((entry, index) => {
              const weeks = entry.listing.est_wait_weeks;
              const shorter = (entry.listing.wait_gap_weeks ?? 0) >= 3 && entry.listing.best_other_library_name;
              const rank = start + index + 1;
              return (
                <button
                  key={entryKey(entry)}
                  type="button"
                  className="ledger-row"
                  onClick={() => onOpen(entry)}
                >
                  <span className="rank">{String(rank).padStart(2, "0")}</span>
                  <Cover
                    isbn={entry.title.isbn}
                    title={entry.title.title}
                    author={entry.title.author}
                    className="mini-cover"
                  />
                  <span className="who">
                    <span className="who-title">{entry.title.title}</span>
                    <span className="who-author">
                      {entry.title.author} · {entry.title.mood}
                    </span>
                  </span>
                  <span className="copies">
                    {entry.listing.copies_owned} {entry.listing.copies_owned === 1 ? "copy" : "copies"}
                    <small>
                      {entry.listing.active_holds} {entry.listing.active_holds === 1 ? "hold" : "holds"}
                    </small>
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
                  <span
                    className={`delta ${
                      entry.listing.holds_delta_7d > 0 ? "up" : entry.listing.holds_delta_7d < 0 ? "down" : ""
                    }`}
                  >
                    {deltaGlyph(entry.listing.holds_delta_7d)}
                  </span>
                  {shorter ? (
                    <span className="shorter-pill">Shorter in {entry.listing.best_other_library_name}</span>
                  ) : (
                    <span className="nearby-quiet">—</span>
                  )}
                </button>
              );
            })}
          </div>
          {rows.length > PAGE_SIZE ? (
            <div className="ledger-pager">
              <div className="pager-nav">
                {!showAll ? (
                  <>
                    <button
                      type="button"
                      className="pager-btn"
                      disabled={safePage === 0}
                      onClick={() => setPage((current) => Math.max(0, current - 1))}
                    >
                      Previous
                    </button>
                    <span className="pager-status">
                      Page {safePage + 1} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className="pager-btn"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
                    >
                      Next
                    </button>
                  </>
                ) : null}
              </div>
              <button
                type="button"
                className="pager-btn"
                onClick={() => setShowAll((current) => !current)}
              >
                {showAll ? `Show ${PAGE_SIZE} per page` : `Show all ${rows.length}`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
