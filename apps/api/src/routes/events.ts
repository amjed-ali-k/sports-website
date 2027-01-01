import { z } from "zod";
import { admins, events, groupItems, items } from "@sports/database";
import { and, eq, sql } from "drizzle-orm";
import { hono, toId, zodValidator } from "../lib/api";
import { describeChanges, logActivity, logEdit } from "../lib/activity";
import { isOwnEvent } from "../lib/scope";
import { requireRole } from "../middleware/auth";

 const singleCertTemplate = z
  .object({
    certificateElements: z.array(
      z.object({
        text: z.string().optional(),
        styles: z.looseObject({}),
        variable: z.enum([
          "name",
          "eventName",
          "itemName",
          "position",
          "points",
          "date",
          "sectionName",
          "id"
        ]).optional(),
      })
    ),
    height: z.number(),
    width: z.number(),
    fonts: z.array(z.string()),
    certificateBackground: z.string().optional(),
    issuer: z.string().optional(),
    issuerDescription: z.string().optional(),
  })
  .optional();

const createEventSchema = z.object({
  name: z.string().min(1),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
  description: z.string().nullish(),
  logo: z.string().nullish(),
  image: z.string().nullish(),
  maxRegistrationPerParticipant: z.number().int().min(1).default(3),
  issuer: z.string().nullish(),
  issuerDescription: z.string().nullish(),
  eventStartTime: z.string().nullish(),
  eventEndTime: z.string().nullish(),
  registrationStartDate: z.string().nullish(),
  registrationEndDate: z.string().nullish(),
  certificateTemplates: z
    .object({
      participation: singleCertTemplate,
      first: singleCertTemplate,
      second: singleCertTemplate,
      third:singleCertTemplate,
    })
    .nullish(),
});

const router = hono()
  .post("/", requireRole("controller"), zodValidator(createEventSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const organizationId = c.get("user").organizationId;
    const event = await db
      .insert(events)
      .values({ ...data, organizationId })
      .returning()
      .get();
    await logActivity(c, {
      entity: "event",
      entityId: event.id,
      summary: `Added event ${event.name}`,
    });
    return c.json(event, 201);
  })
  .get("/", async (c) => {
    const db = c.get("db");
    const allEvents = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.organizationId, c.get("user").organizationId),
          isOwnEvent(c.get("user").eventIds)
        )
      )
      .all();
    return c.json(allEvents);
  })
  .get("/:id", async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");
    const event = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.id, id),
          eq(events.organizationId, c.get("user").organizationId)
        )
      )
      .get();

    if (!event) {
      return c.json({ error: "Event not found" }, 404);
    }

    return c.json(event);
  })
  .put("/:id", requireRole("controller"), zodValidator(createEventSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const data = c.req.valid("json");
    const db = c.get("db");

    // Check if event exists
    const existingEvent = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.organizationId, c.get("user").organizationId),
          eq(events.id, id)
        )
      )
      .get();

    if (!existingEvent) {
      return c.json({ error: "Event not found" }, 404);
    }

    const updatedEvent = await db
      .update(events)
      .set(data)
      .where(eq(events.id, id))
      .returning()
      .get();

    await logEdit(c, {
      entity: "event",
      entityId: id,
      summary: `Edited event ${updatedEvent.name}`,
      details: describeChanges(existingEvent, updatedEvent, {
        name: "Name",
        startDate: "Start",
        endDate: "End",
        description: "Description",
        registrationStartDate: "Registration opens",
        registrationEndDate: "Registration closes",
        maxRegistrationPerParticipant: "Programs per participant",
        issuer: "Certificate issuer",
        issuerDescription: "Issuer description",
        certificateTemplates: "Certificate designs",
        logo: "Logo",
        image: "Image",
      }),
    });
    return c.json(updatedEvent);
  })
  .delete("/:id", requireRole("controller"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    // Check if event exists
    const existingEvent = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.organizationId, c.get("user").organizationId),
          eq(events.id, id)
        )
      )
      .get();

    if (!existingEvent) {
      return c.json({ error: "Event not found" }, 404);
    }

    // Items are removed with their event, and with group items go their
    // registrations and results. Don't lose those by accident.
    const itemCount =
      (await db.$count(items, eq(items.eventId, id))) +
      (await db.$count(groupItems, eq(groupItems.eventId, id)));
    if (itemCount > 0) {
      return c.json(
        { error: "This event still has items. Delete those first" },
        409
      );
    }

    await db.batch([
      db.delete(events).where(eq(events.id, id)),
      // An id can be given to a new event, which nobody was let into. An admin
      // whose last event this was keeps an empty list, which lets them into none.
      db
        .update(admins)
        .set({
          eventIds: sql`(select json_group_array(value) from json_each(${admins.eventIds}) where value <> ${id})`,
        })
        .where(
          sql`${admins.eventIds} is not null and exists (select 1 from json_each(${admins.eventIds}) where value = ${id})`
        ),
    ]);
    await logActivity(c, {
      entity: "event",
      summary: `Deleted event ${existingEvent.name}`,
    });
    return c.json({ success: true });
  })

export default router;
