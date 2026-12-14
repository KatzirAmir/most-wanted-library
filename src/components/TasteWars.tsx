import type { LibraryInfo, ShelfEntry } from "../types";
import type { MoodShare, TastePair } from "../metrics";
import { formatLabel, weeksText } from "../format";

const MOOD_COLOR: Record<string, string> = {
  Literary: "#244A3D",
  Historical: "#5C4033",
  Thriller: "#A94430",
  Fantasy: "#8C6A3D",
  Speculative: "#3E5C4A",
  Memoir: "#6B5E52",
  Technology: "#B5893D",
  Science: "#4E6B5A",
  Essays: "#7A6246",
};

interface TasteWarsProps {
  libraries: LibraryInfo[];
  libraryA: string;
  libraryB: string;
  aSide: TastePair[];
  bSide: TastePair[];
  moodA: MoodShare[];
  moodB: MoodShare[];
  onA: (id: string) => void;
  onB: (id: string) => void;
  onOpen: (entry: ShelfEntry) => void;
}

export function TasteWars({
  libraries,
  libraryA,
  libraryB,
  aSide,
  bSide,
  moodA,
  moodB,
  onA,
  onB,
  onOpen,
}: TasteWarsProps) {
  const nameA = libraries.find((item) => item.id === libraryA)?.short_name ?? "City A";
  const nameB = libraries.find((item) => item.id === libraryB)?.short_name ?? "City B";
  return (
    <section className="section taste" aria-labelledby="taste-heading">
      <div className="section-head">
        <div>
          <p className="index-no">05 — Across town</p>
          <h2 id="taste-heading">Silicon Valley taste wars</h2>
          <p className="dek">Two cities, the same format, and the books one of them refuses to share.</p>
        </div>
      </div>
      <div className="versus">
        <label>
          <span className="visually-hidden">First library</span>
          <select value={libraryA} onChange={(event) => onA(event.target.value)}>
            {libraries.map((library) => (
              <option key={library.id} value={library.id}>
                {library.name}
              </option>
            ))}
          </select>
        </label>
        <span className="vs">versus</span>
        <label>
          <span className="visually-hidden">Second library</span>
          <select value={libraryB} onChange={(event) => onB(event.target.value)}>
            {libraries.map((library) => (
              <option key={library.id} value={library.id}>
                {library.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {libraryA === libraryB ? (
        <p className="empty">Pick two different branches. A city cannot feud with itself.</p>
      ) : (
        <div className="war-grid">
          <CitySide
            name={nameA}
            pairs={aSide}
            moods={moodA}
            side="a"
            onOpen={onOpen}
            empty={`${nameA} is not hoarding anything ${nameB} has let go of.`}
          />
          <CitySide
            name={nameB}
            pairs={bSide}
            moods={moodB}
            side="b"
            onOpen={onOpen}
            empty={`${nameB} is reading in step with ${nameA}, more or less.`}
          />
        </div>
      )}
    </section>
  );
}

function CitySide({
  name,
  pairs,
  moods,
  side,
  onOpen,
  empty,
}: {
  name: string;
  pairs: TastePair[];
  moods: MoodShare[];
  side: "a" | "b";
  onOpen: (entry: ShelfEntry) => void;
  empty: string;
}) {
  return (
    <div className="war-side">
      <h3>{name} is disproportionately stuck on</h3>
      {pairs.length === 0 ? (
        <p className="empty tight">{empty}</p>
      ) : (
        <ul>
          {pairs.map((pair) => {
            const listing = side === "a" ? pair.listingA : pair.listingB;
            const other = side === "a" ? pair.listingB : pair.listingA;
            return (
              <li key={`${pair.title.id}-${pair.format}`}>
                <button
                  type="button"
                  onClick={() => onOpen({ title: pair.title, listing })}
                >
                  <span className="who-title">{pair.title.title}</span>
                  <span className="who-author">
                    {pair.title.author} · {formatLabel(pair.format)}
                  </span>
                  <span className="hpc">
                    {listing.holds_per_copy.toFixed(1)} holds/copy
                    <small>
                      {other.holds_per_copy.toFixed(1)} across town · {weeksText(Math.abs(pair.gap))} more per copy
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <MoodBar moods={moods} label={`${name} genre mood`} />
    </div>
  );
}

function MoodBar({ moods, label }: { moods: MoodShare[]; label: string }) {
  if (!moods.length) return null;
  return (
    <div className="mood">
      <div className="mood-bar" role="img" aria-label={label}>
        {moods.map((mood) => (
          <span
            key={mood.mood}
            style={{ width: `${Math.max(mood.share * 100, 4)}%`, background: MOOD_COLOR[mood.mood] ?? "#6B5E52" }}
            title={`${mood.mood} ${Math.round(mood.share * 100)}%`}
          />
        ))}
      </div>
      <ul className="mood-legend">
        {moods.map((mood) => (
          <li key={mood.mood}>
            <i style={{ background: MOOD_COLOR[mood.mood] ?? "#6B5E52" }} />
            {mood.mood} {Math.round(mood.share * 100)}%
          </li>
        ))}
      </ul>
    </div>
  );
}
