import {
  certificates,
  items,
  participants,
  registrations,
  results,
  sections,
} from "@sports/database";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  activityInsert,
  logActivity,
  personName,
  programName,
} from "../lib/activity";
import { alertInBackground, queueIndividualResult } from "../lib/alerts";
import {
  hono,
  markSchema,
  toId,
  zodValidator,
  type AppEnv,
} from "../lib/api";
import { chestNoIn } from "../lib/chest-numbers";
import { orgItemIds } from "../lib/scope";
import { requireRole } from "../middleware/auth";

const positionSchema = z.enum(["first", "second", "third"]);

const createResultSchema = z.object({
  itemId: z.number(),
  position: positionSchema,
  registrationId: z.number(),
  mark: markSchema,
});

const updateResultSchema = z.object({
  position: positionSchema,
  registrationId: z.number(),
  mark: markSchema,
});

/** The item's points, provided the registration is for that item and organization. */
const findItemPoints = (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  itemId: number,
  registrationId: number
) =>
  db
    .select({
      first: items.pointsFirst,
      second: items.pointsSecond,
      third: items.pointsThird,
    })
    .from(registrations)
    .innerJoin(items, eq(registrations.itemId, items.id))
    .where(
      and(
        eq(registrations.id, registrationId),
        eq(items.id, itemId),
        inArray(items.id, orgItemIds(db, organizationId))
      )
    )
    .get();

/** What the activity log calls the registration and its program. */
const describe = async (
  db: AppEnv["Variables"]["db"],
  registrationId: number
) => {
  const row = (await db
    .select({
      person: { fullName: participants.fullName, chestNo: chestNoIn(items.eventId) },
      item: { name: items.name, gender: items.gender },
    })
    .from(registrations)
    .innerJoin(participants, eq(participants.id, registrations.participantId))
    .innerJoin(items, eq(items.id, registrations.itemId))
    .where(eq(registrations.id, registrationId))
    .get())!;
  return { person: personName(row.person), item: programName(row.item) };
};

/** Id of the result a registration already has, if any. */
const findResultId = async (
  db: AppEnv["Variables"]["db"],
  registrationId: number
) =>
  (
    await db
      .select({ id: results.id })
      .from(results)
      .where(eq(results.registrationId, registrationId))
      .get()
  )?.id;

