import {
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  participants,
  registrations,
  results,
} from "@sports/database";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { validator } from "hono/validator";
import { hono, toId } from "../lib/api";
import { chestNoIn } from "../lib/chest-numbers";

const MAX_PAGE_SIZE = 100;

// Declares the query parameters to the typed client; bad values use the defaults.
const pagination = validator(
  "query",
  (query): { page?: string; limit?: string } => ({
    page: query.page?.toString(),
    limit: query.limit?.toString(),
  })
);

const rankingQuery = validator(
  "query",
  (
    query
  ): { page?: string; limit?: string; search?: string; section?: string } => ({
    page: query.page?.toString(),
    limit: query.limit?.toString(),
    search: query.search?.toString(),
    section: query.section?.toString(),
  })
);

const positiveInt = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

/** Participants registered in the event, individually or as part of a group. */
export const isInEvent = (eventId: number) => sql`${participants.id} in (
  select ${registrations.participantId} from ${registrations}
  inner join ${items} on ${items.id} = ${registrations.itemId}
  where ${items.eventId} = ${eventId}
  union
  select member.value from ${groupRegistrations}
  inner join ${groupItems} on ${groupItems.id} = ${groupRegistrations.groupItemId},
  json_each(${groupRegistrations.participantIds}) as member
  where ${groupItems.eventId} = ${eventId}
)`;

const publicColumns = {
  name: participants.fullName,
  batch: participants.batch,
  gender: participants.gender,
  avatar: participants.avatar,
  sectionId: participants.sectionId,
};

