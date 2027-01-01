import { useState } from "react";
import { Link } from "react-router-dom";
import { FollowButton } from "@/components/follow-button";
import { Icon } from "@/components/icons";
import { TopBar } from "@/components/layout";
import { ProgramViews } from "@/components/program-views";
import { Empty, Heading, List, LoadError, Skeleton } from "@/components/ui";
import { useEvent, usePrograms, type Program } from "@/hooks/use-data";
import { dayKey, eventDayKeys, formatDay, formatTime } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { genderLabel, programPath } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Timed = Program & { startsAt: string };

const isTimed = (program: Program): program is Timed => !!program.startsAt;
const isMorning = ({ startsAt }: Timed) =>
  Number(
    new Date(startsAt).toLocaleString("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
    })
  ) < 12;

export const SchedulePage = () => {
  const { t, language } = useLanguage();
  const { eventId, event } = useEvent();
  const { data, error, mutate } = usePrograms(eventId);
  const [chosen, setChosen] = useState<string>();
  if (!event) return null;

  const timed = data
    ?.filter(isTimed)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const untimed = data?.filter(
    (program) => !isTimed(program) && program.winners.length === 0
  );

  // A program moved outside the event's dates still needs a day to be found on.
  const days = [
    ...new Set([...eventDayKeys(event), ...(timed ?? []).map((p) => dayKey(p.startsAt))]),
  ].sort();
  const today = dayKey(new Date());
  const firstWithPrograms = timed?.[0] && dayKey(timed[0].startsAt);
  const day =
    chosen ?? (days.includes(today) ? today : (firstWithPrograms ?? days[0]));
  const ofDay = timed?.filter((program) => dayKey(program.startsAt) === day) ?? [];

  return (
    <>
      <TopBar title={event.name} />
      <ProgramViews eventId={eventId} />
      <h1 className="sr-only">{t.schedule}</h1>
      {!timed ? (
        error ? (
          <LoadError retry={() => mutate()} />
        ) : (
          <Skeleton />
        )
      ) : timed.length === 0 ? (
        <Empty title={t.noTimes}>{t.noTimesHelp}</Empty>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1">
            {days.map((value, i) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === day}
                onClick={() => setChosen(value)}
                className={cn(
                  "flex min-h-15 min-w-26 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2",
                  value === day ? "bg-ink text-paper" : "bg-wash hover:bg-line"
                )}
              >
                <span className="display text-2xl">{t.dayLabel(i + 1)}</span>
                <span className="text-[13px] leading-tight">
                  {formatDay(value, language)}
                </span>
              </button>
            ))}
          </div>
          {ofDay.length === 0 && <Empty title={t.noTimes} />}
          <Slots
            title={t.morning}
            programs={ofDay.filter(isMorning)}
            eventId={eventId}
          />
          <Slots
            title={t.afternoon}
            programs={ofDay.filter((program) => !isMorning(program))}
            eventId={eventId}
          />
          {!!untimed?.length && (
            <Slots title={t.timeNotSet} programs={untimed} eventId={eventId} />
          )}
        </>
      )}
    </>
  );
};

const Slots = ({
  title,
  programs,
  eventId,
}: {
  title: string;
  programs: Program[];
  eventId: number;
}) => {
  const { t } = useLanguage();
  if (programs.length === 0) return null;
  return (
    <>
      <Heading>{title}</Heading>
      <List>
        {programs.map((program) => (
          <Slot key={program.kind + program.id} program={program} eventId={eventId} />
        ))}
      </List>
      <span className="sr-only">{t.count(programs.length)}</span>
    </>
  );
};

const Slot = ({ program, eventId }: { program: Program; eventId: number }) => {
  const { t, language } = useLanguage();
  const { startsAt, venue, status, kind, winners } = program;
  const isOnNow = status === "on-going";
  const isAhead =
    status === "scheduled" &&
    winners.length === 0 &&
    !!startsAt &&
    Date.parse(startsAt) > Date.now();
  // "10:30 AM" as the time over its half of the day.
  const [clock, half] = startsAt ? formatTime(startsAt, "en").split(/\s+/) : [];
  return (
    <li
      className={cn(
        "flex flex-wrap items-start gap-x-2.5 px-4 py-3",
        isOnNow && "bg-wash"
      )}
    >
      <Link
        to={programPath(eventId, program)}
        aria-label={`${startsAt ? `${formatTime(startsAt, language)}, ` : ""}${program.name}, ${genderLabel(t, program.gender)}`}
        className="flex min-w-0 grow basis-[190px] gap-2.5"
      >
        {startsAt && (
          <span className="w-15 shrink-0">
            <span className="display block text-[25px]">{clock}</span>
            <span className="text-muted text-[13px]">{half}</span>
          </span>
        )}
        <span className="min-w-0">
          <span className="display block text-[25px] break-words">{program.name}</span>
          <span className={cn("mt-1 block text-sm leading-tight", !isOnNow && "text-muted")}>
            {genderLabel(t, program.gender)}
            {kind === "group" && `, ${t.group.toLowerCase()}`}
          </span>
          {venue && (
            <span
              className={cn(
                "mt-1 flex items-center gap-1 text-sm leading-tight",
                !isOnNow && "text-muted"
              )}
            >
              <Icon name="pin" size={18} className="-ml-0.5 shrink-0" />
              {venue}
            </span>
          )}
        </span>
      </Link>
      {isAhead ? (
        <FollowButton
          subject={kind === "group" ? "group-item" : "item"}
          id={program.id}
          labels={[t.remind, t.reminding]}
        />
      ) : (
        <span className="max-w-28 pt-1 text-right text-[15px] leading-tight font-semibold">
          {isOnNow
            ? t.onNow
            : winners.length > 0
              ? t.resultOut
              : status === "finished"
                ? t.statusFinished
                : null}
        </span>
      )}
    </li>
  );
};
