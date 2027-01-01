import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@sports/ui";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader, SectionHeading, Segments } from "@/components/page";
import { apiClient } from "@/lib/api";
import { ProtectedView } from "@/lib/auth";
import { EventSelect, useEvents } from "@/lib/events";
import {
  describeProgram,
  formatMoment,
  formatTime,
  needsScores,
  PLACE_LABEL,
  PLACES,
  programPath,
  usePrograms,
  type Program,
} from "@/lib/programs";
import { NewItemFormDialog } from "./items/new";
import { NewItemFormDialog as NewGroupItemFormDialog } from "./group-items/new";

type Tab = "score" | "next" | "done" | "all";

const byTime = (a: Program, b: Program) =>
  (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9") || a.name.localeCompare(b.name);

export default function ProgramsPage() {
  const { events, event, choose } = useEvents();
  const { data: programs, error } = usePrograms();
  const [tab, setTab] = useState<Tab>();
  const [search, setSearch] = useState("");

  const { data: stats } = useQuery({
    queryKey: ["event-stats", event?.id],
    queryFn: () => apiClient.getEventResultStats(event!.id),
    enabled: !!event,
  });
  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: () => apiClient.getSections(),
  });

  if (error) return <p role="alert">The programs could not be loaded. {error.message}</p>;
  if (!events || !programs) return <p>Loading</p>;

  const all = programs.filter(({ eventId }) => eventId === event?.id).sort(byTime);
  const toScore = all.filter((program) => needsScores(program));
  const groups = {
    score: toScore,
    next: all.filter((p) => p.status !== "finished" && !toScore.includes(p)),
    done: all.filter((p) => p.status === "finished" && !toScore.includes(p)),
    all,
  };
  const current = tab ?? (toScore.length ? "score" : "all");
  const words = search.trim().toLowerCase();
  const shown = (words ? all : groups[current]).filter(({ name }) =>
    name.toLowerCase().includes(words)
  );
  const onNow = shown.filter(({ status }) => status === "on-going");
  const waiting = shown.filter(({ status }) => status !== "on-going");

  const leader = [...(stats?.results ?? [])].sort((a, b) => b.totalPoints - a.totalPoints)[0];
  const leaderName = sections.find(({ id }) => id === leader?.sectionId)?.name;

  return (
    <>
      <PageHeader
        title={event?.name ?? "Programs"}
        actions={
          <>
            <EventSelect
              events={events}
              event={event}
              onChoose={(id) => {
                choose(id);
                setTab(undefined);
              }}
            />
            {events.length > 0 && (
              <ProtectedView requiredRole="controller">
                <NewItemFormDialog eventId={event?.id} />
                <NewGroupItemFormDialog eventId={event?.id} />
              </ProtectedView>
            )}
          </>
        }
      >
        {event
          ? `${groups.done.length} of ${all.length} results in.` +
            (leader?.totalPoints && leaderName
              ? ` ${leaderName} leads with ${leader.totalPoints} points.`
              : "")
          : "Add an event first. Its programs are listed here."}
      </PageHeader>

      {all.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Segments<Tab>
            label="Show"
            value={current}
            onChange={setTab}
            options={[
              { value: "score", label: `To score ${groups.score.length}` },
              { value: "next", label: `Coming up ${groups.next.length}` },
              { value: "done", label: `Done ${groups.done.length}` },
              { value: "all", label: "All" },
            ]}
          />
          <Input
            type="search"
            aria-label="Find a program"
            placeholder="Find a program"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 w-full sm:w-64"
          />
        </div>
      )}

      {current === "score" && !words ? (
        <>
          <ProgramList title="On now" programs={onNow} />
          <ProgramList title="Waiting for scores" programs={waiting} />
        </>
      ) : (
        <ProgramList programs={shown} />
      )}
      {shown.length === 0 && event && (
        <p className="text-muted-foreground border-t py-6">
          {words
            ? `No program is called "${search.trim()}".`
            : all.length === 0
              ? "This event has no programs yet."
              : current === "score"
                ? "Nothing is waiting for scores."
                : "No programs here."}
        </p>
      )}
    </>
  );
}

const ProgramList = ({ title, programs }: { title?: string; programs: Program[] }) =>
  programs.length > 0 && (
    <section className="mb-7">
      {title && (
        <SectionHeading title={title}>
          <span className="text-muted-foreground">{programs.length}</span>
        </SectionHeading>
      )}
      <ul className="divide-y border-y">
        {programs.map((program) => (
          <li key={program.kind + program.id}>
            <ProgramRow program={program} />
          </li>
        ))}
      </ul>
    </section>
  );

const ProgramRow = ({ program }: { program: Program }) => {
  const { entries, kind, startsAt, lastChange } = program;
  const unit = kind === "item" ? "entered" : entries === 1 ? "group" : "groups";
  return (
    <Link
      to={programPath(program)}
      className="hover:bg-muted grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[72px_minmax(0,1fr)_96px_210px_20px] sm:px-2"
    >
      <span className="text-muted-foreground hidden text-sm sm:block">
        {startsAt && formatTime(startsAt)}
      </span>
      <span className="min-w-0">
        <span className="display block text-[25px] break-words">{program.name}</span>
        <span className="text-muted-foreground mt-1 block text-sm">
          {describeProgram(program, false)}
          <span className="sm:hidden">
            {startsAt && ` ${formatTime(startsAt)}.`} {entries} {unit}
          </span>
        </span>
      </span>
      <span className="hidden text-sm sm:block">
        {entries} {unit}
      </span>
      <span className="text-right text-sm sm:text-left">
        <State program={program} />
        {lastChange && (
          <span className="text-muted-foreground block text-xs">
            {lastChange.admin}, {formatMoment(lastChange.at)}
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="text-muted-foreground hidden size-5 sm:block" />
    </Link>
  );
};

const State = ({ program }: { program: Program }) => {
  const placed = PLACES.filter((place) => program.places.includes(place));
  if (program.status === "finished" && placed.length) {
    return <span className="text-good block font-semibold">Finished</span>;
  }
  if (placed.length) {
    const names = placed.map((place) => PLACE_LABEL[place]);
    const text = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    return (
      <span className="text-waiting block font-semibold">
        {text.charAt(0) + text.slice(1).toLowerCase()} in
      </span>
    );
  }
  return needsScores(program) ? (
    <span className="text-waiting block font-semibold">No places yet</span>
  ) : (
    <span className="text-muted-foreground block">
      {program.status === "finished" ? "Finished, nobody entered" : "Scheduled"}
    </span>
  );
};
