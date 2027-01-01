import { activityLog } from "@sports/database";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./api";

export type ProgramKind = "item" | "group-item";

type Activity = {
  entity:
    | "score"
    | "registration"
    | "program"
    | "participant"
    | "event"
    | "section"
    | "admin"
    | "settings"
    | "certificate"
    | "file";
  entityId?: number;
  program?: { kind: ProgramKind; id: number };
  summary: string;
  details?: string[];
};

/** The query that logs an activity, to run in one batch with the change itself. */
export const activityInsert = (
  c: Context<AppEnv>,
  { program, details = [], ...activity }: Activity
) => {
  const user = c.get("user");
  c.set("isLogged", true);
  return c.get("db").insert(activityLog).values({
    ...activity,
    details,
    programKind: program?.kind,
    programId: program?.id,
    organizationId: user.organizationId,
    adminId: user.id,
    adminName: user.name,
    adminRole: user.role,
  });
};

export const logActivity = async (c: Context<AppEnv>, activity: Activity) => {
  await activityInsert(c, activity);
};

/** Logs an edit, unless it left everything as it was. */
export const logEdit = async (
  c: Context<AppEnv>,
  activity: Activity & { details: string[] }
) => {
  if (activity.details.length) await logActivity(c, activity);
  else c.set("isLogged", true);
};

const show = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? "none"
    : typeof value === "object"
      ? "changed"
      : String(value);

/** One line for each labelled field that differs, as "Venue: Main ground, was Hall". */
export const describeChanges = <T extends object>(
  before: T,
  after: T,
  labels: { [K in keyof T]?: string }
) =>
  (Object.entries(labels) as [keyof T, string][])
    .filter(
      ([key]) =>
        JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)
    )
    .map(([key, label]) =>
      typeof (after[key] ?? before[key]) === "object"
        ? `${label}: changed`
        : `${label}: ${show(after[key])}, was ${show(before[key])}`
    );

const GENDER = { male: ", men", female: ", women", any: "" };

export const programName = (program: {
  name: string;
  gender: keyof typeof GENDER;
}) => program.name + GENDER[program.gender];

export const personName = (person: { chestNo: string | null; fullName: string }) =>
  [person.chestNo, person.fullName].filter(Boolean).join(" ");

const VERB: Record<string, string> = {
  POST: "Added to",
  PUT: "Changed",
  PATCH: "Changed",
  DELETE: "Deleted from",
};

/** Logs changes whose route doesn't say more about them, so that none is missed. */
export const activityMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  const verb = VERB[c.req.method];
  if (!verb || !c.res.ok || c.get("isLogged") || !c.get("user")) return;
  const [, , area] = c.req.path.split("/");
  await logActivity(c, {
    entity: area as Activity["entity"],
    summary: `${verb} ${area}`,
  });
});
