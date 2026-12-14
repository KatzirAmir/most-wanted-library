export type FormatId =
  | "libby_ebook"
  | "libby_audiobook"
  | "physical_hardcover"
  | "physical_paperback";

export type Channel = "all" | "libby" | "physical";

export type Genre = "Fiction" | "Nonfiction";

export interface LibraryInfo {
  id: string;
  name: string;
  short_name: string;
  tab_label: string;
  bibliocommons_host: string;
  libby_key: string;
  libby_footnote: string | null;
}

export interface Listing {
  library_id: string;
  format: FormatId;
  copies_owned: number;
  active_holds: number;
  holds_per_copy: number;
  est_wait_weeks: number;
  holds_7d_ago: number;
  holds_delta_7d: number;
  wait_delta_weeks_7d: number;
  sparkline_14d: number[];
  best_other_library_id: string | null;
  best_other_library_name: string | null;
  best_other_wait_weeks: number | null;
  wait_gap_weeks: number | null;
}

export interface TitleRecord {
  id: string;
  title: string;
  author: string;
  genre: Genre;
  mood: string;
  isbn: string;
  spike_note: string | null;
  lonely: boolean;
  listings: Listing[];
}

export interface ShelfFile {
  schema_version: number;
  generated_at: string;
  sample: boolean;
  last_shelved: string;
  sample_note: string;
  wait_formula: {
    libby_days: number;
    physical_days: number;
    note: string;
  };
  libraries: LibraryInfo[];
  titles: TitleRecord[];
}

export interface ShelfEntry {
  title: TitleRecord;
  listing: Listing;
}

export interface Selection {
  titleId: string;
  libraryId: string;
  format: FormatId;
}
