import type { ShelfEntry } from "../types";
import { channelMark, clothColor, weeksText, waitTone } from "../format";
import { entryKey } from "../metrics";
import { Cover } from "./Cover";

interface BookshelfProps {
  libraryName: string;
  books: ShelfEntry[];
  moverKeys: Set<string>;
  channelAll: boolean;
  view: "cover" | "spine";
  onView: (view: "cover" | "spine") => void;
  onOpen: (entry: ShelfEntry) => void;
}

export function Bookshelf({ libraryName, books, moverKeys, channelAll, view, onView, onOpen }: BookshelfProps) {
  const waits = books.map((book) => book.listing.est_wait_weeks);
  const min = waits.length ? Math.min(...waits) : 0;
  const max = waits.length ? Math.max(...waits) : 1;
  const shelves = [books.slice(0, 6), books.slice(6, 12)];

  return (
    <section className="section" id="shelf-panel" aria-labelledby="shelf-heading">
      <div className="section-head">
        <div>
          <p className="index-no">01 — On the shelf</p>
          <h2 id="shelf-heading">The longest lines</h2>
          <p className="dek">Twelve titles asking the most patience at {libraryName} right now.</p>
        </div>
        <div className="view-toggle" role="group" aria-label="Shelf view">
          <button type="button" aria-pressed={view === "cover"} onClick={() => onView("cover")}>
            Cover view
          </button>
          <button type="button" aria-pressed={view === "spine"} onClick={() => onView("spine")}>
            Spine view
          </button>
        </div>
      </div>
      <p className="shelf-hint">Slide the shelf.</p>
      {books.length === 0 ? (
        <p className="empty">The cart for this filter is bare. Try another format, or the next branch.</p>
      ) : (
        <div className={`bookcase ${view}`}>
          {shelves.map((row, shelfIndex) => (
            <div className="shelf" key={shelfIndex}>
              <div className="shelf-books">
                {row.map((entry) => {
                  const weeks = entry.listing.est_wait_weeks;
                  const tone = waitTone(weeks);
                  const rising = moverKeys.has(entryKey(entry));
                  const scale = max === min ? 0.55 : (weeks - min) / (max - min);
                  const spineStyle =
                    view === "spine"
                      ? {
                          width: `${28 + scale * 26}px`,
                          height: `${150 + scale * 56}px`,
                          background: clothColor(entry.title.title),
                        }
                      : undefined;
                  return (
                    <button
                      key={entryKey(entry)}
                      type="button"
                      className={`book ${view}`}
                      style={spineStyle}
                      onClick={() => onOpen(entry)}
                      aria-label={`${entry.title.title} by ${entry.title.author}, ${channelMark(entry.listing.format)}, estimated wait ${weeksText(weeks)} weeks`}
                    >
                      <span className={`bookmark tone-${tone}`}>
                        {weeksText(weeks)}
                        <small>wks</small>
                      </span>
                      {view === "cover" ? (
                        <span className="cover-face">
                          <Cover isbn={entry.title.isbn} title={entry.title.title} author={entry.title.author} />
                          {channelAll ? <span className="corner">{channelMark(entry.listing.format)}</span> : null}
                          {rising ? <span className="rising">Rising</span> : null}
                        </span>
                      ) : (
                        <span className="spine-face">
                          <span className="spine-title">{entry.title.title}</span>
                          {channelAll ? <span className="spine-mark">{channelMark(entry.listing.format)}</span> : null}
                          {rising ? <span className="rising spine-rising">Rising</span> : null}
                        </span>
                      )}
                      {view === "cover" ? (
                        <span className="book-caption">
                          <span className="caption-title">{entry.title.title}</span>
                          <span className="caption-author">{entry.title.author}</span>
                        </span>
                      ) : null}
                      <span className="tip">
                        {entry.listing.active_holds} holds · {entry.listing.copies_owned}{" "}
                        {entry.listing.copies_owned === 1 ? "copy" : "copies"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="walnut" aria-hidden="true" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
