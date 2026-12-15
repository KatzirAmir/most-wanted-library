import { useEffect, useRef } from "react";
import type { ShelfFile, TitleRecord, Listing } from "../types";
import { bestInChannel, cityCompare } from "../metrics";
import { estReturn, formatLabel, weeksText } from "../format";
import { Cover } from "./Cover";
import { Sparkline } from "./Sparkline";

interface CheckoutDrawerProps {
  shelf: ShelfFile;
  title: TitleRecord;
  listing: Listing;
  onClose: () => void;
}

export function CheckoutDrawer({ shelf, title, listing, onClose }: CheckoutDrawerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const library = shelf.libraries.find((item) => item.id === listing.library_id);
  const libby = bestInChannel(title, listing.library_id, "libby");
  const printCopy = bestInChannel(title, listing.library_id, "physical");
  const cities = cityCompare(shelf, title, listing.format);
  const present = cities.filter((city) => city.listing);
  const shortest = present.reduce((best, city) => {
    if (!city.listing) return best;
    if (!best || city.listing.est_wait_weeks < best) return city.listing.est_wait_weeks;
    return best;
  }, null as number | null);
  const maxWait = Math.max(...present.map((city) => city.listing?.est_wait_weeks ?? 0), 1);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const focusable = () =>
      Array.from(
        root?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ??
          [],
      ).filter((element) => !element.hasAttribute("disabled"));
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = focusable();
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [onClose]);

  const onLibby = listing.format.startsWith("libby");
  let shortcut = "This edition is the only one on the local card.";
  if (onLibby && printCopy) {
    shortcut = `${weeksText(listing.est_wait_weeks)} wks as an eBook — or ${weeksText(printCopy.est_wait_weeks)} wks as a Physical Book on the shelf.`;
  } else if (!onLibby && libby) {
    shortcut = `${weeksText(libby.est_wait_weeks)} wks as an eBook — or ${weeksText(listing.est_wait_weeks)} wks as a Physical Book on the shelf.`;
  } else if (onLibby) {
    shortcut = `${weeksText(listing.est_wait_weeks)} wks as an eBook. No Physical Book is on this shelf.`;
  } else {
    shortcut = `${weeksText(listing.est_wait_weeks)} wks as a Physical Book. No eBook is in this queue.`;
  }

  return (
    <div className="drawer-root">
      <button type="button" className="scrim" aria-label="Close checkout slip" onClick={onClose} />
      <div
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="slip-title"
        ref={ref}
      >
        <button type="button" className="close" onClick={onClose}>
          Close
        </button>
        <div className="pocket">
          <article className="due-card">
            <p className="due-kicker">{library?.name ?? "Library"} · checkout slip</p>
            <div className="due-top">
              <Cover isbn={title.isbn} title={title.title} author={title.author} className="due-cover" />
              <div>
                <h2 id="slip-title">{title.title}</h2>
                <p className="due-author">{title.author}</p>
                <p className="due-genre">
                  {title.mood} {title.genre.toLowerCase()} · {formatLabel(listing.format)}
                </p>
              </div>
            </div>
            <dl className="stamps">
              <div>
                <dt>Active holds</dt>
                <dd>{listing.active_holds}</dd>
              </div>
              <div>
                <dt>Copies</dt>
                <dd>{listing.copies_owned}</dd>
              </div>
              <div>
                <dt>Holds/copy</dt>
                <dd>{listing.holds_per_copy.toFixed(1)}</dd>
              </div>
              <div>
                <dt>Est. wait</dt>
                <dd>{weeksText(listing.est_wait_weeks)} wks</dd>
              </div>
              <div>
                <dt>7-day change</dt>
                <dd>
                  {listing.holds_delta_7d > 0 ? "+" : ""}
                  {listing.holds_delta_7d} {Math.abs(listing.holds_delta_7d) === 1 ? "hold" : "holds"}
                </dd>
              </div>
            </dl>
            <div className="spark-block">
              <p>14-day holds</p>
              <Sparkline values={listing.sparkline_14d} width={280} height={48} />
            </div>
            <p className="shortcut">{shortcut}</p>
            <div className="cities">
              <h3>Skip the line across Silicon Valley</h3>
              <ul>
                {cities.map(({ library: city, listing: row }) => {
                  const weeks = row?.est_wait_weeks ?? 0;
                  const isShort = row != null && shortest != null && weeks === shortest;
                  return (
                    <li key={city.id}>
                      <span className="city-name">{city.short_name}</span>
                      {row ? (
                        <>
                          <span className="city-track">
                            <span
                              className={`city-fill ${isShort ? "short" : ""} ${city.id === listing.library_id ? "here" : ""}`}
                              style={{ width: `${Math.max(8, (weeks / maxWait) * 100)}%` }}
                            />
                          </span>
                          <span className="city-weeks">{weeksText(weeks)} wks</span>
                        </>
                      ) : (
                        <span className="city-missing">Not on this shelf</span>
                      )}
                      {isShort ? <span className="shortest">Shortest line</span> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="due-lines">
              <span>Date due</span>
              <strong>{estReturn(shelf.last_shelved, listing.est_wait_weeks)}</strong>
            </div>
            <p className="esc-hint">Esc closes the slip. The date due is estimated from this count.</p>
          </article>
        </div>
      </div>
    </div>
  );
}
