import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Bib } from "@/components/bib";
import { FollowButton } from "@/components/follow-button";
import { NotFound, TopBar } from "@/components/layout";
import { PersonRow } from "@/components/people";
import { ShareDialog } from "@/components/share-dialog";
import { Empty, Heading, List, LoadError, Skeleton } from "@/components/ui";
import {
  useEvent,
  useProgram,
  useRecords,
  useSections,
  type Place,
  type ProgramDetail,
  type ProgramKind,
} from "@/hooks/use-data";
import { ApiError } from "@/lib/api";
import {
  formatDate,
  formatDay,
  formatMark,
  formatMonth,
  formatTime,
} from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { programLabel } from "@/lib/labels";

type Entry = ProgramDetail["entries"][number];
type Winner = Entry & { position: Place; points: number };

const isWinner = (entry: Entry): entry is Winner => entry.position !== null;

/** How far each place's band reaches. First is ahead, as in a race. */
const REACH: Record<Place, string> = { first: "83%", second: "78%", third: "73%" };

export const ProgramPage = ({ kind }: { kind: ProgramKind }) => {
  const { t, language } = useLanguage();
  const itemId = useParams().itemId!;
  const { eventId, event } = useEvent();
  const { data, error, mutate } = useProgram(kind, itemId);
  const { data: records } = useRecords();
  const { sectionOf } = useSections();
  const [sharing, setSharing] = useState(false);
  if (!event) return null;
  if (
    (error instanceof ApiError && error.status < 500) ||
    (data && data.program.eventId !== eventId)
  ) {
    return <NotFound />;
  }

  const back = `/${eventId}/items${kind === "group" ? "?type=group" : ""}`;
  if (!data) {
    return (
      <>
        <TopBar title={event.name} back={back} />
        {error ? <LoadError retry={() => mutate()} /> : <Skeleton />}
      </>
    );
  }

  const { program, entries } = data;
  const winners = entries.filter(isWinner);
  const others = entries.filter((entry) => !isWinner(entry));
  const absent = others.filter((entry) => entry.status === "not_participated");
  const present = others.filter((entry) => entry.status !== "not_participated");
  const best = winners[0];

  const nameOf = (entry: Entry) =>
    kind === "group"
      ? sectionOf(entry.sectionId).short || entry.name
      : entry.name;
  const note = (entry: Entry) => {
    const mark = formatMark(entry.mark, program.markType);
    const isRecord = records?.some(
      (record) =>
        record.kind === kind &&
        record.programId === program.id &&
        record.sectionId === entry.sectionId &&
        record.mark === entry.mark &&
        (kind === "group" || record.participantId === entry.members[0]?.id)
    );
    return [mark, isRecord && t.record].filter(Boolean).join(". ");
  };

  const points = [program.pointsFirst, program.pointsSecond, program.pointsThird] as const;
  const otherList = (title: string, rows: Entry[], quiet = false) =>
    rows.length > 0 && (
      <>
        <Heading aside={rows.length}>{title}</Heading>
        <List>
          {rows.map((entry) => {
            const section = sectionOf(entry.sectionId);
            return kind === "group" ? (
              <PersonRow
                key={entry.id}
                number={section.code || "-"}
                section={section}
                name={nameOf(entry)}
                detail={entry.members.map((member) => member.name).join(", ")}
              />
            ) : (
              <PersonRow
                key={entry.id}
                to={`/${eventId}/participants/${entry.members[0].id}`}
                number={entry.members[0].chestNo}
                section={section}
                name={entry.name}
                detail={section.short}
                quiet={quiet}
              />
            );
          })}
        </List>
      </>
    );

  return (
    <>
      <TopBar
        title={event.name}
        back={back}
        action={
          best && { icon: "share", label: t.shareResult, onClick: () => setSharing(true) }
        }
      />
      <div className="px-4 pt-2.5 pb-5">
        <h1 className="display text-[clamp(40px,14.3vw,56px)] leading-[.95] break-words">
          {program.name}
        </h1>
        <p className="mt-1.5 text-[17px]">
          {programLabel(t, { gender: program.gender, kind })}.{" "}
          {best ? t.resultOut : t[`status${capital(program.status)}`]}.
        </p>
        {(program.startsAt || program.venue) && (
          <p className="text-[17px]">
            {[
              program.startsAt &&
                `${formatDay(program.startsAt, language)}, ${formatTime(program.startsAt, language)}`,
              program.venue,
            ]
              .filter(Boolean)
              .join(". ")}
          </p>
        )}
        <p className="text-muted mt-1 text-[15px]">
          {(kind === "group" ? t.pointsForGroup : t.pointsFor)(...points)}
        </p>
        {!best && (
          <div className="mt-3 flex flex-wrap gap-2">
            <FollowButton
              subject={kind === "group" ? "group-item" : "item"}
              id={program.id}
            />
          </div>
        )}
      </div>

      {winners.length > 0 && (
        <ol>
          {winners.map((entry) => {
            const section = sectionOf(entry.sectionId);
            const band = (
              <span
                className="flex min-w-0 items-center gap-3.5 py-4 pr-3 pl-4"
                style={{
                  width: REACH[entry.position],
                  background: section.base,
                  color: section.text,
                }}
              >
                {kind === "individual" && (
                  <Bib number={entry.members[0].chestNo} section={section} size="lg" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm leading-tight font-semibold">
                    {t[entry.position]}
                    {note(entry) && `. ${note(entry)}`}
                  </span>
                  <span
                    className={`display mt-1 block break-words ${kind === "group" ? "text-[38px]" : "text-[28px]"}`}
                  >
                    {nameOf(entry)}
                  </span>
                  {kind === "individual" && (
                    <span className="mt-1 block text-[15px] leading-tight">
                      {section.short}
                    </span>
                  )}
                </span>
              </span>
            );
            const value = (
              <span className="display flex grow items-center justify-center text-[40px] font-extrabold">
                +{entry.points}
              </span>
            );
            const row = "on-dark bg-ink text-paper flex min-h-23 items-stretch";
            return (
              <li key={entry.id} className="border-paper border-b">
                {kind === "individual" ? (
                  <Link
                    to={`/${eventId}/participants/${entry.members[0].id}`}
                    className={row}
                  >
                    {band}
                    {value}
                  </Link>
                ) : (
                  <>
                    <div className={row}>
                      {band}
                      {value}
                    </div>
                    <ul className="grid grid-cols-4 gap-x-1 gap-y-4 px-2.5 py-4">
                      {entry.members.map((member) => (
                        <li key={member.id}>
                          <Link
                            to={`/${eventId}/participants/${member.id}`}
                            className="flex flex-col items-center gap-1.5 text-center text-sm leading-tight"
                          >
                            <Bib number={member.chestNo} section={section} size="md" />
                            <span className="max-w-full break-words">
                              {member.name}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {otherList(best ? t.alsoTookPart : t.enteredTitle, present)}
      {otherList(t.didNotTakePart, absent, true)}
      {entries.length === 0 && (
        <Empty title={t.nobodyEntered}>{t.nobodyEnteredHelp}</Empty>
      )}

      {sharing && best && (
        <ShareDialog
          onClose={() => setSharing(false)}
          card={{
            section: sectionOf(best.sectionId),
            bib:
              kind === "group"
                ? sectionOf(best.sectionId).code
                : (best.members[0].chestNo ?? "-"),
            name: nameOf(best),
            headline: `${t.cardPlace[best.position]} ${program.name}`,
            eventName: event.name,
            date: program.startsAt
              ? formatDate(program.startsAt, language)
              : formatMonth(event.endDate, language),
            organizer: t.organizer,
            footer: t.forDepartment(best.points, sectionOf(best.sectionId).short),
          }}
        />
      )}
    </>
  );
};

const capital = <T extends string>(value: T) =>
  (value[0].toUpperCase() + value.slice(1)) as Capitalize<T>;
