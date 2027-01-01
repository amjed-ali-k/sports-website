import {
  activityLog,
  certificates,
  events,
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  participants,
  registrations,
  results,
} from "@sports/database";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  activityInsert,
  personName,
  programName,
  type ProgramKind,
} from "../lib/activity";
import {
  alertInBackground,
  queueGroupResult,
  queueIndividualResult,
  queueStarted,
} from "../lib/alerts";
import { hono, markSchema, toId, zodValidator, type AppEnv } from "../lib/api";
import { chestNoIn } from "../lib/chest-numbers";
import { hasRole } from "../lib/roles";
import { isOwnEvent } from "../lib/scope";
import { requireRole } from "../middleware/auth";

type Db = AppEnv["Variables"]["db"];

const PLACES = ["first", "second", "third"] as const;
type Place = (typeof PLACES)[number];
const PLACE_LABEL = { first: "First", second: "Second", third: "Third" };
const ATTENDANCE = ["registered", "participated", "not_participated"] as const;
type Attendance = (typeof ATTENDANCE)[number];
const ATTENDANCE_LABEL = {
  registered: "Not marked",
  participated: "Took part",
  not_participated: "Absent",
};
const STATUS_LABEL = {
  scheduled: "Scheduled",
  "on-going": "On now",
  finished: "Finished",
};
const HISTORY_SIZE = 20;
/** More names than this are only counted in the log. */
const MAX_NAMES = 15;

const sheetSchema = z.object({
  /** The `revision` of the sheet that was edited. */
  revision: z.number().int(),
  status: z.enum(["scheduled", "on-going", "finished"]).optional(),
  /** Only the entries that changed, each in full. */
  entries: z.array(
    z.object({
      id: z.number().int(),
      /** Null for groups, which have no attendance. */
      attendance: z.enum(ATTENDANCE).nullable(),
      place: z.enum(PLACES).nullable(),
      mark: markSchema,
    })
  ).refine(
    (entries) => new Set(entries.map((entry) => entry.id)).size === entries.length,
    "Duplicate entries"
  ),
});

const toKind = (value: string): ProgramKind => {
  if (value !== "item" && value !== "group-item") {
    throw new HTTPException(404, { message: "Program not found" });
  }
  return value;
};

/** What the list of programs shows of each. Needs a join, or drizzle drops the table names. */
const summaryOf = (
  table: typeof items | typeof groupItems,
  kind: ProgramKind
) => ({
  id: table.id,
  name: table.name,
  gender: table.gender,
  status: table.status,
  startsAt: table.startsAt,
  venue: table.venue,
  eventId: table.eventId,
  canRegister: table.canRegister,
  entries:
    kind === "item"
      ? sql<number>`(select count(*) from ${registrations} where ${registrations.itemId} = ${table.id})`
      : sql<number>`(select count(*) from ${groupRegistrations} where ${groupRegistrations.groupItemId} = ${table.id})`,
  places:
    kind === "item"
      ? sql<string>`(select json_group_array(${results.position}) from ${results} where ${results.itemId} = ${table.id})`
      : sql<string>`(select json_group_array(${groupResults.position}) from ${groupResults} where ${groupResults.groupItemId} = ${table.id})`,
  lastChange: sql<string | null>`(
    select json_object('admin', ${activityLog.adminName}, 'at', ${activityLog.createdAt})
    from ${activityLog}
    where ${activityLog.programKind} = ${kind} and ${activityLog.programId} = ${table.id}
    order by ${activityLog.id} desc limit 1
  )`,
});

const listPrograms = async (
  db: Db,
  { organizationId, eventIds }: AppEnv["Variables"]["user"],
  kind: ProgramKind
) => {
  const table = kind === "item" ? items : groupItems;
  const rows = await db
    .select(summaryOf(table, kind))
    .from(table)
    .innerJoin(events, eq(events.id, table.eventId))
    .where(and(eq(events.organizationId, organizationId), isOwnEvent(eventIds)))
    .all();
  return rows.map((row) => ({
    ...row,
    kind,
    places: JSON.parse(row.places) as Place[],
    lastChange: row.lastChange
      ? (JSON.parse(row.lastChange) as { admin: string; at: string })
      : null,
  }));
};

