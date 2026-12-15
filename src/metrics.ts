import type { Channel, FormatId, Listing, ShelfEntry, ShelfFile, TitleRecord } from "./types";
import { fold } from "./format";

export type SortKey = "wait" | "jump" | "holds" | "ratio";
export type PillId = "surging" | "fiction" | "nonfiction" | "quick" | "long" | "shorter";

const GENRE_PILLS = new Set<PillId>(["fiction", "nonfiction"]);
const WAIT_PILLS = new Set<PillId>(["quick", "long"]);

export function inChannel(format: FormatId, channel: Channel): boolean {
  return channel === "libby" ? format.startsWith("libby") : format.startsWith("physical");
}

export function entryKey(entry: ShelfEntry): string {
  return `${entry.title.id}|${entry.listing.library_id}|${entry.listing.format}`;
}

export function entriesFor(shelf: ShelfFile, libraryId: string, channel?: Channel): ShelfEntry[] {
  const rows: ShelfEntry[] = [];
  for (const title of shelf.titles) {
    for (const listing of title.listings) {
      if (listing.library_id === libraryId && (!channel || inChannel(listing.format, channel))) {
        rows.push({ title, listing });
      }
    }
  }
  return rows;
}

function byWait(a: ShelfEntry, b: ShelfEntry): number {
  return b.listing.est_wait_weeks - a.listing.est_wait_weeks || a.title.title.localeCompare(b.title.title);
}

function onePerTitle(entries: ShelfEntry[], prefer: (a: ShelfEntry, b: ShelfEntry) => number): ShelfEntry[] {
  const chosen = new Map<string, ShelfEntry>();
  for (const entry of entries) {
    const current = chosen.get(entry.title.id);
    if (!current || prefer(entry, current) < 0) chosen.set(entry.title.id, entry);
  }
  return [...chosen.values()];
}

export function topShelf(entries: ShelfEntry[], count = 12): ShelfEntry[] {
  return onePerTitle(entries, byWait).sort(byWait).slice(0, count);
}

export function moverList(entries: ShelfEntry[], count = 5): ShelfEntry[] {
  const rising = entries.filter((entry) => entry.listing.holds_delta_7d > 0);
  const byJump = (a: ShelfEntry, b: ShelfEntry) =>
    b.listing.holds_delta_7d - a.listing.holds_delta_7d || byWait(a, b);
  return onePerTitle(rising, byJump).sort(byJump).slice(0, count);
}

export interface RoomStats {
  longest: ShelfEntry | null;
  fastest: ShelfEntry | null;
  gap: { ratio: number; libbyLonger: boolean } | null;
  fought: ShelfEntry | null;
  foughtSingle: boolean;
}

export function roomStats(filtered: ShelfEntry[], libraryAll: ShelfEntry[]): RoomStats {
  const longest = filtered.length ? [...filtered].sort(byWait)[0] : null;
  const fastest =
    [...filtered]
      .filter((entry) => entry.listing.holds_delta_7d > 0)
      .sort((a, b) => b.listing.holds_delta_7d - a.listing.holds_delta_7d)[0] ?? null;
  const singles = filtered.filter((entry) => entry.listing.copies_owned === 1);
  const foughtSingle = singles.length > 0;
  const pool = foughtSingle ? singles : filtered;
  const fought = pool.length
    ? [...pool].sort((a, b) => b.listing.holds_per_copy - a.listing.holds_per_copy || byWait(a, b))[0]
    : null;

  const ids = new Set(filtered.map((entry) => entry.title.id));
  const both: string[] = [];
  for (const id of ids) {
    const rows = libraryAll.filter((entry) => entry.title.id === id);
    const hasLibby = rows.some((entry) => entry.listing.format.startsWith("libby"));
    const hasPrint = rows.some((entry) => entry.listing.format.startsWith("physical"));
    if (hasLibby && hasPrint) both.push(id);
  }
  let gap: RoomStats["gap"] = null;
  if (both.length) {
    const libby = libraryAll.filter(
      (entry) => both.includes(entry.title.id) && entry.listing.format.startsWith("libby"),
    );
    const physical = libraryAll.filter(
      (entry) => both.includes(entry.title.id) && entry.listing.format.startsWith("physical"),
    );
    const libbyMean = libby.reduce((sum, entry) => sum + entry.listing.est_wait_weeks, 0) / libby.length;
    const physicalMean =
      physical.reduce((sum, entry) => sum + entry.listing.est_wait_weeks, 0) / physical.length;
    if (libbyMean > 0 && physicalMean > 0) {
      gap = { ratio: libbyMean / physicalMean, libbyLonger: libbyMean >= physicalMean };
    }
  }
  return { longest, fastest, gap, fought, foughtSingle };
}

export function filterLedger(
  entries: ShelfEntry[],
  query: string,
  pills: Set<PillId>,
  sort: SortKey,
  mood = "",
): ShelfEntry[] {
  const needle = fold(query.trim());
  const genreOn = [...pills].filter((pill) => GENRE_PILLS.has(pill));
  const waitOn = [...pills].filter((pill) => WAIT_PILLS.has(pill));
  const rows = entries.filter((entry) => {
    if (needle && !fold(`${entry.title.title} ${entry.title.author}`).includes(needle)) return false;
    if (pills.has("surging") && entry.listing.holds_delta_7d < 8) return false;
    if (pills.has("shorter") && (entry.listing.wait_gap_weeks ?? 0) < 3) return false;
    if (genreOn.length && !genreOn.includes(entry.title.genre.toLowerCase() as PillId)) return false;
    if (waitOn.length) {
      const weeks = entry.listing.est_wait_weeks;
      const matches = (waitOn.includes("quick") && weeks <= 6) || (waitOn.includes("long") && weeks >= 16);
      if (!matches) return false;
    }
    if (mood && entry.title.mood !== mood) return false;
    return true;
  });
  return rows.sort((a, b) => {
    if (sort === "jump") return b.listing.holds_delta_7d - a.listing.holds_delta_7d || byWait(a, b);
    if (sort === "holds") return b.listing.active_holds - a.listing.active_holds || byWait(a, b);
    if (sort === "ratio") return b.listing.holds_per_copy - a.listing.holds_per_copy || byWait(a, b);
    return byWait(a, b);
  });
}

export function lonelyDesk(shelf: ShelfFile, libraryId: string, channel: Channel): ShelfEntry[] {
  const rows: ShelfEntry[] = [];
  for (const title of shelf.titles) {
    const obscure = title.listings.every((listing) => listing.copies_owned === 1 && listing.active_holds === 1);
    if (!obscure) continue;
    for (const listing of title.listings) {
      if (
        listing.library_id === libraryId &&
        inChannel(listing.format, channel) &&
        listing.copies_owned === 1 &&
        listing.active_holds === 1
      ) {
        rows.push({ title, listing });
      }
    }
  }
  return rows;
}

export function bestInChannel(
  title: TitleRecord,
  libraryId: string,
  channel: Channel,
): Listing | null {
  const rows = title.listings.filter(
    (listing) => listing.library_id === libraryId && inChannel(listing.format, channel),
  );
  if (!rows.length) return null;
  return [...rows].sort((a, b) => a.est_wait_weeks - b.est_wait_weeks)[0];
}

export function cityCompare(shelf: ShelfFile, title: TitleRecord, format: FormatId) {
  return shelf.libraries.map((library) => ({
    library,
    listing: title.listings.find((item) => item.library_id === library.id && item.format === format) ?? null,
  }));
}
