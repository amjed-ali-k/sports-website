import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Input, useToast } from "@sports/ui";
import { X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { EntrantName, EntrantPicker } from "@/components/entrant-picker";
import { SectionHeading, Segments } from "@/components/page";
import { apiClient } from "@/lib/api";
import { useRole } from "@/lib/auth";
import { formatMark } from "@/lib/mark";
import {
  formatMoment,
  PLACE_LABEL,
  PLACES,
  STATUS_LABEL,
  useSheet,
  type Entry,
  type Kind,
  type Place,
  type Sheet,
  type Status,
} from "@/lib/programs";
import { useDraft } from "./use-draft";

/** With fewer entries than this, looking is quicker than searching. */
const SEARCH_FROM = 12;

const focusSoon = (id: string) =>
  setTimeout(() => document.getElementById(id)?.focus(), 0);

export const ScoresPage = ({ kind }: { kind: Kind }) => {
  const id = Number(useParams().itemId);
  const { data } = useSheet(kind, id);
  return data ? <ScoreSheet key={`${kind}-${id}`} kind={kind} sheet={data} /> : null;
};

const ScoreSheet = ({ kind, sheet }: { kind: Kind; sheet: Sheet }) => {
  const { program, entries, history } = sheet;
  const isGroup = kind === "group-item";
  const canPlace = useRole("controller");
  const canMark = useRole("manager");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const draft = useDraft(kind, sheet);
  const { rows, changeCount } = draft;
  const [tieAt, setTieAt] = useState<Place | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!changeCount) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changeCount]);

  const save = useMutation({
    mutationFn: (finish: boolean) =>
      apiClient.saveSheet(kind, program.id, draft.toRequest(finish)),
    onSuccess: (saved) => {
      draft.clear();
      queryClient.setQueryData(["sheet", kind, program.id], saved);
      // Certificates, reports and lists are made from the same data.
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] !== "sheet",
      });
      toast({
        title: saved.program.status === "finished" ? "Saved and finished" : "Saved",
        description: "The public site shows it now.",
      });
    },
    onError: (error) => {
      // The sheet then says who was faster, see `isOutdated`.
      if ((error as { status?: number }).status === 409) {
        queryClient.invalidateQueries({ queryKey: ["sheet", kind, program.id] });
        window.scrollTo({ top: 0 });
        return;
      }
      toast({ title: "Not saved", description: error.message, variant: "destructive" });
    },
  });

  const unplaced = rows.filter((row) => !row.place).map((row) => row.entry);

  const place = (entry: Entry, at: Place) => {
    draft.change([
      [entry, { place: at, ...(!isGroup && { attendance: "participated" as const }) }],
    ]);
    setTieAt(null);
    const next = PLACES.find(
      (other) => other !== at && !rows.some((row) => row.place === other)
    );
    if (program.markType) focusSoon(`mark-${entry.id}`);
    else if (next) focusSoon(`pick-${next}`);
  };

  const unmarked = rows.filter((row) => row.attendance === "registered");
  const words = search.trim().toLowerCase();
  const listed = rows.filter(
    ({ entry }) =>
      entry.chestNo?.startsWith(words) ||
      [entry.name, ...entry.members].some((name) => name.toLowerCase().includes(words))
  );

  return (
    <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_270px]">
      <div className="min-w-0">
        {draft.isOutdated && (
          <div role="alert" className="border-waiting mb-6 rounded-lg border-2 p-4">
            <p className="font-semibold">
              {sheet.editedBy} changed this program while you were entering scores.
            </p>
            <p>Your changes can't be saved on top. Load the latest scores, then enter yours again.</p>
            <Button className="mt-3" onClick={draft.clear}>
              Load the latest scores
            </Button>
          </div>
        )}

        {entries.length === 0 ? (
          <p className="border-y py-6">
            Nobody is entered yet.{" "}
            <Link to="registrations" className="font-semibold underline">
              Add entries
            </Link>{" "}
            to score this program.
          </p>
        ) : (
          <>
            <section aria-label="Places">
              <SectionHeading title="Places" />
              <div className="divide-y border-y">
                {PLACES.map((at) => {
                  const winners = rows.filter((row) => row.place === at);
                  const points = program.points[at];
                  return (
                    <div
                      key={at}
                      className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[92px_minmax(0,1fr)]"
                    >
                      <div className="flex items-baseline justify-between sm:block sm:pt-1.5">
                        <h3 className="display text-2xl">{PLACE_LABEL[at]}</h3>
                        <p className="text-muted-foreground text-sm">
                          {points} {points === 1 ? "point" : "points"}
                        </p>
                      </div>
                      <div className="flex min-w-0 flex-col gap-3">
                        {winners.map((row) => (
                          <div
                            key={row.entry.id}
                            className="flex flex-wrap items-center gap-x-2 gap-y-2"
                          >
                            <div className="flex min-w-40 grow basis-0 items-center gap-3">
                              <EntrantName entry={row.entry} large />
                            </div>
                            {program.markType && !canPlace && (
                              <span className="px-3 font-semibold">
                                {formatMark(row.entry.mark, program.markType)}
                              </span>
                            )}
                            {program.markType && canPlace && (
                              <div>
                                <Input
                                  id={`mark-${row.entry.id}`}
                                  aria-label={`${program.markType === "time" ? "Time" : "Distance"} of ${row.entry.name}`}
                                  aria-invalid={row.isInvalid}
                                  placeholder={program.markType === "time" ? "Time" : "Metres"}
                                  inputMode={program.markType === "time" ? "text" : "decimal"}
                                  autoComplete="off"
                                  value={row.mark}
                                  onChange={(e) =>
                                    draft.change([[row.entry, { mark: e.target.value }]])
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key !== "Enter") return;
                                    const next = PLACES.find(
                                      (other) => !rows.some((r) => r.place === other)
                                    );
                                    if (next) focusSoon(`pick-${next}`);
                                  }}
                                  className="aria-invalid:border-destructive aria-invalid:border-2 h-11 w-26"
                                />
                              </div>
                            )}
                            {canMark && (
                              <Button
                                variant="ghost"
                                aria-label={`Remove ${row.entry.name} from ${PLACE_LABEL[at].toLowerCase()} place`}
                                onClick={() => {
                                  draft.change([[row.entry, { place: null, mark: "" }]]);
                                  focusSoon(`pick-${at}`);
                                }}
                                className="size-11 p-0"
                              >
                                <X aria-hidden className="size-5" />
                              </Button>
                            )}
                            {row.isInvalid && (
                              <p className="text-destructive w-full text-sm font-semibold">
                                {program.markType === "time"
                                  ? "Enter seconds, as 11.2, or minutes and seconds, as 1:52.3"
                                  : "Enter metres, as 6.42"}
                              </p>
                            )}
                          </div>
                        ))}
                        {canPlace && (winners.length === 0 || tieAt === at) && (
                          <EntrantPicker
                            id={`pick-${at}`}
                            label={`${PLACE_LABEL[at]} place`}
                            entries={unplaced}
                            isGroup={isGroup}
                            onPick={(entry) => place(entry, at)}
                          />
                        )}
                        {canPlace && winners.length > 0 && tieAt !== at && unplaced.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTieAt(at);
                              focusSoon(`pick-${at}`);
                            }}
                            className="text-muted-foreground self-start py-1 text-sm font-semibold hover:underline"
                          >
                            Add a tie
                          </button>
                        )}
                        {!canPlace && winners.length === 0 && (
                          <p className="text-muted-foreground py-2">Not entered yet</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {!canPlace && (
                <p className="text-muted-foreground mt-2 text-sm">
                  Controllers enter the places.
                </p>
              )}
            </section>

            <section aria-label={isGroup ? "Groups" : "Attendance"} className="mt-8">
              <SectionHeading title={isGroup ? "Groups" : "Attendance"}>
                {!isGroup && (
                  <span className="text-muted-foreground">
                    {rows.length - unmarked.length} of {rows.length} marked
                  </span>
                )}
                {!isGroup && canMark && unmarked.length > 0 && (
                  <Button
                    variant="secondary"
                    className="ml-auto h-11"
                    onClick={() =>
                      draft.change(
                        unmarked.map(({ entry }) => [entry, { attendance: "participated" }])
                      )
                    }
                  >
                    Mark the rest as took part
                  </Button>
                )}
              </SectionHeading>
              {rows.length > SEARCH_FROM && (
                <Input
                  type="search"
                  aria-label="Find in this list"
                  placeholder="Chest number or name"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="mb-3 h-11"
                />
              )}
              <ul className="divide-y border-y">
                {listed.map(({ entry, place, attendance }) => (
                  <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                    <div className="flex min-w-44 grow basis-0 items-center gap-3">
                      <EntrantName entry={entry} />
                    </div>
                    {place ? (
                      <span className="px-3 font-semibold">{PLACE_LABEL[place]}</span>
                    ) : (
                      attendance &&
                      (canMark ? (
                        <Attendance
                          name={entry.name}
                          value={attendance}
                          onChange={(value) => draft.change([[entry, { attendance: value }]])}
                        />
                      ) : (
                        <span className="text-muted-foreground px-3">
                          {ATTENDANCE_LABEL[attendance]}
                        </span>
                      ))
                    )}
                  </li>
                ))}
              </ul>
              {listed.length === 0 && (
                <p className="text-muted-foreground py-4">
                  Nobody here matches "{search.trim()}".
                </p>
              )}
            </section>
          </>
        )}
      </div>

      <aside className="min-w-0">
        {canMark && (
          <section className="mb-8">
            <SectionHeading title="Status" />
            <Segments<Status>
              label="Status"
              value={draft.status}
              onChange={draft.setStatus}
              options={(["scheduled", "on-going", "finished"] as const).map((value) => ({
                value,
                label: STATUS_LABEL[value],
              }))}
            />
          </section>
        )}
        <section>
          <SectionHeading title="Changes" />
          {history.length === 0 ? (
            <p className="text-muted-foreground border-t py-3">
              Nothing recorded yet. From now on every change is listed here with the name of
              who made it.
            </p>
          ) : (
            <ol className="divide-y border-y">
              {history.map((change) => (
                <li key={change.id} className="py-2.5 text-sm">
                  <p className="font-semibold">{change.adminName}</p>
                  {(change.details.length ? change.details : [change.summary]).map(
                    (line, index) => (
                      <p key={index} className="break-words">
                        {line}
                      </p>
                    )
                  )}
                  <p className="text-muted-foreground text-xs">
                    {formatMoment(change.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </aside>

      {canMark && changeCount > 0 && (
        <div className="sticky bottom-0 -mx-4 border-t bg-white px-4 py-3 lg:-mx-8 lg:px-8 xl:col-span-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-56 grow basis-0">
              <p className="font-semibold">
                {changeCount} {changeCount === 1 ? "change" : "changes"} not saved
              </p>
              {!isGroup && unmarked.length > 0 && draft.status !== "scheduled" && (
                <p className="text-muted-foreground text-sm">
                  {unmarked.length} not marked. They get no participation certificate.
                </p>
              )}
            </div>
            <Button variant="ghost" size="lg" disabled={save.isPending} onClick={draft.clear}>
              Undo all
            </Button>
            <Button
              variant={draft.status === "finished" ? "default" : "outline"}
              size="lg"
              className="grow sm:grow-0"
              disabled={save.isPending || draft.hasInvalid || draft.isOutdated}
              onClick={() => save.mutate(false)}
            >
              {save.isPending ? "Saving" : "Save"}
            </Button>
            {draft.status !== "finished" && (
              <Button
                size="lg"
                className="grow sm:grow-0"
                disabled={save.isPending || draft.hasInvalid || draft.isOutdated}
                onClick={() => save.mutate(true)}
              >
                Save and finish
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const ATTENDANCE_LABEL = {
  registered: "Not marked",
  participated: "Took part",
  not_participated: "Absent",
};

const Attendance = ({
  name,
  value,
  onChange,
}: {
  name: string;
  value: NonNullable<Entry["attendance"]>;
  onChange: (value: NonNullable<Entry["attendance"]>) => void;
}) => (
  <div role="group" aria-label={`Attendance of ${name}`} className="bg-muted flex rounded-lg p-1">
    {(["participated", "not_participated"] as const).map((option) => (
      <button
        key={option}
        type="button"
        aria-pressed={value === option}
        // Pressing it again takes the mark away.
        onClick={() => onChange(value === option ? "registered" : option)}
        className={`min-h-10 rounded-md px-3 text-sm font-semibold aria-pressed:text-white ${option === "participated" ? "aria-pressed:bg-good" : "aria-pressed:bg-foreground"}`}
      >
        {ATTENDANCE_LABEL[option]}
      </button>
    ))}
  </div>
);
