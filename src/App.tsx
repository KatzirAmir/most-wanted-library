import { useCallback, useEffect, useMemo, useState } from "react";
import type { Channel, Selection, ShelfEntry, ShelfFile } from "./types";
import type { PillId, SortKey } from "./metrics";
import {
  entriesFor,
  filterLedger,
  inChannel,
  lonelyDesk,
  moverList,
  roomStats,
  tasteWars,
  topShelf,
} from "./metrics";
import { Masthead } from "./components/Masthead";
import { Bookshelf } from "./components/Bookshelf";
import { Movers } from "./components/Movers";
import { Stats } from "./components/Stats";
import { Ledger } from "./components/Ledger";
import { TasteWars } from "./components/TasteWars";
import { LonelyDesk } from "./components/LonelyDesk";
import { CheckoutDrawer } from "./components/CheckoutDrawer";
import { Footer } from "./components/Footer";

export function App() {
  const [shelf, setShelf] = useState<ShelfFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [libraryId, setLibraryId] = useState("palo-alto");
  const [channel, setChannel] = useState<Channel>("all");
  const [view, setView] = useState<"cover" | "spine">("cover");
  const [selected, setSelected] = useState<Selection | null>(null);
  const [query, setQuery] = useState("");
  const [pills, setPills] = useState<Set<PillId>>(new Set());
  const [sort, setSort] = useState<SortKey>("wait");
  const [tasteA, setTasteA] = useState("palo-alto");
  const [tasteB, setTasteB] = useState("san-jose");
  const [lonelyN, setLonelyN] = useState(0);
  const [flipKey, setFlipKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/silicon_valley_latest.json`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<ShelfFile>;
      })
      .then((data) => {
        if (!cancelled) setShelf(data);
      })
      .catch(() => {
        if (!cancelled) setError("The shelf list didn't come off the cart.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setLonelyN(0);
  }, [libraryId, channel]);

  useEffect(() => {
    if (!shelf || !selected) return;
    const title = shelf.titles.find((item) => item.id === selected.titleId);
    if (!title) {
      setSelected(null);
      return;
    }
    const exact = title.listings.find(
      (listing) =>
        listing.library_id === libraryId &&
        listing.format === selected.format &&
        inChannel(listing.format, channel),
    );
    if (exact) {
      if (selected.libraryId !== libraryId) {
        setSelected({ titleId: title.id, libraryId, format: selected.format });
      }
      return;
    }
    const fallback = title.listings
      .filter((listing) => listing.library_id === libraryId && inChannel(listing.format, channel))
      .sort((a, b) => a.est_wait_weeks - b.est_wait_weeks)[0];
    if (fallback) setSelected({ titleId: title.id, libraryId, format: fallback.format });
    else setSelected(null);
  }, [libraryId, channel, shelf, selected]);

  const closeDrawer = useCallback(() => setSelected(null), []);
  const openEntry = useCallback((entry: ShelfEntry) => {
    setSelected({
      titleId: entry.title.id,
      libraryId: entry.listing.library_id,
      format: entry.listing.format,
    });
  }, []);

  const library = shelf?.libraries.find((item) => item.id === libraryId) ?? shelf?.libraries[0];
  const activeLibraryId = library?.id ?? libraryId;

  const libraryAll = useMemo(
    () => (shelf && library ? entriesFor(shelf, activeLibraryId, "all") : []),
    [shelf, library, activeLibraryId],
  );
  const visible = useMemo(
    () => (shelf && library ? entriesFor(shelf, activeLibraryId, channel) : []),
    [shelf, library, activeLibraryId, channel],
  );
  const books = useMemo(() => topShelf(visible, 80), [visible]);
  const movers = useMemo(() => moverList(visible, 5), [visible]);
  const moverKeys = useMemo(() => new Set(movers.map((entry) => `${entry.title.id}|${entry.listing.library_id}|${entry.listing.format}`)), [movers]);
  const stats = useMemo(() => roomStats(visible, libraryAll), [visible, libraryAll]);
  const ledger = useMemo(() => filterLedger(visible, query, pills, sort), [visible, query, pills, sort]);
  const taste = useMemo(
    () => (shelf ? tasteWars(shelf, tasteA, tasteB, channel) : null),
    [shelf, tasteA, tasteB, channel],
  );
  const lonely = useMemo(
    () => (shelf ? lonelyDesk(shelf, activeLibraryId, channel) : []),
    [shelf, activeLibraryId, channel],
  );

  const selectedTitle = shelf?.titles.find((item) => item.id === selected?.titleId) ?? null;
  const selectedListing =
    selectedTitle?.listings.find(
      (listing) => listing.library_id === selected?.libraryId && listing.format === selected?.format,
    ) ?? null;

  function togglePill(pill: PillId) {
    setPills((current) => {
      const next = new Set(current);
      if (next.has(pill)) next.delete(pill);
      else next.add(pill);
      return next;
    });
  }

  return (
    <>
      <svg className="grain" aria-hidden="true">
        <filter id="paper-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="4" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#paper-grain)" />
      </svg>
      <main className="page">
        {!shelf && !error ? <p className="loading">The cart is on its way from the workroom.</p> : null}
        {error ? <p className="empty">{error}</p> : null}
        {shelf && library ? (
          <>
            <Masthead
              libraries={shelf.libraries}
              libraryId={activeLibraryId}
              channel={channel}
              lastShelved={shelf.last_shelved}
              sampleNote={shelf.sample_note}
              onLibrary={setLibraryId}
              onChannel={setChannel}
            />
            <Bookshelf
              libraryName={library.name}
              books={books}
              moverKeys={moverKeys}
              channelAll={channel === "all"}
              view={view}
              onView={setView}
              onOpen={openEntry}
            />
            <Movers movers={movers} onOpen={openEntry} />
            <Stats stats={stats} libraryName={library.short_name} />
            <Ledger
              rows={ledger}
              query={query}
              pills={pills}
              sort={sort}
              onQuery={setQuery}
              onToggle={togglePill}
              onSort={setSort}
              onOpen={openEntry}
            />
            <div className="split">
              {taste ? (
                <TasteWars
                  libraries={shelf.libraries}
                  libraryA={tasteA}
                  libraryB={tasteB}
                  aSide={taste.aSide}
                  bSide={taste.bSide}
                  moodA={taste.moodA}
                  moodB={taste.moodB}
                  onA={setTasteA}
                  onB={setTasteB}
                  onOpen={openEntry}
                />
              ) : null}
              <LonelyDesk
                city={library.short_name}
                cards={lonely}
                index={lonelyN}
                flipKey={flipKey}
                onPull={() => {
                  setLonelyN((n) => n + 1);
                  setFlipKey((n) => n + 1);
                }}
                onOpen={openEntry}
              />
            </div>
            <Footer />
          </>
        ) : null}
      </main>
      {shelf && selectedTitle && selectedListing ? (
        <CheckoutDrawer shelf={shelf} title={selectedTitle} listing={selectedListing} onClose={closeDrawer} />
      ) : null}
    </>
  );
}
