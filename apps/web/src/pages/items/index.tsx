import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bib } from "@/components/bib";
import { Icon } from "@/components/icons";
import { TopBar } from "@/components/layout";
import { ProgramViews } from "@/components/program-views";
import {
  Chip,
  Empty,
  Heading,
  List,
  LoadError,
  MoreButton,
  Skeleton,
} from "@/components/ui";
import {
  useEvent,
  usePrograms,
  useSections,
  type Program,
  type ProgramKind,
} from "@/hooks/use-data";
import { formatDay, formatTime } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { genderLabel, programPath } from "@/lib/labels";
import { cn } from "@/lib/utils";

const FIRST_ROWS = 8;

const byName = (a: Program, b: Program) =>
  a.name.localeCompare(b.name, "en", { numeric: true });
const byStart = (a: Program, b: Program) =>
  (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9") || byName(a, b);

export const ItemsPage = () => {
  const { t } = useLanguage();
  const { eventId, event } = useEvent();
  const { data, error, mutate } = usePrograms(eventId);
  // In the address, so that going back returns to the same list.
  const [params, setParams] = useSearchParams();
  const kind: ProgramKind = params.get("type") === "group" ? "group" : "individual";
  const gender = params.get("for");
  const set = (key: string, value: string | null) =>
    setParams(
      (now) => {
        if (value) now.set(key, value);
        else now.delete(key);
        return now;
      },
      { replace: true, preventScrollReset: true }
    );
  if (!event) return null;

  const shown = data?.filter(
    (program) =>
      program.kind === kind &&
      (!gender || program.gender === gender || program.gender === "any")
  );
  const hasResult = (program: Program) => program.winners.length > 0;
  const onNow = shown?.filter((p) => p.status === "on-going").sort(byStart) ?? [];
  const rest = shown?.filter((p) => p.status !== "on-going") ?? [];
  const out = rest.filter(hasResult).sort(byName);
  const waiting = rest
    .filter((p) => !hasResult(p) && p.status === "finished")
    .sort(byName);
  const coming = rest
    .filter((p) => !hasResult(p) && p.status === "scheduled")
    .sort(byStart);

  return (
    <>
      <TopBar title={event.name} />
      <ProgramViews eventId={eventId} />
      <h1 className="sr-only">{t.programs}</h1>
      <div className="flex flex-col gap-3 px-4 pt-3">
        <div className="bg-wash flex rounded-lg">
          {(["individual", "group"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => set("type", value === "group" ? value : null)}
              className={cn(
                "min-h-11 flex-1 rounded-lg font-semibold",
                kind === value && "bg-ink text-paper"
              )}
            >
              {t[value]} {data?.filter((program) => program.kind === value).length}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip selected={!gender} onClick={() => set("for", null)}>
            {t.everyone}
          </Chip>
          <Chip selected={gender === "male"} onClick={() => set("for", "male")}>
            {t.men}
          </Chip>
          <Chip selected={gender === "female"} onClick={() => set("for", "female")}>
            {t.women}
          </Chip>
        </div>
      </div>

      {!shown ? (
        error ? (
          <LoadError retry={() => mutate()} />
        ) : (
          <div className="pt-6">
            <Skeleton rows={7} />
          </div>
        )
      ) : shown.length === 0 ? (
        <Empty title={t.noPrograms}>{t.noProgramsHelp}</Empty>
      ) : (
        <>
          {onNow.length > 0 && (
            <>
              <Heading>{t.onNow}</Heading>
              <ul className="flex flex-col gap-px">
                {onNow.map((program) => (
                  <li key={program.id}>
                    <Link
                      to={programPath(eventId, program)}
                      className="bg-wash hover:bg-line flex items-center gap-3 p-4"
                    >
                      <span className="min-w-0 grow">
                        <span className="display block text-[34px] break-words">
                          {program.name}
                        </span>
                        <span className="mt-1 block text-[15px] leading-tight">
                          {genderLabel(t, program.gender)}. {t.entered(program.entered)}.
                        </span>
                      </span>
                      <Icon name="next" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Group title={t.resultsOutTitle} programs={out} eventId={eventId} />
          <Group title={t.waitingResult} programs={waiting} eventId={eventId} />
          <Group title={t.stillToCome} programs={coming} eventId={eventId} />
        </>
      )}
    </>
  );
};

const Group = ({
  title,
  programs,
  eventId,
}: {
  title: string;
  programs: Program[];
  eventId: number;
}) => {
  const { t } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  if (programs.length === 0) return null;
  // One or two hidden rows aren't worth a button.
  const shorten = !showAll && programs.length > FIRST_ROWS + 2;
  return (
    <>
      <Heading aside={t.count(programs.length)}>{title}</Heading>
      <List>
        {(shorten ? programs.slice(0, FIRST_ROWS) : programs).map((program) => (
          <ProgramRow key={program.id} program={program} eventId={eventId} />
        ))}
      </List>
      {shorten && (
        <MoreButton onClick={() => setShowAll(true)}>
          {t.showMore(programs.length - FIRST_ROWS)}
        </MoreButton>
      )}
    </>
  );
};

const ProgramRow = ({ program, eventId }: { program: Program; eventId: number }) => {
  const { t, language } = useLanguage();
  const { sectionOf } = useSections();
  const { winners, startsAt } = program;
  const winnerName = (winner: Program["winners"][number]) =>
    program.kind === "group"
      ? sectionOf(winner.sectionId).short || winner.name
      : winner.name;
  return (
    <li>
      <Link
        to={programPath(eventId, program)}
        className="hover:bg-wash flex min-h-[66px] items-center gap-3 px-4 py-3"
      >
        <span className="min-w-0 grow">
          <span className="display block text-[25px] break-words">{program.name}</span>
          <span className="text-muted mt-1 block text-sm leading-tight">
            {genderLabel(t, program.gender)}
            {winners.length === 0 && startsAt &&
              `. ${formatDay(startsAt, language)}, ${formatTime(startsAt, language)}`}
          </span>
        </span>
        {winners.length > 0 ? (
          <>
            <span className="max-w-32 text-right leading-tight">
              <span className="text-muted block text-[13px]">
                {winners.length > 1 ? t.winners : t.winner}
              </span>
              <span className="mt-0.5 block text-[15px] font-semibold break-words">
                {winners.map(winnerName).join(", ")}
              </span>
            </span>
            {winners.slice(0, 1).map((winner) => {
              const section = sectionOf(winner.sectionId);
              return (
                <Bib
                  key={winner.name}
                  number={program.kind === "group" ? section.code : winner.chestNo}
                  section={section}
                />
              );
            })}
          </>
        ) : (
          <span className="text-muted shrink-0 text-[15px]">
            {t.entered(program.entered)}
          </span>
        )}
      </Link>
    </li>
  );
};