const findProgram = async (
  db: Db,
  organizationId: number,
  kind: ProgramKind,
  id: number
) => {
  const table = kind === "item" ? items : groupItems;
  const program = await db
    .select({
      id: table.id,
      name: table.name,
      gender: table.gender,
      status: table.status,
      startsAt: table.startsAt,
      venue: table.venue,
      markType: table.markType,
      eventId: table.eventId,
      eventName: events.name,
      points: {
        first: table.pointsFirst,
        second: table.pointsSecond,
        third: table.pointsThird,
      },
    })
    .from(table)
    .innerJoin(events, eq(events.id, table.eventId))
    .where(and(eq(table.id, id), eq(events.organizationId, organizationId)))
    .get();
  if (!program) throw new HTTPException(404, { message: "Program not found" });
  return program;
};

type Entry = {
  /** The registration's id. */
  id: number;
  chestNo: string | null;
  name: string;
  sectionId: number | null;
  members: string[];
  attendance: Attendance | null;
  resultId: number | null;
  place: Place | null;
  mark: number | null;
};

const listIndividuals = async (db: Db, eventId: number, itemId: number): Promise<Entry[]> => {
  const rows = await db
    .select({
      id: registrations.id,
      chestNo: chestNoIn(eventId),
      name: participants.fullName,
      sectionId: participants.sectionId,
      attendance: registrations.status,
      resultId: results.id,
      place: results.position,
      mark: results.mark,
    })
    .from(registrations)
    .innerJoin(participants, eq(participants.id, registrations.participantId))
    .leftJoin(results, eq(results.registrationId, registrations.id))
    .where(eq(registrations.itemId, itemId))
    .all();
  return rows.map((row) => ({ ...row, members: [] }));
};

const listGroups = async (
  db: Db,
  eventId: number,
  groupItemId: number
): Promise<Entry[]> => {
  const rows = await db
    .select({
      id: groupRegistrations.id,
      name: groupRegistrations.name,
      sectionId: groupRegistrations.sectionId,
      members: sql<string>`(
        select json_group_array(json_object(
          'chestNo', ${chestNoIn(eventId)},
          'fullName', ${participants.fullName},
          'sectionId', ${participants.sectionId}
        ))
        from ${participants}
        where ${participants.id} in (
          select value from json_each(${groupRegistrations.participantIds})
        )
      )`,
      resultId: groupResults.id,
      place: groupResults.position,
      mark: groupResults.mark,
    })
    .from(groupRegistrations)
    .leftJoin(
      groupResults,
      eq(groupResults.groupRegistrationId, groupRegistrations.id)
    )
    .where(eq(groupRegistrations.groupItemId, groupItemId))
    .all();
  return rows.map((row) => {
    const members = JSON.parse(row.members) as {
      chestNo: string | null;
      fullName: string;
      sectionId: number;
    }[];
    const names = members.map(personName);
    return {
      ...row,
      chestNo: null,
      name: row.name || names.slice(0, 2).join(", "),
      // Older groups were saved without one, but their members all share it.
      sectionId: row.sectionId ?? members[0]?.sectionId ?? null,
      members: names,
      attendance: null,
    };
  });
};

const listEntries = (
  db: Db,
  kind: ProgramKind,
  { id, eventId }: { id: number; eventId: number }
) => (kind === "item" ? listIndividuals(db, eventId, id) : listGroups(db, eventId, id));

