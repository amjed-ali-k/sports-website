import type { ReactNode } from "react";
import type { Standing } from "@/hooks/use-data";
import { useLanguage } from "@/lib/i18n";

/** Below this share of the lane a name no longer fits on the band. */
const NAME_FITS = 0.42;

/** The departments as runners: whoever has the most points is furthest ahead. */
export const Lanes = ({
  standings,
  leaderNote,
}: {
  standings: Standing[];
  leaderNote: ReactNode;
}) => {
  const { t } = useLanguage();
  const [leader, ...others] = standings;
  const most = leader.points;
  const share = (part: number, whole: number) => `${whole ? (part / whole) * 100 : 0}%`;

  if (most === 0) {
    return (
      <ol className="bg-ink text-paper divide-paper divide-y">
        {standings.map(({ section }) => (
          <li key={section.id} className="flex h-17 items-center gap-4 pr-4">
            <span
              className="h-full w-4 shrink-0"
              style={{ background: section.base }}
            />
            <span className="display min-w-0 grow truncate text-[27px]">
              {section.short}
            </span>
            <span className="display text-[44px] font-extrabold">0</span>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="scoreboard bg-ink text-paper divide-paper divide-y">
      <li
        aria-label={t.laneLabel(leader.section.name, leader.points, leader.groupPoints)}
        className="relative flex h-47 flex-col justify-between p-4"
        style={{ background: leader.section.base, color: leader.section.text }}
      >
        <span
          className="lane-band absolute inset-y-0 right-0"
          style={{
            background: leader.section.deep,
            width: share(leader.groupPoints, leader.points),
          }}
        />
        <span className="relative text-[15px] leading-tight font-semibold">
          {leaderNote}
        </span>
        <span className="relative flex items-baseline gap-2">
          <span className="display min-w-0 grow text-[clamp(34px,12.8vw,50px)] break-words">
            {leader.section.short}
          </span>
          <span
            className="display numeric -mt-8 -mb-3 shrink-0 font-extrabold"
            style={{ fontSize: leader.points > 999 ? 92 : leader.points > 99 ? 112 : 132 }}
          >
            {leader.points}
          </span>
        </span>
      </li>
      {others.map(({ section, points, groupPoints }) => {
        const nameOnBand = points / most >= NAME_FITS;
        return (
          <li
            key={section.id}
            aria-label={t.laneLabel(section.name, points, groupPoints)}
            className="flex h-17 items-center"
          >
            <span
              className="lane-band relative flex h-full min-w-4 items-center"
              style={{
                background: section.base,
                color: section.text,
                // The points need their own room at the end of the lane.
                width: `calc((100% - 68px) * ${points / most})`,
              }}
            >
              <span
                className="lane-band absolute inset-y-0 right-0"
                style={{ background: section.deep, width: share(groupPoints, points) }}
              />
              {nameOnBand && (
                <span className="display relative truncate pl-4 text-[27px]">
                  {section.short}
                </span>
              )}
            </span>
            {!nameOnBand && (
              <span className="display min-w-0 grow truncate pl-3 text-[27px]">
                {section.short}
              </span>
            )}
            <span className="display shrink-0 px-3 text-[44px] font-extrabold">
              {points}
            </span>
          </li>
        );
      })}
    </ol>
  );
};
