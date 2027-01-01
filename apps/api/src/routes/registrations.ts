import {
  certificates,
  events,
  items,
  participants,
  registrations,
  results,
  sections,
} from "@sports/database";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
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

const itemColumns = { id: items.id, name: items.name };

const router = hono()
  .post("/", zodValidator(createRegistrationSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const { organizationId, role } = c.get("user");

    const [item, participant] = await Promise.all([
      db
        .select({ gender: items.gender, canRegister: items.canRegister })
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
        .select({ gender: participants.gender })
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
          chestNo: participants.chestNo,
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
          chestNo: participants.chestNo,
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
      const registration = await db
        .update(registrations)
        .set({ metaInfo, status })
        .where(
          ownedBy(db, c.get("user").organizationId, toId(c.req.param("id")))
        )
        .returning()
        .get();
      if (!registration) {
        return c.json({ error: "Registration not found" }, 404);
      }
      return c.json(registration);
    }
  )
  .delete("/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const registration = await db
      .select({ itemId: registrations.itemId, resultId: results.id })
      .from(registrations)
      .leftJoin(results, eq(results.registrationId, registrations.id))
      .where(ownedBy(db, c.get("user").organizationId, id))
      .get();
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
    ]);
    return c.json({ success: true });
  })
  .patch(
    "/:id/status",
    requireRole("manager"),
    zodValidator(z.object({ status: statusSchema })),
    async (c) => {
      const db = c.get("db");
      const registration = await db
        .update(registrations)
        .set({ status: c.req.valid("json").status })
        .where(
          ownedBy(db, c.get("user").organizationId, toId(c.req.param("id")))
        )
        .returning()
        .get();
      if (!registration) {
        return c.json({ error: "Registration not found" }, 404);
      }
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
          chestNo: participants.chestNo,
          sectionId: participants.sectionId,
        },
      })
      .from(registrations)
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