const listHistory = (db: Db, kind: ProgramKind, id: number) =>
  db
    .select({
      id: activityLog.id,
      adminName: activityLog.adminName,
      summary: activityLog.summary,
      details: activityLog.details,
      createdAt: activityLog.createdAt,
    })
    .from(activityLog)
    .where(and(eq(activityLog.programKind, kind), eq(activityLog.programId, id)))
    .orderBy(desc(activityLog.id))
    .limit(HISTORY_SIZE)
    .all();

/** The latest change that an older copy of the sheet would undo. */
const lastEdit = (db: Db, kind: ProgramKind, id: number) =>
  db
    .select({ id: activityLog.id, adminName: activityLog.adminName })
    .from(activityLog)
    .where(
      and(
        eq(activityLog.programKind, kind),
        eq(activityLog.programId, id),
        inArray(activityLog.entity, ["score", "program"])
      )
    )
    .orderBy(desc(activityLog.id))
    .get();

const loadSheet = async (
  db: Db,
  organizationId: number,
  kind: ProgramKind,
  id: number
) => {
  const program = await findProgram(db, organizationId, kind, id);
  const [entries, history, edit] = await Promise.all([
    listEntries(db, kind, program),
    listHistory(db, kind, id),
    lastEdit(db, kind, id),
  ]);
  return {
    program: { ...program, kind },
    entries: entries.sort(
      (a, b) =>
        Number(a.chestNo ?? 0) - Number(b.chestNo ?? 0) ||
        a.name.localeCompare(b.name)
    ),
    history,
    revision: edit?.id ?? 0,
    editedBy: edit?.adminName ?? null,
  };
};

const showMark = (mark: number | null | undefined, type: string | null) =>
  mark == null ? "" : `, ${mark} ${type === "distance" ? "m" : "s"}`;

const nameEntry = (entry: Entry) =>
  personName({ chestNo: entry.chestNo, fullName: entry.name });

