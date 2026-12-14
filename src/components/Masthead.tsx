import type { KeyboardEvent } from "react";
import type { Channel, LibraryInfo } from "../types";
import { shelvedLabel } from "../format";

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "all", label: "All" },
  { id: "libby", label: "Libby" },
  { id: "physical", label: "Physical Books" },
];

interface MastheadProps {
  libraries: LibraryInfo[];
  libraryId: string;
  channel: Channel;
  lastShelved: string;
  sampleNote: string;
  onLibrary: (id: string) => void;
  onChannel: (channel: Channel) => void;
}

export function Masthead({
  libraries,
  libraryId,
  channel,
  lastShelved,
  sampleNote,
  onLibrary,
  onChannel,
}: MastheadProps) {
  const library = libraries.find((item) => item.id === libraryId) ?? libraries[0];
  const showFootnote = Boolean(library?.libby_footnote) && channel !== "physical";
  const channelIndex = Math.max(0, CHANNELS.findIndex((item) => item.id === channel));

  function onTabKey(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = libraries.findIndex((item) => item.id === libraryId);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % libraries.length
        : (index - 1 + libraries.length) % libraries.length;
    onLibrary(libraries[next].id);
  }

  return (
    <header className="masthead">
      <div className="masthead-top">
        <p className="eyebrow">The hold list, annotated</p>
        <div className="stamp-wrap">
          <div className="shelved-stamp">
            <span>Last shelved</span>
            <strong>{shelvedLabel(lastShelved)}</strong>
            <em>sample data</em>
          </div>
          <p className="sample-note">{sampleNote}</p>
        </div>
      </div>
      <h1>
        Most Wanted
        <em>at the Library</em>
      </h1>
      <p className="edition">Silicon Valley Edition</p>
      <p className="hook">
        See which books Silicon Valley is waiting 20 weeks to read—and whether walking into the branch down the street skips the line.
      </p>

      <div className="catalog-tabs" role="tablist" aria-label="Library system" onKeyDown={onTabKey}>
        {libraries.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={item.id === libraryId}
            aria-controls="shelf-panel"
            className="catalog-tab"
            onClick={() => onLibrary(item.id)}
          >
            <span className="tab-index">{String(index + 1).padStart(2, "0")}</span>
            <span className="tab-name">{item.tab_label}</span>
            <span className="tab-host">{item.libby_key}</span>
            <span className="punch" aria-hidden="true" />
          </button>
        ))}
      </div>

      {showFootnote && library?.libby_footnote ? <p className="footnote">{library.libby_footnote}</p> : null}

      <div className="pill" role="group" aria-label="Format">
        <span className="pill-thumb" style={{ transform: `translateX(${channelIndex * 100}%)` }} />
        {CHANNELS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={channel === item.id}
            onClick={() => onChannel(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
}
