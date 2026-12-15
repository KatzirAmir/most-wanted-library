import type { RoomStats } from "../metrics";
import { weeksText } from "../format";

interface StatsProps {
  stats: RoomStats;
  libraryName: string;
}

export function Stats({ stats, libraryName }: StatsProps) {
  const gapSentence = stats.gap
    ? stats.gap.libbyLonger
      ? `eBook waits average ${stats.gap.ratio.toFixed(1)}× longer than Physical Books here.`
      : `Physical Book waits average ${(1 / stats.gap.ratio).toFixed(1)}× longer than eBooks here.`
    : "Not enough of both formats on this card to compare.";
  const gapFigure = stats.gap
    ? `${(stats.gap.libbyLonger ? stats.gap.ratio : 1 / stats.gap.ratio).toFixed(1)}×`
    : "—";

  return (
    <section className="section" aria-labelledby="room-heading">
      <div className="section-head">
        <div>
          <p className="index-no">03 — The reading room</p>
          <h2 id="room-heading">Four numbers from the desk</h2>
          <p className="dek">Taken from the same drawer as the shelf above, for {libraryName}.</p>
        </div>
      </div>
      <div className="stats">
        <article className="stat">
          <h3>Longest line right now</h3>
          {stats.longest ? (
            <>
              <p className="stat-figure">{weeksText(stats.longest.listing.est_wait_weeks)} wks</p>
              <p className="stat-title">{stats.longest.title.title}</p>
              <p className="stat-meta">{stats.longest.title.author}</p>
            </>
          ) : (
            <p className="stat-meta">No line to measure.</p>
          )}
        </article>
        <article className="stat">
          <h3>Fastest riser this week</h3>
          {stats.fastest ? (
            <>
              <p className="stat-figure">+{stats.fastest.listing.holds_delta_7d}</p>
              <p className="stat-title">{stats.fastest.title.title}</p>
              <p className="stat-meta">
                {stats.fastest.listing.wait_delta_weeks_7d > 0
                  ? `▲ +${weeksText(stats.fastest.listing.wait_delta_weeks_7d)}`
                  : stats.fastest.listing.wait_delta_weeks_7d < 0
                    ? `▼ -${weeksText(Math.abs(stats.fastest.listing.wait_delta_weeks_7d))}`
                    : "— 0"}{" "}
                wks on the wait
              </p>
            </>
          ) : (
            <p className="stat-meta">No climbers this week.</p>
          )}
        </article>
        <article className="stat">
          <h3>eBook vs Physical Book</h3>
          <p className="stat-figure">{gapFigure}</p>
          <p className="stat-meta">{gapSentence}</p>
        </article>
        <article className="stat">
          <h3>{stats.foughtSingle ? "Most fought-over single copy" : "Most fought-over copy"}</h3>
          {stats.fought ? (
            <>
              <p className="stat-figure">{stats.fought.listing.holds_per_copy.toFixed(1)}</p>
              <p className="stat-title">{stats.fought.title.title}</p>
              <p className="stat-meta">
                {stats.fought.listing.active_holds} holds on{" "}
                {stats.fought.listing.copies_owned === 1
                  ? "the only copy"
                  : `${stats.fought.listing.copies_owned} copies`}
              </p>
            </>
          ) : (
            <p className="stat-meta">No copy is under siege.</p>
          )}
        </article>
      </div>
    </section>
  );
}
