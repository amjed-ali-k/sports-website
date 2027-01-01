import {
  chestNumbers,
  events,
  groupRegistrations,
  participants,
  pushFollows,
  registrations,
  sections,
} from "@sports/database";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { validator } from "hono/validator";
import { z } from "zod";
import { describeChanges, logActivity, logEdit, personName } from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import { chestNoIn, giveNumbers } from "../lib/chest-numbers";
import { checkFree, chestNoSchema } from "./chest-numbers";
import { requireRole } from "../middleware/auth";

type Db = AppEnv["Variables"]["db"];

// Forms submit "" for a blank field. Store null instead: `no` is unique, so a
// second participant with "" would otherwise be rejected.
const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);

const participantSchema = z.object({
  fullName: z.string().trim().min(1),
  sectionId: z.number(),
  batch: z.string().trim().min(1),
  gender: z.enum(["male", "female"]),
  avatar: optionalText,
  no: optionalText,
});

const newParticipantSchema = participantSchema.extend({
  /** Gives them a number in this event: `chestNo`, or the next one. */
  eventId: z.number().int().optional(),
  chestNo: optionalText.pipe(chestNoSchema.nullable()),
});

const findSection = (db: Db, id: number, organizationId: number) =>
  db
    .select({ id: sections.id })
    .from(sections)
    .where(
      and(eq(sections.id, id), eq(sections.organizationId, organizationId))
    )
    .get();

const { oldChestNo: _, ...columns } = getTableColumns(participants);

/** With the chest number in an event, if one is given. */
const withSection = (eventId?: number) => ({
  participant: {
    ...columns,
    chestNo: eventId ? chestNoIn(eventId) : sql<string | null>`null`,
  },
  section: { id: sections.id, name: sections.name },
});

// Declares the query parameter to the typed client.
const eventQuery = validator("query", (query): { eventId?: string } => ({
  eventId: query.eventId?.toString(),
}));

const router = hono()
  .post("/", zodValidator(newParticipantSchema), async (c) => {
    const { eventId, chestNo, ...data } = c.req.valid("json");
    const db = c.get("db");
    const { organizationId } = c.get("user");

    if (!(await findSection(db, data.sectionId, organizationId))) {
      return c.json({ error: "Section not found" }, 404);
    }
    if (chestNo && !eventId) {
      return c.json({ error: "Choose the event this chest number is for" }, 400);
    }
    if (eventId) {
      const event = await db
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
        .get();
      if (!event) return c.json({ error: "Event not found" }, 404);
      if (chestNo) await checkFree(db, eventId, chestNo);
    }

    const participant = await db
      .insert(participants)
      .values({ ...data, organizationId })
      .returning(columns)
      .get();
    if (eventId && chestNo) {
      await db
        .insert(chestNumbers)
        .values({ eventId, participantId: participant.id, chestNo });
    } else if (eventId) {
      await giveNumbers(db, eventId, [participant.id]);
    }
    const number = eventId
      ? await db
          .select({ chestNo: chestNoIn(eventId) })
          .from(participants)
          .where(eq(participants.id, participant.id))
          .get()
      : undefined;
    const created = { ...participant, chestNo: number?.chestNo ?? null };
    await logActivity(c, {
      entity: "participant",
      entityId: participant.id,
      summary: `Added participant ${personName(created)}`,
    });
    return c.json(created, 201);
  })
  .get("/", eventQuery, async (c) => {
    const { eventId } = c.req.valid("query");
    const allParticipants = await c
      .get("db")
      .select(withSection(eventId ? toId(eventId) : undefined))
      .from(participants)
      .innerJoin(sections, eq(participants.sectionId, sections.id))
      .where(eq(participants.organizationId, c.get("user").organizationId))
      .all();
    return c.json(allParticipants);
  })
  .get("/:id", async (c) => {
    const participant = await c
      .get("db")
      .select(withSection())
      .from(participants)
      .innerJoin(sections, eq(participants.sectionId, sections.id))
      .where(
        and(
          eq(participants.id, toId(c.req.param("id"))),
          eq(participants.organizationId, c.get("user").organizationId)
        )
      )
      .get();
    if (!participant) return c.json({ error: "Participant not found" }, 404);
    return c.json(participant);
  })
  .put("/:id", zodValidator(participantSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const data = c.req.valid("json");
    const db = c.get("db");
    const { organizationId } = c.get("user");

    if (!(await findSection(db, data.sectionId, organizationId))) {
      return c.json({ error: "Section not found" }, 404);
    }

    const isTarget = and(
      eq(participants.id, id),
      eq(participants.organizationId, organizationId)
    );
    const existing = await db.select(columns).from(participants).where(isTarget).get();
    if (!existing) return c.json({ error: "Participant not found" }, 404);

    const updatedParticipant = await db
      .update(participants)
      .set(data)
      .where(isTarget)
      .returning(columns)
      .get();
    const details = describeChanges(existing, updatedParticipant, {
      fullName: "Name",
      no: "Number",
      batch: "Batch",
      gender: "Gender",
      avatar: "Photo",
    });
    if (existing.sectionId !== updatedParticipant.sectionId) {
      details.push("Department: changed");
    }
    await logEdit(c, {
      entity: "participant",
      entityId: id,
      summary: `Edited participant ${updatedParticipant.fullName}`,
      details,
    });
    return c.json(updatedParticipant);
  })
  .delete("/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    // Group members are kept in a JSON column that no foreign key protects.
    const [individual, group] = await Promise.all([
      db.$count(registrations, eq(registrations.participantId, id)),
      db.$count(
        groupRegistrations,
        sql`exists (select 1 from json_each(${groupRegistrations.participantIds}) where value = ${id})`
      ),
    ]);
    if (individual + group > 0) {
      return c.json(
        { error: "Participant is registered for items. Remove those first" },
        409
      );
    }

    const deleted = await db
      .delete(participants)
      .where(
        and(
          eq(participants.id, id),
          eq(participants.organizationId, c.get("user").organizationId)
        )
      )
      .returning(columns)
      .get();
    if (!deleted) return c.json({ error: "Participant not found" }, 404);
    await logActivity(c, {
      entity: "participant",
      summary: `Deleted participant ${deleted.fullName}`,
    });
    // SQLite reuses freed ids, so a later participant would inherit followers.
    await db
      .delete(pushFollows)
      .where(
        and(eq(pushFollows.subject, "participant"), eq(pushFollows.subjectId, id))
      );
    return c.json({ success: true });
  });

export default router;
