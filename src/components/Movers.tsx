import type { ShelfEntry } from "../types";
import { formatLabel, weeksText } from "../format";
import { entryKey } from "../metrics";
import { Cover } from "./Cover";
import { Sparkline } from "./Sparkline";

interface MoversProps {
  movers: ShelfEntry[];
  onOpen: (entry: ShelfEntry) => void;
}

export function Movers({ movers, onOpen }: MoversProps) {
  return (
    <section className="section" aria-labelledby="movers-heading">
      <div className="section-head">
        <div>
          <p className="index-no">02 — This week</p>
          <h2 id="movers-heading">Biggest movers</h2>
          <p className="dek">The holds that climbed fastest since the last count on this card.</p>
        </div>
      </div>
      {movers.length === 0 ? (
        <p className="empty">Nothing on this list is climbing. A quiet week at the desk.</p>
      ) : (
        <div className="mover-row">
          {movers.map((entry) => (
            <button key={entryKey(entry)} type="button" className="slip" onClick={() => onOpen(entry)}>
              <Cover
                isbn={entry.title.isbn}
                title={entry.title.title}
                author={entry.title.author}
                className="slip-thumb"
              />
              <span className="slip-kicker">{formatLabel(entry.listing.format)}</span>
              <span className="slip-title">{entry.title.title}</span>
              <span className="slip-author">{entry.title.author}</span>
              <span className="slip-delta">
                {entry.listing.holds_delta_7d > 0 ? "+" : ""}
                {entry.listing.holds_delta_7d}
                <small>holds this wk</small>
              </span>
              <span className={`slip-wait ${entry.listing.wait_delta_weeks_7d >= 0 ? "up" : "down"}`}>
                {entry.listing.wait_delta_weeks_7d > 0 ? "▲ +" : entry.listing.wait_delta_weeks_7d < 0 ? "▼ " : "— "}
                {weeksText(Math.abs(entry.listing.wait_delta_weeks_7d))} wks wait
              </span>
              <Sparkline values={entry.listing.sparkline_14d} />
              {entry.title.spike_note ? <span className="culture">{entry.title.spike_note}</span> : null}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
