import { Bib } from "@/components/bib";
import { Icon } from "@/components/icons";
import { NotFound } from "@/components/layout";
import { LoadError } from "@/components/ui";
import {
  useEvent,
  useLatest,
  usePrograms,
  useSections,
  useStandings,
} from "@/hooks/use-data";
import { eventDays } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { genderLabel } from "@/lib/labels";

/** The scores for a projector or TV at the venue. Sizes follow the screen. */
export const ScreenPage = () => {
  const { t } = useLanguage();
  const { eventId, event, isMissing, error, retry } = useEvent();
  const { standings } = useStandings(eventId);
  const { data: latest } = useLatest(eventId);
  const { data: programs } = usePrograms(eventId);
  const { sectionOf } = useSections();
  if (isMissing) return <NotFound />;
  if (!event) return error ? <LoadError retry={retry} /> : null;

  const { phase, today, count } = eventDays(event);
  const most = standings?.[0]?.points ?? 0;
  const onNow = programs?.filter((program) => program.status === "on-going") ?? [];

  return (
    <main className="bg-ink text-paper on-dark flex min-h-dvh flex-col gap-[3vh] p-[3vh] landscape:h-dvh landscape:overflow-hidden">
      <header className="flex items-end gap-[2vw]">
        <h1 className="display min-w-0 grow truncate text-[7vh] font-extrabold">
          {event.name}
        </h1>
        {phase === "live" && (
          <p className="display text-[4vh]">{t.dayOf(today, count)}</p>
        )}
        {document.fullscreenEnabled && (
          <button
            type="button"
            aria-label={t.fullScreen}
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen()
            }
            className="flex size-11 items-center justify-center rounded-lg"
          >
            <Icon name="screen" />
          </button>
        )}
      </header>

      <div className="flex min-h-0 grow flex-col gap-[3vh] landscape:flex-row">
        <ol className="divide-paper flex min-h-[50vh] flex-[2] flex-col divide-y">
          {standings?.map(({ section, points, groupPoints }) => {
            const name = (
              <span className="display absolute inset-y-0 left-0 flex w-[74cqw] items-center px-[2cqw] text-[min(9vh,8cqw)]">
                <span className="truncate">{section.short}</span>
              </span>
            );
            return (
              <li
                key={section.id}
                aria-label={t.laneLabel(section.name, points, groupPoints)}
                className="@container relative flex min-h-0 flex-1 items-center justify-end"
              >
                {name}
                {/* Covers the name with a copy in the colour that is readable on the band. */}
                <span
                  aria-hidden
                  className="lane-band absolute inset-y-0 left-0 min-w-[1.5cqw] overflow-hidden"
                  style={{
                    background: section.base,
                    color: section.text,
                    width: most ? `${(points / most) * 74}%` : 0,
                  }}
                >
                  <span
                    className="lane-band absolute inset-y-0 right-0"
                    style={{
                      background: section.deep,
                      width: points ? `${(groupPoints / points) * 100}%` : 0,
                    }}
                  />
                  {name}
                </span>
                <span className="display text-[min(15vh,13cqw)] font-extrabold">{points}</span>
              </li>
            );
          })}
        </ol>

        <div className="flex min-h-0 flex-1 flex-col gap-[3vh] overflow-hidden">
          {onNow.length > 0 && (
            <section>
              <h2 className="text-[2.6vh] font-semibold">{t.onNow}</h2>
              {onNow.slice(0, 2).map((program) => (
                <p key={program.kind + program.id} className="display mt-[1vh] text-[5vh]">
                  {program.name}{" "}
                  <span className="text-[3vh]">{genderLabel(t, program.gender)}</span>
                </p>
              ))}
            </section>
          )}
          {!!latest?.length && (
            <section className="min-h-0">
              <h2 className="text-[2.6vh] font-semibold">{t.latestResults}</h2>
              <ul className="mt-[1.5vh] flex flex-col gap-[2vh]">
                {latest.map((row) => {
                  const section = sectionOf(row.sectionId);
                  return (
                    <li key={row.kind + row.id} className="flex items-center gap-[1vw]">
                      <Bib
                        size="lg"
                        number={row.kind === "group" ? section.code : row.chestNo}
                        section={section}
                      />
                      <span className="min-w-0">
                        <span className="display block truncate text-[4vh]">
                          {row.kind === "group" ? section.short || row.name : row.name}
                        </span>
                        <span className="mt-[.5vh] block truncate text-[2.4vh] leading-tight">
                          {t[row.position]}, {row.programName}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
};
