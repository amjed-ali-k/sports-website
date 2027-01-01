import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./api";

export type Programs = Awaited<ReturnType<typeof apiClient.getPrograms>>;
export type Program = Programs[number];
export type Kind = Program["kind"];
export type Sheet = Awaited<ReturnType<typeof apiClient.getSheet>>;
export type Entry = Sheet["entries"][number];
export type Place = "first" | "second" | "third";
export type Status = Program["status"];

export const PLACES: Place[] = ["first", "second", "third"];
export const PLACE_LABEL = { first: "First", second: "Second", third: "Third" };
export const STATUS_LABEL = {
  scheduled: "Scheduled",
  "on-going": "On now",
  finished: "Finished",
};
const GENDER_LABEL = { male: "Men", female: "Women", any: "" };

export const programPath = ({ kind, id }: { kind: Kind; id: number }) =>
  `/${kind === "item" ? "items" : "group-items"}/${id}`;

/** "Women, group. 10:00 am, Main ground" */
export const describeProgram = (
  program: Pick<Program, "kind" | "gender" | "venue" | "startsAt">,
  withTime = true
) => {
  const who = [GENDER_LABEL[program.gender], program.kind === "group-item" && "group"]
    .filter(Boolean)
    .join(", ");
  const where = [withTime && program.startsAt && formatTime(program.startsAt), program.venue]
    .filter(Boolean)
    .join(", ");
  const text = [who, where].filter(Boolean).join(". ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** SQLite's timestamps are in UTC but don't say so. */
export const parseTimestamp = (timestamp: string) =>
  new Date(`${timestamp.replace(" ", "T")}Z`);

export const dayLabel = (date: Date) => {
  const days = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000
  );
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
};

export const formatMoment = (timestamp: string) => {
  const date = parseTimestamp(timestamp);
  return `${dayLabel(date)}, ${formatTime(date.toISOString())}`;
};

export const usePrograms = () =>
  useQuery({
    queryKey: ["programs"],
    queryFn: () => apiClient.getPrograms(),
    // Several people enter scores at the same time.
    refetchInterval: 30_000,
  });

export const useSheet = (kind: Kind, id: number) =>
  useQuery({
    queryKey: ["sheet", kind, id],
    queryFn: () => apiClient.getSheet(kind, id),
  });

/** What keeps a program from being done, if anything. */
export const needsScores = (program: Program, now = Date.now()) =>
  program.status === "finished"
    ? program.places.length === 0 && program.entries > 0
    : program.status === "on-going" ||
      (!!program.startsAt && Date.parse(program.startsAt) < now);
