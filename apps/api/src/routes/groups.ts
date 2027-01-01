import {
  certificates,
  events,
  groupItems,
  groupRegistrations,
  groupResults,
  participants,
  sections,
} from "@sports/database";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  activityInsert,
  describeChanges,
  logActivity,
  logEdit,
  personName,
  programName,
} from "../lib/activity";
import {
  alertInBackground,
  queueGroupResult,
  queueStarted,
} from "../lib/alerts";
import {
  hono,
  markSchema,
  programDetailsSchema,
  toId,
  zodValidator,
  type AppEnv,
} from "../lib/api";
import { chestNoIn, giveNumbers, moveNumbers } from "../lib/chest-numbers";
import { hasRole } from "../lib/roles";
import { orgEventIds, orgGroupItemIds } from "../lib/scope";
import { requireRole } from "../middleware/auth";

type Db = AppEnv["Variables"]["db"];

const genderSchema = z.enum(["male", "female", "any"]);
const participantIdsSchema = z
  .array(z.number().int())
  .min(1)
  .refine((ids) => new Set(ids).size === ids.length, "Duplicate participants");

const createGroupItemSchema = z.object({
  name: z.string().min(1),
  pointsFirst: z.number().min(0),
  pointsSecond: z.number().min(0),
  pointsThird: z.number().min(0),
  minParticipants: z.number().min(1),
  maxParticipants: z.number().min(1),
  eventId: z.number(),
  iconName: z.string().nullish(),
  gender: genderSchema,
  ...programDetailsSchema.shape,
});

const updateGroupItemSchema = createGroupItemSchema.partial().extend({
  canRegister: z.number().optional(),
  status: z.enum(["scheduled", "on-going", "finished"]).optional(),
});

const createGroupRegistrationSchema = z.object({
  groupItemId: z.number(),
  participantIds: participantIdsSchema,
  name: z.string().nullish(),
  sectionId: z.number().optional(),
});

