import {
  chestNumbers,
  certificates,
  events,
  items,
  participants,
  registrations,
  results,
  sections,
} from "@sports/database";
import { and, eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { z } from "zod";
import {
  activityInsert,
  describeChanges,
  logActivity,
  logEdit,
  personName,
  programName,
} from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import { chestNoIn, giveNumbers } from "../lib/chest-numbers";
import { hasRole } from "../lib/roles";
import { orgItemIds } from "../lib/scope";
import { requireRole } from "../middleware/auth";

const statusSchema = z.enum(["registered", "participated", "not_participated"]);

const createRegistrationSchema = z.object({
  itemId: z.number(),
  participantId: z.number(),
  metaInfo: z.string().nullish(),
});

const updateRegistrationSchema = z.object({
  metaInfo: z.string().nullish(),
  status: statusSchema.optional(),
});

/** Matches a registration only if it belongs to the organization. */
const ownedBy = (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  id: number
) =>
  and(
    eq(registrations.id, id),
    inArray(registrations.itemId, orgItemIds(db, organizationId))
  );

/** The registration with what the activity log needs to name it. */
const findNamed = (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  id: number
) =>
  db
    .select({
      status: registrations.status,
      metaInfo: registrations.metaInfo,
      itemId: registrations.itemId,
      resultId: results.id,
      person: { fullName: participants.fullName, chestNo: chestNoIn(items.eventId) },
      item: { name: items.name, gender: items.gender },
    })
    .from(registrations)
    .innerJoin(participants, eq(participants.id, registrations.participantId))
    .innerJoin(items, eq(items.id, registrations.itemId))
    .leftJoin(results, eq(results.registrationId, registrations.id))
    .where(ownedBy(db, organizationId, id))
    .get();

const logUpdate = (
  c: Context<AppEnv>,
  before: NonNullable<Awaited<ReturnType<typeof findNamed>>>,
  after: typeof registrations.$inferSelect
) =>
  logEdit(c, {
    entity: "registration",
    program: { kind: "item", id: before.itemId },
    summary: `Changed ${personName(before.person)} in ${programName(before.item)}`,
    details: describeChanges(
      { status: before.status, metaInfo: before.metaInfo },
      { status: after.status, metaInfo: after.metaInfo },
      { status: "Attendance", metaInfo: "Note" }
    ),
  });

const itemColumns = { id: items.id, name: items.name };

const router = hono()
  .post("/", zodValidator(createRegistrationSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const { organizationId, role } = c.get("user");

    const [item, participant] = await Promise.all([
      db
        .select({
          eventId: items.eventId,
          name: items.name,
          gender: items.gender,
          canRegister: items.canRegister,
        })
        .from(items)
        .innerJoin(events, eq(items.eventId, events.id))
        .where(
          and(
            eq(items.id, data.itemId),
            eq(events.organizationId, organizationId)
          )
        )
        .get(),
      db
        .select({
          gender: participants.gender,
          fullName: participants.fullName,
        })
        .from(participants)
        .where(
          and(
            eq(participants.id, data.participantId),
            eq(participants.organizationId, organizationId)
          )
        )
        .get(),
    ]);
    if (!item || !participant) {
      return c.json({ error: "Item or participant not found" }, 404);
    }
    if (!item.canRegister && !hasRole(role, "controller")) {
      return c.json({ error: "Registration is closed for this item" }, 403);
    }
    if (item.gender !== "any" && item.gender !== participant.gender) {
      return c.json({ error: `This item is for ${item.gender} only` }, 400);
    }

    const existingRegistration = await db
      .select({ id: registrations.id })
      .from(registrations)
      .where(
        and(
          eq(registrations.participantId, data.participantId),
          eq(registrations.itemId, data.itemId)
        )
      )
      .get();
    if (existingRegistration) {
      return c.json(
        { error: "Participant already registered for this item" },
        400
      );
    }

    const registration = await db
      .insert(registrations)
      .values({ ...data, status: "registered" })
      .returning()
      .get();
    await giveNumbers(db, item.eventId, [data.participantId]);
    const { chestNo } = (await db
      .select({ chestNo: chestNumbers.chestNo })
      .from(chestNumbers)
      .where(
        and(
          eq(chestNumbers.eventId, item.eventId),
          eq(chestNumbers.participantId, data.participantId)
        )
      )
      .get())!;
    await logActivity(c, {
      entity: "registration",
      program: { kind: "item", id: data.itemId },
      summary: `Entered ${personName({ ...participant, chestNo })} in ${programName(item)}`,
    });
    return c.json(registration, 201);
  })
  .get("/", async (c) => {
    const db = c.get("db");
    const allRegistrations = await db
      .select({
        registration: registrations,
        participant: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
          sectionId: sections.id,
          sectionName: sections.name,
          batch: participants.batch,
        },
        item: itemColumns,
      })
      .from(registrations)
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .innerJoin(sections, eq(sections.id, participants.sectionId))
      .innerJoin(items, eq(registrations.itemId, items.id))
      .where(
        inArray(
          registrations.itemId,
          orgItemIds(db, c.get("user").organizationId)
        )
      )
      .all();
    return c.json(allRegistrations);
  })
  .get("/:id", async (c) => {
    const db = c.get("db");
    const registration = await db
      .select({
        registration: registrations,
        participant: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
        },
        item: itemColumns,
      })
      .from(registrations)
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .innerJoin(items, eq(registrations.itemId, items.id))
      .where(
        ownedBy(db, c.get("user").organizationId, toId(c.req.param("id")))
      )
      .get();
    if (!registration) return c.json({ error: "Registration not found" }, 404);
    return c.json(registration);
  })
  .put(
    "/:id",
    requireRole("manager"),
    zodValidator(updateRegistrationSchema),
    async (c) => {
      const { metaInfo, status } = c.req.valid("json");
      if (metaInfo === undefined && status === undefined) {
        return c.json({ error: "Nothing to update" }, 400);
      }
      const db = c.get("db");
      const existing = await findNamed(
        db,
        c.get("user").organizationId,
        toId(c.req.param("id"))
      );
      const registration = await db
        .update(registrations)
        .set({ metaInfo, status })
        .where(
          ownedBy(db, c.get("user").organizationId, toId(c.req.param("id")))
        )
        .returning()
        .get();
      if (!registration || !existing) {
        return c.json({ error: "Registration not found" }, 404);
      }
      await logUpdate(c, existing, registration);
      return c.json(registration);
    }
  )
  .delete("/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const registration = await findNamed(db, c.get("user").organizationId, id);
    if (!registration) return c.json({ error: "Registration not found" }, 404);
    if (registration.resultId !== null) {
      return c.json(
        { error: "This registration has a result. Delete the result first" },
        409
      );
    }

    // SQLite reuses freed ids, so a leftover certificate could later be shown
    // for somebody else's registration.
    await db.batch([
      db
        .delete(certificates)
        .where(
          and(
            eq(certificates.itemtype, "item"),
            eq(certificates.type, "participation"),
            eq(certificates.itemId, registration.itemId),
            eq(certificates.ref, id)
          )
        ),
      db.delete(registrations).where(eq(registrations.id, id)),
      activityInsert(c, {
        entity: "registration",
        program: { kind: "item", id: registration.itemId },
        summary: `Removed ${personName(registration.person)} from ${programName(registration.item)}`,
      }),
    ]);
    return c.json({ success: true });
  })
  .patch(
    "/:id/status",
    requireRole("manager"),
    zodValidator(z.object({ status: statusSchema })),
    async (c) => {
      const db = c.get("db");
      const existing = await findNamed(
        db,
        c.get("user").organizationId,
        toId(c.req.param("id"))
      );
      const registration = await db
        .update(registrations)
        .set({ status: c.req.valid("json").status })
        .where(
          ownedBy(db, c.get("user").organizationId, toId(c.req.param("id")))
        )
        .returning()
        .get();
      if (!registration || !existing) {
        return c.json({ error: "Registration not found" }, 404);
      }
      await logUpdate(c, existing, registration);
      return c.json(registration);
    }
  )
  .get("/item/:itemId", async (c) => {
    const db = c.get("db");
    const itemRegistrations = await db
      .select({
        registration: registrations,
        participant: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
          sectionId: participants.sectionId,
        },
      })
      .from(registrations)
      .innerJoin(items, eq(items.id, registrations.itemId))
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .where(
        and(
          eq(registrations.itemId, toId(c.req.param("itemId"))),
          inArray(
            registrations.itemId,
            orgItemIds(db, c.get("user").organizationId)
          )
        )
      )
      .all();
    return c.json(itemRegistrations);
  })
  .get("/participant/:participantId", async (c) => {
    const db = c.get("db");
    const participantRegistrations = await db
      .select({ registration: registrations, item: itemColumns })
      .from(registrations)
      .innerJoin(items, eq(registrations.itemId, items.id))
      .where(
        and(
          eq(registrations.participantId, toId(c.req.param("participantId"))),
          inArray(
            registrations.itemId,
            orgItemIds(db, c.get("user").organizationId)
          )
        )
      )
      .all();
    return c.json(participantRegistrations);
  });

export default router;
