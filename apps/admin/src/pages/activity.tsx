import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Button } from "@sports/ui";
import { Link } from "react-router-dom";
import { PageHeader, SectionHeading } from "@/components/page";
import { apiClient } from "@/lib/api";
import { dayLabel, formatTime, parseTimestamp, programPath } from "@/lib/programs";

const KINDS = {
  score: "Scores",
  registration: "Entries",
  program: "Programs",
  participant: "Participants",
  certificate: "Certificates",
  event: "Events",
  section: "Departments",
  admin: "Admins",
  settings: "Organization",
};

const select = "border-input h-11 rounded-lg border bg-white px-3";

export default function ActivityPage() {
  const [adminId, setAdminId] = useState("");
  const [entity, setEntity] = useState("");
  const { data: admins = [] } = useQuery({
    queryKey: ["activity-admins"],
    queryFn: () => apiClient.getActivityAdmins(),
  });
  const { data, error, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["activity", adminId, entity],
      queryFn: ({ pageParam }) =>
        apiClient.getActivity({
          ...(pageParam && { before: pageParam }),
          ...(adminId && { adminId }),
          ...(entity && { entity }),
        }),
      initialPageParam: "",
      getNextPageParam: (page) =>
        page.hasMore ? String(page.entries.at(-1)?.id) : undefined,
    });

  const days: { label: string; entries: NonNullable<typeof data>["pages"][number]["entries"] }[] = [];
  for (const entry of data?.pages.flatMap((page) => page.entries) ?? []) {
    const label = dayLabel(parseTimestamp(entry.createdAt));
    if (days.at(-1)?.label !== label) days.push({ label, entries: [] });
    days.at(-1)!.entries.push(entry);
  }

  return (
    <>
      <PageHeader title="Activity">Every change, and who made it.</PageHeader>
      <div className="mb-6 flex flex-wrap gap-2.5">
        <select
          aria-label="Admin"
          value={adminId}
          onChange={(e) => setAdminId(e.target.value)}
          className={select}
        >
          <option value="">Everyone</option>
          {admins.map(({ id, name }) => (
            <option key={`${id}-${name}`} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Kind of change"
          value={entity}
          onChange={(e) => setEntity(e.target.value)}
          className={select}
        >
          <option value="">All kinds of change</option>
          {Object.entries(KINDS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && <p role="alert">The activity could not be loaded. {error.message}</p>}
      {isPending && <p>Loading</p>}
      {data && days.length === 0 && (
        <p className="text-muted-foreground border-t py-6">
          {adminId || entity
            ? "No changes of this kind."
            : "Nothing recorded yet. Changes are listed here from now on."}
        </p>
      )}
      {days.map(({ label, entries }) => (
        <section key={label} className="mb-7">
          <SectionHeading title={label} />
          <ol className="divide-y border-y">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="grid gap-x-5 py-3 sm:grid-cols-[84px_150px_minmax(0,1fr)]"
              >
                <span className="text-muted-foreground text-sm">
                  {formatTime(parseTimestamp(entry.createdAt).toISOString())}
                </span>
                <span>
                  <span className="font-semibold">{entry.adminName}</span>{" "}
                  <span className="text-muted-foreground text-sm capitalize sm:block">
                    {entry.adminRole.replace("_", " ")}
                  </span>
                </span>
                <div className="min-w-0 break-words">
                  <p className="font-semibold">
                    {entry.programKind && entry.programId ? (
                      <Link
                        to={programPath({ kind: entry.programKind, id: entry.programId })}
                        className="hover:underline"
                      >
                        {entry.summary}
                      </Link>
                    ) : (
                      entry.summary
                    )}
                  </p>
                  {entry.details.map((line, index) => (
                    <p key={index} className="text-muted-foreground">
                      {line}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {hasNextPage && (
        <Button
          variant="secondary"
          size="lg"
          disabled={isFetchingNextPage}
          onClick={() => fetchNextPage()}
        >
          Show older changes
        </Button>
      )}
    </>
  );
}
