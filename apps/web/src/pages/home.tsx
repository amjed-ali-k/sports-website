import { useEffect, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "@/components/icons";
import { SearchField } from "@/components/search-field";
import { Empty, Heading, List, LoadError, Skeleton } from "@/components/ui";
import {
  useChampions,
  useEvents,
  usePrograms,
  useSections,
  useStandings,
} from "@/hooks/use-data";
import { eventDays, formatDay, formatMonth } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Event = NonNullable<ReturnType<typeof useEvents>["data"]>[number];

/** The event people come for: the one going on, else the next, else the last. */
const pickFeatured = (events: Event[]) => {
  const inPhase = (phase: string) =>
    events
      .filter((event) => eventDays(event).phase === phase)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return inPhase("live").at(-1) ?? inPhase("upcoming")[0] ?? inPhase("over").at(-1);
};

export const HomePage = () => {
  const { t, toggle } = useLanguage();
  const navigate = useNavigate();
  const { data: events, error, mutate } = useEvents();
  const featured = events && pickFeatured(events);
  const others = events
    ?.filter((event) => event !== featured)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  useEffect(() => {
    document.title = "GPTC Perinthalmanna | Live scores";
  }, []);

  return (
    <main className="grow pb-8">
      <header className="flex h-14 items-center justify-between gap-2 pr-2 pl-4">
        <h1 className="text-[17px] font-semibold">{t.organizer}</h1>
        <button
          type="button"
          onClick={toggle}
          lang={t.language === "English" ? "en" : "ml"}
          className="hover:bg-wash h-11 rounded-lg px-3 font-semibold"
        >
          {t.language}
        </button>
      </header>

      {!events ? (
        error ? (
          <LoadError retry={() => mutate()} />
        ) : (
          <Skeleton />
        )
      ) : !featured ? (
        <Empty title={t.noEvents}>{t.noEventsHelp}</Empty>
      ) : (
        <>
          <Featured event={featured} />
          <Heading>{t.findParticipant}</Heading>
          <form
            role="search"
            className="px-4"
            onSubmit={(e) => {
              e.preventDefault();
              const search = String(new FormData(e.currentTarget).get("search")).trim();
              navigate(
                `/${featured.id}/participants?search=${encodeURIComponent(search)}`
              );
            }}
          >
            <SearchField name="search" />
          </form>
        </>
      )}

      {!!others?.length && (
        <>
          <Heading>{t.otherEvents}</Heading>
          <List>
            {others.map((event, index) => (
              <EventRow key={event.id} event={event} index={index} />
            ))}
          </List>
        </>
      )}

      {!!events?.length && (
        <div className="mt-7 px-4">
          <Link
            to="/records"
            className="group bg-wash hover:bg-line flex items-center gap-3 rounded-lg p-4"
          >
            <span className="grow">
              <span className="display block text-[25px]">{t.records}</span>
              <span className="mt-1 block text-[15px]">{t.recordsHelp}</span>
            </span>
            <Icon name="next" className={nudge} />
          </Link>
        </div>
      )}
    </main>
  );
};

const nudge =
  "transition-transform duration-200 group-hover:translate-x-1 group-active:translate-x-1.5";

const MOST_LANES = 6;

/** Events whose race was shown. Coming back to the page doesn't run it again. */
const raced = new Set<number>();

const Featured = ({ event }: { event: Event }) => {
  const { t, language } = useLanguage();
  const { standings } = useStandings(event.id);
  const { sections } = useSections();
  const { data: programs } = usePrograms(event.id);
  const { phase, today, count } = eventDays(event);

  const leader = standings?.[0];
  const hasPoints = !!leader && leader.points > 0;
  const [isFirstTime] = useState(() => !raced.has(event.id));
  useEffect(() => {
    if (hasPoints) raced.add(event.id);
  }, [hasPoints, event.id]);
  // The page wears the leader's colour. Until there is one, it stays ink.
  const colors = hasPoints
    ? leader.section
    : { base: "var(--color-ink)", text: "var(--color-paper)" };

  const summary = () => {
    if (!standings) return " ";
    if (!hasPoints) return t.noResultsShort;
    const second = standings[1];
    if (!second) return leader.section.short;
    const level = standings.filter((row) => row.points === leader.points);
    if (level.length > 1) return t.level(level.map((row) => row.section.short).join(", "));
    const ahead = leader.points - second.points;
    return phase === "over"
      ? t.won(leader.section.short, ahead)
      : t.leads(leader.section.short, second.section.short, ahead);
  };
  const done = programs?.filter((program) => program.winners.length > 0).length ?? 0;

  return (
    <section
      className={cn(
        "on-dark bg-ink relative isolate overflow-hidden px-4 pt-4 pb-5",
        hasPoints && isFirstTime && "race"
      )}
      style={{ color: colors.text }}
    >
      {hasPoints && (
        <>
          <span
            aria-hidden="true"
            className="flood"
            style={{ "--base": colors.base, "--deep": leader.section.deep } as CSSProperties}
          />
          <span aria-hidden="true" className="wave" />
        </>
      )}
      <p className="flex justify-between gap-3 text-[15px] leading-tight font-semibold">
        {phase === "live" ? (
          <>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="live-dot" />
              {t.onNow}
            </span>
            <span>{t.dayOf(today, count)}</span>
          </>
        ) : (
          <span>
            {phase === "upcoming"
              ? t.starts(formatDay(event.startDate, language))
              : t.ended(formatDay(event.endDate, language))}
          </span>
        )}
      </p>
      <h2 className="display mt-6 text-[clamp(44px,16.4vw,64px)] leading-[.95] font-extrabold break-words">
        {event.name}
      </h2>
      {/* Room for two lines, so that nothing moves when the points arrive. */}
      <p className="mt-3 min-h-[2.7em] text-[17px]">
        {summary()}
        {!!programs?.length && hasPoints && ` ${t.resultsOut(done, programs.length)}.`}
      </p>
      {hasPoints ? (
        <div aria-hidden="true" className="scoreboard bg-ink text-paper mt-5 rounded-lg p-4">
          <div className="relative flex flex-col gap-1.5">
            <span className="finish" />
            {standings.slice(0, MOST_LANES).map(({ section, points }) => (
              <div key={section.id} className="h-5 overflow-hidden">
                <div
                  className="runner lane-band"
                  style={{ "--share": Math.max(0.02, points / leader.points) } as CSSProperties}
                >
                  <span className="band" style={{ background: section.base }} />
                  <span className="display numeric absolute top-0.5 left-full flex gap-1.5 pl-2 text-[18px]">
                    {section.code}
                    <span className="count" style={{ "--points": points } as CSSProperties} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        !standings &&
        phase !== "upcoming" && (
          <div
            className="mt-5"
            style={{ height: 32 + 26 * Math.min(sections?.length ?? 4, MOST_LANES) - 6 }}
          />
        )
      )}
      <Link
        to={`/${event.id}`}
        // The bars grow into the scoreboard of the next page.
        viewTransition
        className="group bg-paper text-ink mt-5 flex min-h-13 items-center justify-center gap-1.5 rounded-lg px-4 text-[17px] font-semibold transition-transform duration-150 active:scale-[.98]"
      >
        {phase === "live" ? t.seeLive : hasPoints ? t.seeScores : t.seePrograms}
        {hasPoints && <Icon name="next" className={nudge} />}
      </Link>
    </section>
  );
};

const EventRow = ({ event, index }: { event: Event; index: number }) => {
  const { t, language } = useLanguage();
  const { data: champions } = useChampions();
  const { sectionOf } = useSections();
  // Known from before, the winner is just there.
  const [isArriving] = useState(!champions);
  const won = champions?.find((row) => row.eventId === event.id);
  const winners = won?.sectionIds.map(sectionOf);
  const month = formatMonth(event.endDate, language);
  return (
    <li>
      <Link
        to={`/${event.id}`}
        viewTransition
        className="group hover:bg-wash flex items-center gap-3.5 px-4 py-3"
      >
        <span
          className="display bg-wash relative isolate flex size-[54px] shrink-0 items-center justify-center overflow-hidden rounded text-[26px] font-extrabold"
          style={winners && { color: winners[0].text }}
        >
          {winners && (
            <span
              className={cn("absolute inset-0 -z-10", isArriving && "lay")}
              style={{ background: winners[0].base, animationDelay: `${index * 90}ms` }}
            />
          )}
          {winners?.[0].code ?? event.name.slice(0, 1)}
        </span>
        <span className="min-w-0 grow">
          <span className="block text-lg leading-tight font-semibold">
            {event.name}
          </span>
          <span className="text-muted mt-0.5 block text-sm leading-tight">
            {winners
              ? t.wonBy(winners.map((section) => section.short).join(", "), month)
              : month}
          </span>
        </span>
        <Icon name="next" className={cn("text-muted shrink-0", nudge)} />
      </Link>
    </li>
  );
};
