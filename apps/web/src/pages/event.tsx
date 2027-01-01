import { Link } from "react-router-dom";
import { FollowButton, useAlertKey } from "@/components/follow-button";
import { Icon } from "@/components/icons";
import { Lanes } from "@/components/lanes";
import { TopBar } from "@/components/layout";
import { PersonRow } from "@/components/people";
import {
  AsideLink,
  Empty,
  Flag,
  Heading,
  List,
  LoadError,
  primary,
  Skeleton,
} from "@/components/ui";
import {
  useEvent,
  useLatest,
  usePrograms,
  useRanking,
  useSections,
  useStandings,
  type Standing,
} from "@/hooks/use-data";
import { eventDays, formatDay, formatMark } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { genderLabel, programLabel, programPath } from "@/lib/labels";

/** What to say about the department at the top. */
export const useLeaderNote = () => {
  const { t } = useLanguage();
  return (standings: Standing[], isOver: boolean) => {
    const lead = standings[0].points - (standings[1]?.points ?? 0);
    if (isOver && lead > 0) return t.champion;
    return lead > 0 ? t.leadingBy(lead) : t.tiedFirst;
  };
};

export const EventPage = () => {
  const { t, language } = useLanguage();
  const { eventId, event } = useEvent();
  const { standings, error, retry } = useStandings(eventId);
  const { data: programs } = usePrograms(eventId);
  const leaderNote = useLeaderNote();
  if (!event) return null;

  const { phase, today, count } = eventDays(event);
  const done = programs?.filter((program) => program.winners.length > 0).length;
  const current = programs?.filter((program) => program.status === "on-going");
  const started = !!standings?.length && standings[0].points > 0;

  return (
    <>
      <TopBar
        title={event.name}
        action={{
          icon: "search",
          label: t.search,
          to: `/${eventId}/participants`,
        }}
      />
      <h1 className="sr-only">{t.scores}</h1>
      <div className="flex justify-between gap-3 px-4 pt-0.5 pb-3 text-[15px] leading-tight">
        <span className="font-semibold">
          {phase === "live"
            ? t.dayOf(today, count)
            : phase === "upcoming"
              ? t.starts(formatDay(event.startDate, language))
              : t.ended(formatDay(event.endDate, language))}
        </span>
        {!!programs?.length && done !== undefined && (
          <span className="text-muted text-right">
            {t.resultsOut(done, programs.length)}
          </span>
        )}
      </div>

      {!standings ? (
        error ? (
          <LoadError retry={retry} />
        ) : (
          <div aria-busy="true" className="bg-ink h-[395px]" />
        )
      ) : standings.length === 0 ? (
        <Empty title={t.noResultsShort}>{t.noSections}</Empty>
      ) : (
        <Lanes standings={standings} leaderNote={leaderNote(standings, phase === "over")} />
      )}
      {started && standings.some((row) => row.groupPoints > 0) && (
        <p className="text-muted px-4 pt-2.5 text-sm">{t.laneKey}</p>
      )}
      {!!standings?.length && !started && (
        <Empty
          title={t.beforeFirst}
          action={
            <Link to={`/${eventId}/items`} className={primary}>
              {t.seePrograms}
            </Link>
          }
        >
          {t.beforeFirstHelp}
        </Empty>
      )}

      {!!current?.length && (
        <>
          <Heading>{t.onNow}</Heading>
          <ul className="flex flex-col gap-px">
            {current.map((program) => (
              <li key={program.kind + program.id}>
                <Link
                  to={programPath(eventId, program)}
                  className="bg-wash hover:bg-line flex items-center gap-3 p-4"
                >
                  <span className="min-w-0 grow">
                    <span className="display block text-[34px] break-words">
                      {program.name}
                    </span>
                    <span className="mt-1 block text-[15px] leading-tight">
                      {programLabel(t, program)}. {t.entered(program.entered)}.
                    </span>
                  </span>
                  <Icon name="next" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {started && (
        <>
          <Latest eventId={eventId} />
          <Places standings={standings} />
          <TopScorers eventId={eventId} />
        </>
      )}
      {standings && <Alerts standings={standings} />}

      <p className="mt-7 px-4">
        <Link
          to={`/${eventId}/screen`}
          className="inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
        >
          <Icon name="screen" />
          {t.bigScreen}
        </Link>
      </p>
    </>
  );
};

const Latest = ({ eventId }: { eventId: number }) => {
  const { t } = useLanguage();
  const { sectionOf } = useSections();
  const { data, error, mutate } = useLatest(eventId);
  return (
    <>
      <Heading aside={<AsideLink to={`/${eventId}/items`}>{t.seeAll}</AsideLink>}>
        {t.latestResults}
      </Heading>
      {data ? (
        <List>
          {data.map((row) => {
            const section = sectionOf(row.sectionId);
            return (
              <PersonRow
                key={row.kind + row.id}
                to={programPath(eventId, { kind: row.kind, id: row.programId })}
                number={row.kind === "group" ? section.code : row.chestNo}
                section={section}
                name={row.kind === "group" ? section.short || row.name : row.name}
                detail={`${t[row.position]}, ${row.programName}, ${genderLabel(t, row.gender).toLowerCase()}`}
                value={`+${row.points}`}
                valueNote={formatMark(row.mark, row.markType)}
              />
            );
          })}
        </List>
      ) : error ? (
        <LoadError retry={() => mutate()} />
      ) : (
        <Skeleton />
      )}
    </>
  );
};

const Places = ({ standings }: { standings: Standing[] }) => {
  const { t } = useLanguage();
  const cell = "w-11 text-center";
  return (
    <>
      <Heading>{t.placesWon}</Heading>
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-muted text-[13px] leading-tight">
            <td />
            {[t.firstShort, t.secondShort, t.thirdShort].map((label) => (
              <th key={label} scope="col" className={`${cell} pb-1.5 font-semibold`}>
                {label}
              </th>
            ))}
            <th scope="col" className="w-14 pr-4 pb-1.5 text-center font-semibold">
              {t.total}
            </th>
          </tr>
        </thead>
        <tbody className="border-line divide-line divide-y border-y">
          {standings.map(({ section, first, second, third }) => (
            <tr key={section.id}>
              <th scope="row" className="py-2.5 pl-4 text-left font-semibold">
                <span className="flex items-center gap-2">
                  <Flag color={section.base} />
                  {section.short}
                </span>
              </th>
              {[first, second, third].map((count, i) => (
                <td
                  key={i}
                  className={`display text-[22px] ${cell} ${count ? "" : "text-muted"}`}
                >
                  {count}
                </td>
              ))}
              <td className="display pr-4 text-center text-[22px] font-extrabold">
                {first + second + third}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

const TopScorers = ({ eventId }: { eventId: number }) => {
  const { t } = useLanguage();
  const { sectionOf } = useSections();
  const { people, error, retry } = useRanking(eventId, { limit: 5 });
  const scorers = people?.filter((person) => person.points > 0);
  if (scorers?.length === 0) return null;
  return (
    <>
      <Heading
        aside={<AsideLink to={`/${eventId}/participants`}>{t.seeAll}</AsideLink>}
      >
        {t.topScorers}
      </Heading>
      {scorers ? (
        <List>
          {scorers.map((person) => {
            const section = sectionOf(person.sectionId);
            return (
              <PersonRow
                key={person.id}
                to={`/${eventId}/participants/${person.id}`}
                rank={person.rank}
                number={person.chestNo}
                section={section}
                name={person.name}
                detail={section.short}
                value={person.points}
              />
            );
          })}
        </List>
      ) : error ? (
        <LoadError retry={retry} />
      ) : (
        <Skeleton />
      )}
    </>
  );
};

const Alerts = ({ standings }: { standings: Standing[] }) => {
  const { t } = useLanguage();
  if (!useAlertKey() || standings.length === 0) return null;
  return (
    <>
      <Heading>{t.alertsTitle}</Heading>
      <p className="px-4 pb-3">{t.alertsHelp}</p>
      <List>
        {standings
          .toSorted((a, b) => a.section.name.localeCompare(b.section.name))
          .map(({ section }) => (
            <li
              key={section.id}
              className="flex flex-wrap items-center gap-2 px-4 py-2"
            >
              <Flag color={section.base} />
              <span className="grow font-semibold">{section.short}</span>
              <FollowButton subject="section" id={section.id} />
            </li>
          ))}
      </List>
    </>
  );
};
