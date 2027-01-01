import { useEffect } from "react";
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
            {others.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </List>
        </>
      )}

      {!!events?.length && (
        <div className="mt-7 px-4">
          <Link
            to="/records"
            className="bg-wash hover:bg-line flex items-center gap-3 rounded-lg p-4"
          >
            <span className="grow">
              <span className="display block text-[25px]">{t.records}</span>
              <span className="mt-1 block text-[15px]">{t.recordsHelp}</span>
            </span>
            <Icon name="next" />
          </Link>
        </div>
      )}
    </main>
  );
};

const Featured = ({ event }: { event: Event }) => {
  const { t, language } = useLanguage();
  const { standings } = useStandings(event.id);
  const { data: programs } = usePrograms(event.id);
  const { phase, today, count } = eventDays(event);

  const leader = standings?.[0];
  const hasPoints = !!leader && leader.points > 0;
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
    return level.length > 1
      ? t.level(level.map((row) => row.section.short).join(", "))
      : t.leads(leader.section.short, second.section.short, leader.points - second.points);
  };
  const done = programs?.filter((program) => program.winners.length > 0).length ?? 0;

  return (
    <section
      className="on-dark px-4 pt-4 pb-5"
      style={{ background: colors.base, color: colors.text }}
    >
      <p className="flex justify-between gap-3 text-[15px] leading-tight font-semibold">
        {phase === "live" ? (
          <>
            <span>{t.onNow}</span>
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
      <p className="mt-3 text-[17px]">
        {summary()}
        {!!programs?.length && hasPoints && ` ${t.resultsOut(done, programs.length)}.`}
      </p>
      {hasPoints && (
        <div aria-hidden="true" className="bg-ink mt-6 flex flex-col gap-1 rounded-lg p-4">
          {standings.slice(0, 6).map(({ section, points }) => (
            <span
              key={section.id}
              className="lane-band block h-3"
              style={{
                background: section.base,
                width: `${Math.max(2, (points / leader.points) * 100)}%`,
              }}
            />
          ))}
        </div>
      )}
      <Link
        to={`/${event.id}`}
        className="bg-paper text-ink mt-6 flex min-h-13 items-center justify-center rounded-lg px-4 text-[17px] font-semibold"
      >
        {phase === "live" ? t.seeLive : hasPoints ? t.seeScores : t.seePrograms}
      </Link>
    </section>
  );
};

const EventRow = ({ event }: { event: Event }) => {
  const { t, language } = useLanguage();
  const { data: champions } = useChampions();
  const { sectionOf } = useSections();
  const won = champions?.find((row) => row.eventId === event.id);
  const winners = won?.sectionIds.map(sectionOf);
  const month = formatMonth(event.endDate, language);
  return (
    <li>
      <Link
        to={`/${event.id}`}
        className="hover:bg-wash flex items-center gap-3.5 px-4 py-3"
      >
        <span
          className="display bg-wash flex size-[54px] shrink-0 items-center justify-center rounded text-[26px] font-extrabold"
          style={winners && { background: winners[0].base, color: winners[0].text }}
        >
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
        <Icon name="next" className="text-muted shrink-0" />
      </Link>
    </li>
  );
};
