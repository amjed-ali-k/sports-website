import {
  groupRegistrations,
  participants,
  pushFollows,
  registrations,
  sections,
} from "@sports/database";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { describeChanges, logActivity, logEdit, personName } from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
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
  chestNo: optionalText,
});

const findSection = (db: Db, id: number, organizationId: number) =>
  db
    .select({ id: sections.id })
    .from(sections)
    .where(
      and(eq(sections.id, id), eq(sections.organizationId, organizationId))
    )
    .get();

/**
 * Next free chest number: continues the section's own range, or the overall
 * range for the first participant of a section. Chest numbers are text, so they
 * are compared as numbers here ("99" sorts after "100" in SQL).
 */
const nextChestNo = async (
  db: Db,
  organizationId: number,
  sectionId: number
) => {
  const rows = await db
    .select({
      chestNo: participants.chestNo,
      sectionId: participants.sectionId,
    })
    .from(participants)
    .where(eq(participants.organizationId, organizationId))
    .all();

  const numbered = rows
    .filter((row) => /^\d+$/.test(row.chestNo ?? ""))
    .map((row) => ({ no: Number(row.chestNo), sectionId: row.sectionId }));
  const ownRange = numbered.filter((row) => row.sectionId === sectionId);
  const taken = new Set(numbered.map((row) => row.no));

  let next =
    (ownRange.length ? ownRange : numbered).reduce(
      (max, row) => Math.max(max, row.no),
      0
    ) + 1;
  while (taken.has(next)) next++;
  return next.toString();
};

const withSection = {
  participant: participants,
  section: { id: sections.id, name: sections.name },
};

const router = hono()
  .post("/", zodValidator(participantSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const { organizationId } = c.get("user");

    if (!(await findSection(db, data.sectionId, organizationId))) {
      return c.json({ error: "Section not found" }, 404);
    }

    const participant = await db
      .insert(participants)
      .values({
        ...data,
        organizationId,
        chestNo:
          data.chestNo ??
          (await nextChestNo(db, organizationId, data.sectionId)),
      })
      .returning()
      .get();
    await logActivity(c, {
      entity: "participant",
      entityId: participant.id,
      summary: `Added participant ${personName(participant)}`,
    });
    return c.json(participant, 201);
  })
  .get("/", async (c) => {
    const allParticipants = await c
      .get("db")
      .select(withSection)
      .from(participants)
      .innerJoin(sections, eq(participants.sectionId, sections.id))
      .where(eq(participants.organizationId, c.get("user").organizationId))
      .all();
    return c.json(allParticipants);
  })
  .get("/:id", async (c) => {
    const participant = await c
      .get("db")
      .select(withSection)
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
    const existing = await db.select().from(participants).where(isTarget).get();
    if (!existing) return c.json({ error: "Participant not found" }, 404);

    const updatedParticipant = await db
      .update(participants)
      .set(data)
      .where(isTarget)
      .returning()
      .get();
    const details = describeChanges(existing, updatedParticipant, {
      fullName: "Name",
      chestNo: "Chest number",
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
      summary: `Edited participant ${personName(updatedParticipant)}`,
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
      .returning()
      .get();
    if (!deleted) return c.json({ error: "Participant not found" }, 404);
    await logActivity(c, {
      entity: "participant",
      summary: `Deleted participant ${personName(deleted)}`,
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