const router = hono()
  .post(
    "/",
    requireRole("controller"),
    zodValidator(createResultSchema),
    async (c) => {
      const data = c.req.valid("json");
      const db = c.get("db");

      const points = await findItemPoints(
        db,
        c.get("user").organizationId,
        data.itemId,
        data.registrationId
      );
      if (!points) {
        return c.json({ error: "Item or registration not found" }, 404);
      }
      // Several registrations may share a position (a tie), but one registration
      // can't be placed twice.
      if (await findResultId(db, data.registrationId)) {
        return c.json({ error: "This participant already has a result" }, 400);
      }

      const result = await db
        .insert(results)
        .values({ ...data, points: points[data.position] })
        .returning()
        .get();
      const names = await describe(db, data.registrationId);
      await logActivity(c, {
        entity: "score",
        program: { kind: "item", id: data.itemId },
        summary: `Scored ${names.item}`,
        details: [`${data.position}: ${names.person}`],
      });
      await alertInBackground(c, (db) => queueIndividualResult(db, result));
      return c.json(result, 201);
    }
  )
  .get("/", async (c) => {
    const db = c.get("db");
    const allResults = await db
      .select({
        result: results,
        participant: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
          sectionId: participants.sectionId,
          sectionName: sections.name,
        },
      })
      .from(results)
      .innerJoin(registrations, eq(results.registrationId, registrations.id))
      .innerJoin(items, eq(items.id, registrations.itemId))
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .innerJoin(sections, eq(sections.id, participants.sectionId))
      .where(
        inArray(results.itemId, orgItemIds(db, c.get("user").organizationId))
      )
      .all();
    return c.json(allResults);
  })
  .get("/item/:itemId", async (c) => {
    const itemId = toId(c.req.param("itemId"));
    const db = c.get("db");

    const itemResults = await db
      .select({
        id: results.id,
        itemId: results.itemId,
        position: results.position,
        registrationId: results.registrationId,
        points: results.points,
        mark: results.mark,
        createdAt: results.createdAt,
        updatedAt: results.updatedAt,
        participant: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
          sectionId: participants.sectionId,
        },
      })
      .from(results)
      .where(eq(results.itemId, itemId))
      .innerJoin(registrations, eq(results.registrationId, registrations.id))
      .innerJoin(items, eq(items.id, registrations.itemId))
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .all();

    return c.json(itemResults);
  })
  .get("/participant/:participantId", async (c) => {
    const participantId = toId(c.req.param("participantId"));
    const db = c.get("db");

    const participantResults = await db
      .select()
      .from(results)
      .innerJoin(registrations, eq(results.registrationId, registrations.id))
      .where(eq(registrations.participantId, participantId))
      .all();

    return c.json(participantResults);
  })
  .get("/leaderboard", async (c) => {
    const db = c.get("db");

    const leaderboard = await db
      .select({
        sectionId: sections.id,
        sectionName: sections.name,
        totalPoints: sql<number>`COALESCE(SUM(${results.points}), 0)`.as(
          "total_points"
        ),
        firstCount:
          sql<number>`COALESCE(SUM(CASE WHEN ${results.position} = 'first' THEN 1 ELSE 0 END), 0)`.as(
            "first_count"
          ),
        secondCount:
          sql<number>`COALESCE(SUM(CASE WHEN ${results.position} = 'second' THEN 1 ELSE 0 END), 0)`.as(
            "second_count"
          ),
        thirdCount:
          sql<number>`COALESCE(SUM(CASE WHEN ${results.position} = 'third' THEN 1 ELSE 0 END), 0)`.as(
            "third_count"
          ),
      })
      .from(sections)
      .leftJoin(participants, eq(sections.id, participants.sectionId))
      .leftJoin(registrations, eq(participants.id, registrations.participantId))
      .leftJoin(results, eq(registrations.id, results.registrationId))
      .where(eq(sections.organizationId, c.get("user").organizationId))
      .groupBy(sections.id, sections.name)
      .orderBy(sql`total_points DESC`)
      .all();

    return c.json(leaderboard);
  })
  .get("/totals/section/:sectionId/:eventId", async (c) => {
    const sectionId = toId(c.req.param("sectionId"));
    const eventId = toId(c.req.param("eventId"));
    const db = c.get("db");
    const totals = await db
      .select({
        participantId: registrations.participantId,
        participantName: participants.fullName,
        totalPoints: sql<number>`SUM(COALESCE(${results.points}, 0))`.as(
          "total_points"
        ),
      })
      .from(registrations)
      .innerJoin(participants, eq(participants.id, registrations.participantId))
      .innerJoin(items, eq(items.id, registrations.itemId))
      .leftJoin(results, eq(results.registrationId, registrations.id))
      .where(
        and(
          eq(items.eventId, eventId),
          eq(participants.sectionId, sectionId)
        )
      )
      .groupBy(registrations.participantId, participants.fullName)
      .orderBy(desc(sql<number>`total_points`))
      .all();

    return c.json(totals);
  })
  .put(
    "/:id",
    requireRole("controller"),
    zodValidator(updateResultSchema),
    async (c) => {
      const id = toId(c.req.param("id"));
      const data = c.req.valid("json");
      const db = c.get("db");

      const existingResult = await db
        .select()
        .from(results)
        .where(eq(results.id, id))
        .get();
      if (!existingResult) return c.json({ error: "Result not found" }, 404);

      const points = await findItemPoints(
        db,
        c.get("user").organizationId,
        existingResult.itemId,
        data.registrationId
      );
      if (!points) return c.json({ error: "Registration not found" }, 404);

      const takenBy = await findResultId(db, data.registrationId);
      if (takenBy && takenBy !== id) {
        return c.json({ error: "This participant already has a result" }, 400);
      }

      const updatedResult = await db
        .update(results)
        .set({ ...data, points: points[data.position] })
        .where(eq(results.id, id))
        .returning()
        .get();
      const before = await describe(db, existingResult.registrationId);
      const after = await describe(db, data.registrationId);
      await logActivity(c, {
        entity: "score",
        program: { kind: "item", id: existingResult.itemId },
        summary: `Corrected ${after.item}`,
        details: [
          `Before: ${existingResult.position}, ${before.person}`,
          `Now: ${data.position}, ${after.person}`,
        ],
      });
      return c.json(updatedResult);
    }
  )
  .delete("/:id", requireRole("manager"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const existingResult = await db
      .select()
      .from(results)
      .where(
        and(
          eq(results.id, id),
          inArray(results.itemId, orgItemIds(db, c.get("user").organizationId))
        )
      )
      .get();
    if (!existingResult) return c.json({ error: "Result not found" }, 404);

    const names = await describe(db, existingResult.registrationId);
    // SQLite reuses freed ids, so a leftover prize certificate could later be
    // shown for somebody else's result.
    await db.batch([
      db
        .delete(certificates)
        .where(
          and(
            eq(certificates.itemtype, "item"),
            inArray(certificates.type, ["first", "second", "third"]),
            eq(certificates.itemId, existingResult.itemId),
            eq(certificates.ref, id)
          )
        ),
      db.delete(results).where(eq(results.id, id)),
      activityInsert(c, {
        entity: "score",
        program: { kind: "item", id: existingResult.itemId },
        summary: `Removed a result from ${names.item}`,
        details: [`${existingResult.position}: ${names.person}`],
      }),
    ]);
    return c.json({ success: true });
  });

export default router;
