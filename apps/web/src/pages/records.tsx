import { Link } from "react-router-dom";
import { TopBar } from "@/components/layout";
import { Empty, Heading, List, LoadError, Skeleton } from "@/components/ui";
import { useChampions, useEvents, useRecords, useSections } from "@/hooks/use-data";
import { formatMark, formatMonth } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { programLabel, programPath } from "@/lib/labels";

export const RecordsPage = () => {
  const { t } = useLanguage();
  return (
    <main className="grow pb-8">
      <TopBar title={t.organizer} back="/" />
      <h1 className="display px-4 pt-2.5 text-[44px]">{t.records}</h1>
      <Champions />
      <Records />
    </main>
  );
};

const Champions = () => {
  const { t, language } = useLanguage();
  const { data, error, mutate } = useChampions();
  const { sectionOf } = useSections();
  return (
    <>
      <Heading>{t.championsTitle}</Heading>
      {!data ? (
        error ? (
          <LoadError retry={() => mutate()} />
        ) : (
          <Skeleton rows={3} />
        )
      ) : data.length === 0 ? (
        <p className="px-4">{t.noChampions}</p>
      ) : (
        <ul className="flex flex-col gap-px">
          {data.map((row) => {
            const winners = row.sectionIds.map(sectionOf);
            return (
              <li key={row.eventId}>
                <Link
                  to={`/${row.eventId}`}
                  className="on-dark flex items-end gap-3 px-4 py-3"
                  style={{ background: winners[0].base, color: winners[0].text }}
                >
                  <span className="min-w-0 grow">
                    <span className="block text-sm leading-tight font-semibold">
                      {row.eventName}. {formatMonth(row.endDate, language)}
                    </span>
                    <span className="display mt-1 block text-[34px] break-words">
                      {winners.map((section) => section.short).join(", ")}
                    </span>
                  </span>
                  <span className="display text-[44px] font-extrabold">{row.points}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};

const Records = () => {
  const { t } = useLanguage();
  const { data, error, mutate } = useRecords();
  const { data: events } = useEvents();
  const { sectionOf } = useSections();
  return (
    <>
      <Heading>{t.recordsTitle}</Heading>
      {!data ? (
        error ? (
          <LoadError retry={() => mutate()} />
        ) : (
          <Skeleton />
        )
      ) : data.length === 0 ? (
        <Empty title={t.noRecords}>{t.noRecordsHelp}</Empty>
      ) : (
        <List>
          {data.map((record) => (
            <li key={record.kind + record.id}>
              <Link
                to={programPath(record.eventId, {
                  kind: record.kind,
                  id: record.programId,
                })}
                className="hover:bg-wash flex items-center gap-3 px-4 py-3"
              >
                <span className="min-w-0 grow">
                  <span className="display block text-[25px] break-words">
                    {record.programName}
                  </span>
                  <span className="text-muted mt-1 block text-sm leading-tight">
                    {programLabel(t, record)}
                  </span>
                  <span className="mt-1 block text-[15px] leading-tight">
                    {[
                      record.kind === "individual" && record.name,
                      sectionOf(record.sectionId).short,
                      events?.find((event) => event.id === record.eventId)?.name,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
                <span className="display shrink-0 text-3xl font-extrabold">
                  {formatMark(record.mark, record.markType)}
                </span>
              </Link>
            </li>
          ))}
        </List>
      )}
    </>
  );
};