const updateGroupRegistrationSchema = z
  .object({
    participantIds: participantIdsSchema.optional(),
    name: z.string().nullish(),
    sectionId: z.number().nullish(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

const createGroupResultSchema = z.object({
  groupRegistrationId: z.number(),
  position: z.enum(["first", "second", "third"]),
  mark: markSchema,
});

const LOGGED_FIELDS = {
  name: "Name",
  status: "Status",
  startsAt: "Start",
  venue: "Venue",
  gender: "For",
  pointsFirst: "Points for first",
  pointsSecond: "Points for second",
  pointsThird: "Points for third",
  minParticipants: "Fewest participants",
  maxParticipants: "Most participants",
  canRegister: "Registration open",
  markType: "Measured by",
  eventId: "Event",
} as const;

/** Members of a registration, as a JSON array of objects. */
const participantsJson = sql<string>`json_group_array(json_object(
  'id', ${participants.id},
  'name', ${participants.fullName},
  'chestNo', ${chestNoIn(groupItems.eventId)},
  'sectionId', ${participants.sectionId},
  'sectionName', ${sections.name},
  'batch', ${participants.batch}
))`.as("participants");

const isMember = sql`${participants.id} in (
  select value from json_each(${groupRegistrations.participantIds})
)`;

const selectRegistrations = (db: Db, organizationId: number) => {
  const query = db
    .select({
      registration: groupRegistrations,
      item: groupItems,
      participants: participantsJson,
    })
    .from(groupRegistrations)
    .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
    .innerJoin(participants, isMember)
    .innerJoin(sections, eq(sections.id, participants.sectionId))
    .groupBy(groupRegistrations.id)
    .$dynamic();
  const inOrg = inArray(groupItems.eventId, orgEventIds(db, organizationId));
  return { query, inOrg };
};

const selectResults = (db: Db) =>
  db
    .select({
      result: groupResults,
      registration: groupRegistrations,
      item: groupItems,
      participants: participantsJson,
    })
    .from(groupResults)
    .innerJoin(
      groupRegistrations,
      eq(groupRegistrations.id, groupResults.groupRegistrationId)
    )
    .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
    .innerJoin(participants, isMember)
    .innerJoin(sections, eq(sections.id, participants.sectionId))
    .groupBy(groupResults.id)
    .$dynamic();

/** Reason the participants can't register as one group for the item, if any. */
const checkParticipants = async (
  db: Db,
  organizationId: number,
  item: typeof groupItems.$inferSelect,
  participantIds: number[]
) => {
  const { minParticipants: min, maxParticipants: max } = item;
  if (participantIds.length < min || participantIds.length > max) {
    return `Number of participants must be between ${min} and ${max}`;
  }

  // Passed as one JSON parameter: D1 caps the number of bound parameters.
  const members = await db
    .select({ gender: participants.gender })
    .from(participants)
    .where(
      and(
        eq(participants.organizationId, organizationId),
        sql`${participants.id} in (select value from json_each(${JSON.stringify(participantIds)}))`
      )
    )
    .all();
  if (members.length !== participantIds.length) {
    return "Some participants were not found";
  }
  if (
    item.gender !== "any" &&
    members.some((member) => member.gender !== item.gender)
  ) {
    return `This item is for ${item.gender} only`;
  }
};

const eventInOrg = (db: Db, organizationId: number, eventId: number) =>
  db
    .select({ id: events.id })
    .from(events)
    .where(
      and(eq(events.id, eventId), eq(events.organizationId, organizationId))
    )
    .get();

const findRegistration = (db: Db, organizationId: number, id: number) =>
  db
    .select({ registration: groupRegistrations, item: groupItems })
    .from(groupRegistrations)
    .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
    .where(
      and(
        eq(groupRegistrations.id, id),
        inArray(groupItems.id, orgGroupItemIds(db, organizationId))
      )
    )
    .get();

/** The group as the activity log names it. */
const groupLine = async (
  db: Db,
  eventId: number,
  registration: typeof groupRegistrations.$inferSelect
) => {
  const members = await db
    .select({ chestNo: chestNoIn(eventId), fullName: participants.fullName })
    .from(participants)
    .where(
      sql`${participants.id} in (select value from json_each(${registration.participantIds}))`
    )
    .all();
  const names = members.map(personName).join(", ");
  return registration.name ? `${registration.name} (${names})` : names;
};

export const groupsRouter = hono()
  // Group Items CRUD
  .post(
    "/items",
    requireRole("controller"),
    zodValidator(createGroupItemSchema),
    async (c) => {
      const data = c.req.valid("json");
      const db = c.get("db");
      if (!(await eventInOrg(db, c.get("user").organizationId, data.eventId))) {
        return c.json({ error: "Event not found" }, 404);
      }
      if (data.minParticipants > data.maxParticipants) {
        return c.json(
          { error: "Minimum participants can't exceed the maximum" },
          400
        );
      }
      const item = await db.insert(groupItems).values(data).returning().get();
      await logActivity(c, {
        entity: "program",
        program: { kind: "group-item", id: item.id },
        summary: `Added ${programName(item)}`,
      });
      return c.json(item, 201);
    }
  )
  .get("/items", async (c) => {
    const db = c.get("db");
    const items = await db
      .select()
      .from(groupItems)
      .where(
        inArray(
          groupItems.eventId,
          orgEventIds(db, c.get("user").organizationId)
        )
      )
      .all();
    return c.json(items);
  })
  .get("/items/:id", async (c) => {
    const db = c.get("db");
    const item = await db
      .select()
      .from(groupItems)
      .where(
        and(
          eq(groupItems.id, toId(c.req.param("id"))),
          inArray(
            groupItems.eventId,
            orgEventIds(db, c.get("user").organizationId)
          )
        )
      )
      .get();
    if (!item) return c.json({ error: "Group item not found" }, 404);
    return c.json(item);
  })
  .put(
    "/items/:id",
    requireRole("manager"),
    zodValidator(updateGroupItemSchema),
    async (c) => {
      const db = c.get("db");
      const id = toId(c.req.param("id"));
      const data = c.req.valid("json");
      const { organizationId } = c.get("user");

      if (
        data.eventId &&
        !(await eventInOrg(db, organizationId, data.eventId))
      ) {
        return c.json({ error: "Event not found" }, 404);
      }

      const inOrg = and(
        eq(groupItems.id, id),
        inArray(groupItems.eventId, orgEventIds(db, organizationId))
      );
      const existing = await db.select().from(groupItems).where(inOrg).get();
      if (!existing) return c.json({ error: "Group item not found" }, 404);

      const merged = { ...existing, ...data };
      if (merged.minParticipants > merged.maxParticipants) {
        return c.json(
          { error: "Minimum participants can't exceed the maximum" },
          400
        );
      }

      const item = await db
        .update(groupItems)
        .set({
          ...data,
          // A new time deserves a new reminder.
          ...(data.startsAt !== undefined &&
            data.startsAt !== existing.startsAt && { reminderSentAt: null }),
        })
        .where(inOrg)
        .returning()
        .get();
      if (item.eventId !== existing.eventId) {
        const members = await db.all<{ id: number }>(sql`
          select distinct member.value as id
          from ${groupRegistrations}, json_each(${groupRegistrations.participantIds}) as member
          where ${groupRegistrations.groupItemId} = ${id}`);
        await moveNumbers(db, existing.eventId, item.eventId, members.map((row) => row.id));
      }
      await logEdit(c, {
        entity: "program",
        program: { kind: "group-item", id },
        summary: `Edited ${programName(item)}`,
        details: describeChanges(existing, item, LOGGED_FIELDS),
      });
      if (item.status === "on-going" && existing.status !== "on-going") {
        await alertInBackground(c, (db) => queueStarted(db, "group-item", item));
      }
      return c.json(item);
    }
  )
  .delete("/items/:id", requireRole("controller"), async (c) => {
    const db = c.get("db");
    const id = toId(c.req.param("id"));
    const item = await db
      .select()
      .from(groupItems)
      .where(
        and(
          eq(groupItems.id, id),
          inArray(
            groupItems.eventId,
            orgEventIds(db, c.get("user").organizationId)
          )
        )
      )
      .get();
    if (!item) return c.json({ error: "Group item not found" }, 404);

    await db.batch([
      db.delete(groupResults).where(eq(groupResults.groupItemId, id)),
      db
        .delete(groupRegistrations)
        .where(eq(groupRegistrations.groupItemId, id)),
      db
        .delete(certificates)
        .where(
          and(
            eq(certificates.itemtype, "group-item"),
            eq(certificates.itemId, id)
          )
        ),
      db.delete(groupItems).where(eq(groupItems.id, id)),
      activityInsert(c, {
        entity: "program",
        summary: `Deleted ${programName(item)} with its entries and results`,
      }),
    ]);
    return c.json(item);
  })

  // Group Registrations
  .post(
    "/registrations",
    zodValidator(createGroupRegistrationSchema),
    async (c) => {
      const data = c.req.valid("json");
      const db = c.get("db");
      const { organizationId, role } = c.get("user");

      const groupItem = await db
        .select()
        .from(groupItems)
        .where(
          and(
            eq(groupItems.id, data.groupItemId),
            inArray(groupItems.eventId, orgEventIds(db, organizationId))
          )
        )
        .get();
      if (!groupItem) return c.json({ error: "Group item not found" }, 404);
      if (!groupItem.canRegister && !hasRole(role, "controller")) {
        return c.json({ error: "Registration is closed for this item" }, 403);
      }

      const problem = await checkParticipants(
        db,
        organizationId,
        groupItem,
        data.participantIds
      );
      if (problem) return c.json({ error: problem }, 400);

      const registration = await db
        .insert(groupRegistrations)
        .values({ ...data, participantIds: JSON.stringify(data.participantIds) })
        .returning()
        .get();
      await giveNumbers(db, groupItem.eventId, data.participantIds);
      await logActivity(c, {
        entity: "registration",
        program: { kind: "group-item", id: groupItem.id },
        summary: `Entered a group in ${programName(groupItem)}`,
        details: [await groupLine(db, groupItem.eventId, registration)],
      });
      return c.json(registration, 201);
    }
  )
  .get("/registrations", async (c) => {
    const { query, inOrg } = selectRegistrations(
      c.get("db"),
      c.get("user").organizationId
    );
    return c.json(await query.where(inOrg).all());
  })
  // Note: `id` is the group item's id, not a registration's.
  .get("/registrations/:id", async (c) => {
    const { query, inOrg } = selectRegistrations(
      c.get("db"),
      c.get("user").organizationId
    );
    const itemId = toId(c.req.param("id"));
    return c.json(
      await query
        .where(and(inOrg, eq(groupRegistrations.groupItemId, itemId)))
        .all()
    );
  })
  .put(
    "/registrations/:id",
    requireRole("manager"),
    zodValidator(updateGroupRegistrationSchema),
    async (c) => {
      const id = toId(c.req.param("id"));
      const { participantIds, ...data } = c.req.valid("json");
      const db = c.get("db");
      const { organizationId } = c.get("user");

      const existing = await findRegistration(db, organizationId, id);
      if (!existing) {
        return c.json({ error: "Group registration not found" }, 404);
      }

      if (participantIds) {
        const problem = await checkParticipants(
          db,
          organizationId,
          existing.item,
          participantIds
        );
        if (problem) return c.json({ error: problem }, 400);
      }

      const registration = await db
        .update(groupRegistrations)
        .set({
          ...data,
          participantIds: participantIds && JSON.stringify(participantIds),
        })
        .where(eq(groupRegistrations.id, id))
        .returning()
        .get();
      if (participantIds) await giveNumbers(db, existing.item.eventId, participantIds);
      const [before, after] = [
        await groupLine(db, existing.item.eventId, existing.registration),
        await groupLine(db, existing.item.eventId, registration),
      ];
      await logEdit(c, {
        entity: "registration",
        program: { kind: "group-item", id: existing.item.id },
        summary: `Edited a group in ${programName(existing.item)}`,
        details: before === after ? [] : [`Before: ${before}`, `Now: ${after}`],
      });
      return c.json(registration);
    }
  )
  .delete("/registrations/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const existing = await findRegistration(
      db,
      c.get("user").organizationId,
      id
    );
    if (!existing) {
      return c.json({ error: "Group registration not found" }, 404);
    }
    if (await db.$count(groupResults, eq(groupResults.groupRegistrationId, id))) {
      return c.json(
        { error: "This group has a result. Delete the result first" },
        409
      );
    }

    const details = [await groupLine(db, existing.item.eventId, existing.registration)];
    await db.delete(groupRegistrations).where(eq(groupRegistrations.id, id));
    await logActivity(c, {
      entity: "registration",
      program: { kind: "group-item", id: existing.item.id },
      summary: `Removed a group from ${programName(existing.item)}`,
      details,
    });
    return c.json(existing.registration);
  })

  // Group Results
  .post(
    "/results",
    requireRole("controller"),
    zodValidator(createGroupResultSchema),
    async (c) => {
      const { groupRegistrationId, position, mark } = c.req.valid("json");
      const db = c.get("db");

      const existing = await findRegistration(
        db,
        c.get("user").organizationId,
        groupRegistrationId
      );
      if (!existing) {
        return c.json({ error: "Group registration not found" }, 404);
      }
      if (
        await db.$count(
          groupResults,
          eq(groupResults.groupRegistrationId, groupRegistrationId)
        )
      ) {
        return c.json({ error: "This group already has a result" }, 400);
      }

      const { item } = existing;
      const points = {
        first: item.pointsFirst,
        second: item.pointsSecond,
        third: item.pointsThird,
      }[position];

      const result = await db
        .insert(groupResults)
        .values({
          groupRegistrationId,
          position,
          points,
          mark,
          groupItemId: item.id,
        })
        .returning()
        .get();
      await logActivity(c, {
        entity: "score",
        program: { kind: "group-item", id: item.id },
        summary: `Scored ${programName(item)}`,
        details: [`${position}: ${await groupLine(db, existing.item.eventId, existing.registration)}`],
      });
      await alertInBackground(c, (db) => queueGroupResult(db, result));
      return c.json(result, 201);
    }
  )
  .get("/results", async (c) => {
    const db = c.get("db");
    const results = await selectResults(db)
      .where(
        inArray(
          groupItems.eventId,
          orgEventIds(db, c.get("user").organizationId)
        )
      )
      .all();
    return c.json(results);
  })
  .delete("/results/:id", requireRole("manager"), async (c) => {
    const db = c.get("db");
    const result = await db
      .select({
        id: groupResults.id,
        itemId: groupResults.groupItemId,
        position: groupResults.position,
        members: groupRegistrations.participantIds,
        eventId: groupItems.eventId,
        registration: groupRegistrations,
        item: groupItems,
      })
      .from(groupResults)
      .innerJoin(
        groupRegistrations,
        eq(groupRegistrations.id, groupResults.groupRegistrationId)
      )
      .innerJoin(groupItems, eq(groupItems.id, groupResults.groupItemId))
      .where(
        and(
          eq(groupResults.id, toId(c.req.param("id"))),
          inArray(
            groupResults.groupItemId,
            orgGroupItemIds(db, c.get("user").organizationId)
          )
        )
      )
      .get();
    if (!result) return c.json({ error: "Group result not found" }, 404);

    const details = [
      `${result.position}: ${await groupLine(db, result.eventId, result.registration)}`,
    ];
    // The members' prize certificates are no longer true.
    await db.batch([
      db
        .delete(certificates)
        .where(
          and(
            eq(certificates.itemtype, "group-item"),
            eq(certificates.type, result.position),
            eq(certificates.itemId, result.itemId),
            sql`${certificates.ref} in (select value from json_each(${result.members}))`
          )
        ),
      db.delete(groupResults).where(eq(groupResults.id, result.id)),
      activityInsert(c, {
        entity: "score",
        program: { kind: "group-item", id: result.itemId },
        summary: `Removed a result from ${programName(result.item)}`,
        details,
      }),
    ]);
    return c.json({ success: true });
  })
  .get("/results/section/:sectionId", async (c) => {
    const db = c.get("db");
    const results = await selectResults(db)
      .where(
        and(
          eq(participants.sectionId, toId(c.req.param("sectionId"))),
          inArray(
            groupItems.eventId,
            orgEventIds(db, c.get("user").organizationId)
          )
        )
      )
      .all();
    return c.json(results);
  });