export const scoresRouter = hono()
  .get("/", async (c) => {
    const db = c.get("db");
    const user = c.get("user");
    const [individual, group] = await Promise.all([
      listPrograms(db, user, "item"),
      listPrograms(db, user, "group-item"),
    ]);
    return c.json([...individual, ...group]);
  })
  .get("/:kind/:id", async (c) =>
    c.json(
      await loadSheet(
        c.get("db"),
        c.get("user").organizationId,
        toKind(c.req.param("kind")),
        toId(c.req.param("id"))
      )
    )
  )
  .put(
    "/:kind/:id",
    requireRole("manager"),
    zodValidator(sheetSchema),
    async (c) => {
      const db = c.get("db");
      const { organizationId, role } = c.get("user");
      const kind = toKind(c.req.param("kind"));
      const id = toId(c.req.param("id"));
      const data = c.req.valid("json");
      const sheet = await loadSheet(db, organizationId, kind, id);
      const { program } = sheet;

      if (sheet.revision !== data.revision) {
        return c.json(
          {
            error: `${sheet.editedBy ?? "Somebody"} changed this program while you were editing it. Reload to see the change, then enter yours again`,
          },
          409
        );
      }

      const known = new Map(sheet.entries.map((entry) => [entry.id, entry]));
      const queries: BatchItem<"sqlite">[] = [];
      const details: string[] = [];
      const placed: { entry: Entry; place: Place }[] = [];
      const attendance = new Map<Attendance, Entry[]>();
      const resultTable = kind === "item" ? results : groupResults;

      for (const next of data.entries) {
        const entry = known.get(next.id);
        if (!entry) {
          return c.json({ error: "Somebody on this sheet is no longer entered" }, 400);
        }
        const name = nameEntry(entry);
        const mark = next.place ? (next.mark ?? null) : null;

        if (kind === "item") {
          if (next.place && next.attendance === "not_participated") {
            return c.json({ error: `${name} is marked absent but has a place` }, 400);
          }
          // Winners took part, and need that for their participation certificate.
          const status = next.place ? "participated" : next.attendance;
          if (status && status !== entry.attendance) {
            attendance.set(status, [...(attendance.get(status) ?? []), entry]);
          }
        }

        if (next.place === entry.place && mark === entry.mark) continue;
        if (next.place && !hasRole(role, "controller")) {
          return c.json({ error: "Only controllers can enter places" }, 403);
        }

        if (entry.resultId !== null && next.place !== entry.place) {
          // Prize certificates of the old place are no longer true.
          queries.push(
            db.delete(certificates).where(
              and(
                eq(certificates.itemtype, kind),
                eq(certificates.itemId, id),
                kind === "item"
                  ? and(
                      inArray(certificates.type, [...PLACES]),
                      eq(certificates.ref, entry.resultId)
                    )
                  : and(
                      eq(certificates.type, entry.place!),
                      sql`${certificates.ref} in (
                        select value from json_each((
                          select ${groupRegistrations.participantIds} from ${groupRegistrations}
                          where ${groupRegistrations.id} = ${entry.id}
                        ))
                      )`
                    )
              )
            )
          );
        }

        if (!next.place) {
          queries.push(
            db.delete(resultTable).where(eq(resultTable.id, entry.resultId!))
          );
          details.push(`${PLACE_LABEL[entry.place!]}: removed ${name}`);
          continue;
        }

        const values = {
          position: next.place,
          points: program.points[next.place],
          mark,
        };
        const shown = showMark(mark, program.markType);
        if (entry.resultId !== null) {
          queries.push(
            db
              .update(resultTable)
              .set(values)
              .where(eq(resultTable.id, entry.resultId))
          );
          const before =
            PLACE_LABEL[entry.place!] + showMark(entry.mark, program.markType);
          details.push(`${name}: ${PLACE_LABEL[next.place]}${shown}, was ${before}`);
        } else {
          queries.push(
            kind === "item"
              ? db
                  .insert(results)
                  .values({ ...values, itemId: id, registrationId: entry.id })
              : db
                  .insert(groupResults)
                  .values({ ...values, groupItemId: id, groupRegistrationId: entry.id })
          );
          details.push(`${PLACE_LABEL[next.place]}: ${name}${shown}`);
          placed.push({ entry, place: next.place });
        }
      }

      for (const [status, entries] of attendance) {
        // One JSON parameter, as D1 caps the number of bound parameters.
        const ids = JSON.stringify(entries.map((entry) => entry.id));
        queries.push(
          db
            .update(registrations)
            .set({ status })
            .where(
              sql`${registrations.id} in (select value from json_each(${ids}))`
            )
        );
        // A place already says that somebody took part.
        const others = entries.filter(
          (entry) => !placed.some((winner) => winner.entry === entry)
        );
        if (others.length > 0) {
          details.push(
            `${ATTENDANCE_LABEL[status]}: ${
              others.length > MAX_NAMES
                ? `${others.length} people`
                : others.map(nameEntry).join(", ")
            }`
          );
        }
      }

      const table = kind === "item" ? items : groupItems;
      if (data.status && data.status !== program.status) {
        queries.push(
          db.update(table).set({ status: data.status }).where(eq(table.id, id))
        );
        details.push(
          `Status: ${STATUS_LABEL[data.status]}, was ${STATUS_LABEL[program.status]}`
        );
      }

      if (queries.length > 0) {
        await db.batch([
          activityInsert(c, {
            entity: "score",
            program: { kind, id },
            summary: `Scored ${programName(program)}`,
            details,
          }),
          ...queries,
        ]);
        await alertInBackground(c, async (db) => {
          if (data.status === "on-going" && program.status !== "on-going") {
            await queueStarted(db, kind, program);
          }
          for (const { entry, place } of placed) {
            const result = { position: place, points: program.points[place] };
            await (kind === "item"
              ? queueIndividualResult(db, { ...result, registrationId: entry.id })
              : queueGroupResult(db, { ...result, groupRegistrationId: entry.id }));
          }
        });
      }
      c.set("isLogged", true);
      return c.json(await loadSheet(db, organizationId, kind, id));
    }
  );
