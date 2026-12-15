import type { ShelfEntry } from "../types";
import { shelfKind } from "../format";

interface LonelyDeskProps {
  city: string;
  cards: ShelfEntry[];
  index: number;
  flipKey: number;
  onPull: () => void;
  onOpen: (entry: ShelfEntry) => void;
}

export function LonelyDesk({ city, cards, index, flipKey, onPull, onOpen }: LonelyDeskProps) {
  const card = cards.length ? cards[index % cards.length] : null;
  return (
    <section className="section lonely" aria-labelledby="lonely-heading">
      <div className="section-head">
        <div>
          <p className="index-no">05 — The quiet drawer</p>
          <h2 id="lonely-heading">The lonely hold desk</h2>
          <p className="dek">One copy. One hold. Nobody else has noticed.</p>
        </div>
      </div>
      <div className="catalog-box">
        <div className="wood">
          {card ? (
            <button
              type="button"
              className="index-card"
              key={flipKey}
              onClick={() => onOpen(card)}
            >
              <span className="card-head">{card.title.author}</span>
              <span className="card-title">{card.title.title}</span>
              <span className="card-rule" />
              <span className="card-facts">1 copy · 1 hold</span>
              <span className="card-format">{shelfKind(card.listing.format)}</span>
              <span className="card-mark">{card.title.mood}</span>
            </button>
          ) : (
            <p className="empty tight">The quiet drawer is empty for this format. Try the other format, or the next branch.</p>
          )}
          <span className="handle" aria-hidden="true" />
        </div>
        {card ? (
          <p className="lonely-caption">Somewhere in {city}, one stranger is patiently waiting for this.</p>
        ) : null}
        <button type="button" className="pull" onClick={onPull} disabled={cards.length < 2}>
          Pull another card
        </button>
      </div>
    </section>
  );
}
