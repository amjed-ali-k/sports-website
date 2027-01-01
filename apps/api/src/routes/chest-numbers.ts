import { chestNumbers, events, participants } from "@sports/database";
import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import { giveNumbers } from "../lib/chest-numbers";
import { requireRole } from "../middleware/auth";
import { isInEvent } from "../publicRoutes/participants";

type Db = AppEnv["Variables"]["db"];

export const chestNoSchema = z.string().trim().min(1).max(12);

const copySchema = z.object({
  from: z.number().int(),
  /** Also for people who have another number here already. */
  replace: z.boolean(),
});

const findEvent = async (db: Db, organizationId: number, id: number) => {
  const event = await db
    .select({ id: events.id, name: events.name })
    .from(events)
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .get();
  if (!event) throw new HTTPException(404, { message: "Event not found" });
  return event;
};

/** Refuses a number that somebody else wears in the event. */
export const checkFree = async (
  db: Db,
  eventId: number,
  chestNo: string,
  participantId?: number
) => {
  const holder = await db
    .select({ id: participants.id, name: participants.fullName })
    .from(chestNumbers)
    .innerJoin(participants, eq(participants.id, chestNumbers.participantId))
    .where(and(eq(chestNumbers.eventId, eventId), eq(chestNumbers.chestNo, chestNo)))
    .get();
  if (holder && holder.id !== participantId) {
    throw new HTTPException(409, { message: `${chestNo} is the number of ${holder.name}` });
  }
};

export const chestNumbersRouter = hono()
  .put(
    "/:eventId/:participantId",
    zodValidator(z.object({ chestNo: chestNoSchema })),
    async (c) => {
      const db = c.get("db");
      const { organizationId } = c.get("user");
      const { chestNo } = c.req.valid("json");
      const participantId = toId(c.req.param("participantId"));
      const event = await findEvent(db, organizationId, toId(c.req.param("eventId")));
      const participant = await db
        .select({ name: participants.fullName })
        .from(participants)
        .where(
          and(
            eq(participants.id, participantId),
            eq(participants.organizationId, organizationId)
          )
        )
        .get();
      if (!participant) return c.json({ error: "Participant not found" }, 404);
      await checkFree(db, event.id, chestNo, participantId);

      const target = and(
        eq(chestNumbers.eventId, event.id),
        eq(chestNumbers.participantId, participantId)
      );
      const before = await db.select().from(chestNumbers).where(target).get();
      await db
        .insert(chestNumbers)
        .values({ eventId: event.id, participantId, chestNo })
        .onConflictDoUpdate({
          target: [chestNumbers.eventId, chestNumbers.participantId],
          set: { chestNo },
        });
      await logActivity(c, {
        entity: "participant",
        entityId: participantId,
        summary: `Changed the chest number of ${participant.name}`,
        details: [`${event.name}: ${chestNo}, was ${before?.chestNo ?? "none"}`],
      });
      return c.json({ chestNo });
    }
  )
  /** Gives people the numbers they have in another event. */
  .post("/:eventId/copy", requireRole("manager"), zodValidator(copySchema), async (c) => {
    const db = c.get("db");
    const { organizationId } = c.get("user");
    const { from, replace } = c.req.valid("json");
    const [target, source] = [
      await findEvent(db, organizationId, toId(c.req.param("eventId"))),
      await findEvent(db, organizationId, from),
    ];
    if (target.id === source.id) {
      return c.json({ error: "Choose another event to copy from" }, 400);
    }

    const copy = db
      .insert(chestNumbers)
      .select(
        sql`select ${target.id}, old.participant_id, old.chest_no
          from chest_numbers as old where old.event_id = ${source.id}`
      )
      .onConflictDoNothing();
    // Not those whose number is worn here by somebody the other event doesn't
    // know: they couldn't get it, and would be left without any.
    const clear = db.delete(chestNumbers).where(sql`
      event_id = ${target.id} and participant_id in (
        select old.participant_id from chest_numbers as old
        where old.event_id = ${source.id} and not exists (
          select 1 from chest_numbers as worn
          where worn.event_id = ${target.id} and worn.chest_no = old.chest_no
            and worn.participant_id not in (
              select other.participant_id from chest_numbers as other
              where other.event_id = ${source.id}
            )
        )
      )`);
    if (replace) await db.batch([clear, copy]);
    else await copy;

    const without = await db
      .select({ id: participants.id })
      .from(participants)
      .where(
        and(
          isInEvent(target.id),
          sql`${participants.id} not in (select participant_id from chest_numbers where event_id = ${target.id})`
        )
      )
      .all();
    await giveNumbers(db, target.id, without.map(({ id }) => id));

    const rows = await db.all<{ name: string; wanted: string; chestNo: string | null }>(sql`
      select person.full_name as name, old.chest_no as wanted, worn.chest_no as chestNo
      from ${chestNumbers} as old
      inner join ${participants} as person on person.id = old.participant_id
      left join ${chestNumbers} as worn
        on worn.event_id = ${target.id} and worn.participant_id = old.participant_id
      where old.event_id = ${source.id}
      order by cast(old.chest_no as integer)`);
    const different = rows.filter((row) => row.wanted !== row.chestNo);
    await logActivity(c, {
      entity: "participant",
      summary: `Copied chest numbers from ${source.name} to ${target.name}`,
      details: [
        `Same in both: ${rows.length - different.length}`,
        ...(different.length ? [`Different: ${different.length}`] : []),
      ],
    });
    return c.json({ same: rows.length - different.length, different });
  });