export const participantPublicRouter = hono()
  .get("/all/:eventId", pagination, async (c) => {
    const eventId = toId(c.req.param("eventId"));
    const db = c.get("db");
    const query = c.req.valid("query");
    const page = positiveInt(query.page, 1);
    const limit = Math.min(positiveInt(query.limit, 10), MAX_PAGE_SIZE);

    const [rows, total] = await Promise.all([
      db
        .select({ id: participants.id, ...publicColumns, chestNo: chestNoIn(eventId) })
        .from(participants)
        .where(isInEvent(eventId))
        .orderBy(asc(participants.fullName), asc(participants.id))
        .limit(limit)
        .offset((page - 1) * limit)
        .all(),
      db.$count(participants, isInEvent(eventId)),
    ]);

    return c.json({ participants: rows, total, page, limit });
  })
  /** Everyone in the event by the points they won on their own, with their rank. */
  .get("/ranking/:eventId", rankingQuery, async (c) => {
    const eventId = toId(c.req.param("eventId"));
    const query = c.req.valid("query");
    const page = positiveInt(query.page, 1);
    const limit = Math.min(positiveInt(query.limit, 20), MAX_PAGE_SIZE);
    const section = positiveInt(query.section, 0);
    const search = (query.search ?? "").trim().slice(0, 80);
    const pattern = search.replace(/[\\%_]/g, "\\$&");

    const rows = await c.get("db").all<{
      id: number;
      name: string;
      chestNo: string | null;
      batch: string;
      sectionId: number;
      points: number;
      rank: number;
      total: number;
    }>(sql`
      with ranked as (
        select ${participants.id} as id, ${participants.fullName} as name,
          ${chestNoIn(eventId)} as chestNo, ${participants.batch} as batch,
          ${participants.sectionId} as sectionId, coalesce(sum(won.points), 0) as points,
          rank() over (order by coalesce(sum(won.points), 0) desc) as rank
        from ${participants}
        left join (
          select ${registrations.participantId} as participantId, ${results.points} as points
          from ${results}
          inner join ${registrations} on ${registrations.id} = ${results.registrationId}
          inner join ${items} on ${items.id} = ${registrations.itemId}
          where ${items.eventId} = ${eventId}
        ) as won on won.participantId = ${participants.id}
        where ${isInEvent(eventId)}
        group by ${participants.id}
      )
      select *, count(*) over () as total from ranked
      where (${section} = 0 or sectionId = ${section})
        and (${search} = '' or name like ${`%${pattern}%`} escape '\\' or chestNo like ${`${pattern}%`} escape '\\')
      order by chestNo = ${search} desc, rank, name, id
      limit ${limit} offset ${(page - 1) * limit}`);

    return c.json({
      participants: rows.map(({ total: _, ...row }) => row),
      total: rows[0]?.total ?? 0,
      page,
      limit,
    });
  })
  /** A participant with all they entered in an event, alone or in a group. */
  .get("/profile/:eventId/:id", async (c) => {
    const eventId = toId(c.req.param("eventId"));
    const id = toId(c.req.param("id"));
    const db = c.get("db");
    const participant = await db
      .select({ id: participants.id, ...publicColumns, chestNo: chestNoIn(eventId) })
      .from(participants)
      .where(eq(participants.id, id))
      .get();
    if (!participant) return c.json({ error: "Participant not found" }, 404);

    const [individual, group] = await Promise.all([
      db
        .select({
          itemId: items.id,
          name: items.name,
          gender: items.gender,
          markType: items.markType,
          status: registrations.status,
          position: results.position,
          points: results.points,
          mark: results.mark,
        })
        .from(registrations)
        .innerJoin(items, eq(items.id, registrations.itemId))
        .leftJoin(results, eq(results.registrationId, registrations.id))
        .where(
          and(eq(registrations.participantId, id), eq(items.eventId, eventId))
        )
        .orderBy(asc(items.id))
        .all(),
      db
        .select({
          itemId: groupItems.id,
          name: groupItems.name,
          gender: groupItems.gender,
          markType: groupItems.markType,
          position: groupResults.position,
          points: groupResults.points,
          mark: groupResults.mark,
        })
        .from(groupRegistrations)
        .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
        .leftJoin(
          groupResults,
          eq(groupResults.groupRegistrationId, groupRegistrations.id)
        )
        .where(
          and(
            eq(groupItems.eventId, eventId),
            sql`exists (select 1 from json_each(${groupRegistrations.participantIds}) where value = ${id})`
          )
        )
        .orderBy(asc(groupItems.id))
        .all(),
    ]);
    return c.json({
      participant,
      entries: [
        ...individual.map((row) => ({ kind: "individual" as const, ...row })),
        ...group.map((row) => ({
          kind: "group" as const,
          status: "registered" as const,
          ...row,
        })),
      ],
    });
  })
  .get("/single/:id", async (c) => {
    const participant = await c
      .get("db")
      .select(publicColumns)
      .from(participants)
      .where(eq(participants.id, toId(c.req.param("id"))))
      .get();

    if (!participant) {
      return c.json({ error: "Participant not found" }, 404);
    }
    return c.json(participant);
  })
  .get("/top/:eventId/:count", async (c) => {
    const eventId = toId(c.req.param("eventId"));
    const count = Math.min(toId(c.req.param("count")), MAX_PAGE_SIZE);
    const points = sql<number>`sum(${results.points})`;

    const topParticipants = await c
      .get("db")
      .select({ id: participants.id, ...publicColumns, chestNo: chestNoIn(eventId), points })
      .from(results)
      .innerJoin(registrations, eq(registrations.id, results.registrationId))
      .innerJoin(items, eq(items.id, registrations.itemId))
      .innerJoin(participants, eq(participants.id, registrations.participantId))
      .where(eq(items.eventId, eventId))
      .groupBy(participants.id)
      .orderBy(desc(points), asc(participants.fullName))
      .limit(count)
      .all();
    return c.json(topParticipants);
  })
  .get("/stats/:id/:eventId", async (c) => {
    const id = toId(c.req.param("id"));
    const eventId = toId(c.req.param("eventId"));

    const stats = await c
      .get("db")
      .select({ registrations, results })
      .from(registrations)
      .innerJoin(items, eq(items.id, registrations.itemId))
      .leftJoin(results, eq(registrations.id, results.registrationId))
      .where(
        and(eq(registrations.participantId, id), eq(items.eventId, eventId))
      )
      .all();
    return c.json(stats);
  });
