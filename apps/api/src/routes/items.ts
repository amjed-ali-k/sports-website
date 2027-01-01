import { z } from "zod";
import {
  certificates,
  events,
  items,
  registrations,
  results,
} from "@sports/database";
import { and, eq } from "drizzle-orm";
import {
  hono,
  programDetailsSchema,
  toId,
  zodValidator,
  type AppEnv,
} from "../lib/api";
import { alertInBackground, queueStarted } from "../lib/alerts";
import { requireRole } from "../middleware/auth";

const createItemSchema = z.object({
  name: z.string().min(1),
  pointsFirst: z.number().min(0),
  pointsSecond: z.number().min(0),
  maxParticipants: z.number().min(1).optional().default(1),
  eventId: z.number(),
  gender: z.enum(["male", "female", "any"]),
  pointsThird: z.number().min(0),
  iconName: z.string().nullish(),
  ...programDetailsSchema.shape,
});

const updateItemSchema = z.object({
  name: z.string().min(1).optional(),
  eventId: z.number().optional(),
  maxParticipants: z.number().min(1).optional().nullable(),
  pointsFirst: z.number().min(0).optional(),
  pointsSecond: z.number().min(0).optional(),
  pointsThird: z.number().min(0).optional(),
  canRegister: z.number().optional(),
  gender: z.enum(["male", "female", "any"]).optional(),
  iconName: z.string().nullish(),
  status: z.enum(["scheduled", "on-going", "finished"]).optional(),
  ...programDetailsSchema.shape,
});

const findEvent = (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  id: number
) =>
  db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .get();

const findItem = (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  id: number
) =>
  db
    .select({ id: items.id, status: items.status, startsAt: items.startsAt })
    .from(items)
    .innerJoin(events, eq(items.eventId, events.id))
    .where(and(eq(items.id, id), eq(events.organizationId, organizationId)))
    .get();

const router = hono()
  .post("/", requireRole("controller"), zodValidator(createItemSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");

    // Check if event exists
    const event = await findEvent(
      db,
      c.get("user").organizationId,
      data.eventId
    );

    if (!event) {
      return c.json({ error: "Event not found" }, 404);
    }

    const item = await db.insert(items).values(data).returning().get();
    return c.json(item, 201);
  })
  .get("/", async (c) => {
    const db = c.get("db");

    const allItems = await db
      .select({
        item: items,
        category: {
          id: events.id,
          name: events.name,
        },
      })
      .from(items)
      .innerJoin(events, eq(items.eventId, events.id))
      .where(eq(events.organizationId, c.get("user").organizationId))
      .all();

    return c.json(allItems);
  })
  .get("/:id", async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const item = await db
      .select({
        item: items,
        category: {
          id: events.id,
          name: events.name,
        },
      })
      .from(items)
      .innerJoin(events, eq(items.eventId, events.id))
      .where(
        and(
          eq(items.id, id),
          eq(events.organizationId, c.get("user").organizationId)
        )
      )
      .get();

    if (!item) {
      return c.json({ error: "Item not found" }, 404);
    }

    return c.json(item);
  })
  .put("/:id", requireRole("manager"), zodValidator(updateItemSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const data = c.req.valid("json");
    const db = c.get("db");

    // Check if item exists
    const existingItem = await findItem(
      db,
      c.get("user").organizationId,
      id
    );

    if (!existingItem) {
      return c.json({ error: "Item not found" }, 404);
    }
    if (data.eventId) {
      // Check if event exists
      const event = await findEvent(
      db,
      c.get("user").organizationId,
      data.eventId
    );

      if (!event) {
        return c.json({ error: "Event not found" }, 404);
      }
    }

    const updatedItem = await db
      .update(items)
      .set({
        ...data,
        // A new time deserves a new reminder.
        ...(data.startsAt !== undefined &&
          data.startsAt !== existingItem.startsAt && { reminderSentAt: null }),
      })
      .where(eq(items.id, id))
      .returning()
      .get();

    if (
      updatedItem.status === "on-going" &&
      existingItem.status !== "on-going"
    ) {
      await alertInBackground(c, (db) => queueStarted(db, "item", updatedItem));
    }

    return c.json(updatedItem);
  })
  .delete("/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    // Check if item exists
    const existingItem = await findItem(
      db,
      c.get("user").organizationId,
      id
    );

    if (!existingItem) {
      return c.json({ error: "Item not found" }, 404);
    }

    await db.batch([
      db.delete(results).where(eq(results.itemId, id)),
      db.delete(registrations).where(eq(registrations.itemId, id)),
      db
        .delete(certificates)
        .where(
          and(eq(certificates.itemtype, "item"), eq(certificates.itemId, id))
        ),
      db.delete(items).where(eq(items.id, id)),
    ]);

    return c.json({ success: true });
  });

export default router;
