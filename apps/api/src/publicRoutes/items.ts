import {
  items,
  registrations,
  participants,
  results,
  groupResults,
  groupRegistrations,
  groupItems,
} from "@sports/database";
import { eq, sql } from "drizzle-orm";
import { hono, toId } from "../lib/api";
import { chestNoIn } from "../lib/chest-numbers";
import { getProgram } from "../lib/programs";

export const publicItemsRouter = hono()
  .get("/program/:kind{individual|group}/:itemId", async (c) => {
    const program = await getProgram(
      c.get("db"),
      c.req.param("kind") === "group" ? "group" : "individual",
      toId(c.req.param("itemId"))
    );
    if (!program) return c.json({ error: "Item not found" }, 404);
    return c.json(program);
  })
  .get("/all/individual/:eventId", async (c) => {
    const db = c.get("db");
    const eventId = toId(c.req.param("eventId"));
    const allItems = await db
      .select({
        item: items,
        registrationCount: sql<number>`count(${registrations.id})`.as(
          "registration_count"
        ),
      })
      .from(items)
      .leftJoin(registrations, eq(items.id, registrations.itemId)) // Join with registrations
      .where(eq(items.eventId, eventId))
      .groupBy(items.id) // Group by item ID to get counts for each item
      .all();
    return c.json(allItems);
  })
  .get("/all/group/:eventId", async (c) => {
    const db = c.get("db");
    const eventId = toId(c.req.param("eventId"));
    const allGroupItems = await db
      .select({
        item: groupItems,
        registrationCount: sql<number>`count(${groupRegistrations.id})`.as(
          "registration_count"
        ),
      })
      .from(groupItems)
      .leftJoin(
        groupRegistrations,
        eq(groupRegistrations.groupItemId, groupItems.id)
      )
      .where(eq(groupItems.eventId, eventId))
      .groupBy(groupItems.id) // Group by group item ID to get counts for each group item
      .all();

    return c.json(allGroupItems);
  })
  .get("/participants/individual/:itemId", async (c) => {
    const db = c.get("db");
    const itemId = toId(c.req.param("itemId"));
    const allParticipants = await db
      .select({
        registrations,
        results,
        participants: {
          id: participants.id,
          fullName: participants.fullName,
          chestNo: chestNoIn(items.eventId),
          batch: participants.batch,
          gender: participants.gender,
          avatar: participants.avatar,
          sectionId: participants.sectionId,
        }
      })
      .from(registrations)
      .innerJoin(items, eq(items.id, registrations.itemId))
      .innerJoin(participants, eq(participants.id, registrations.participantId))
      .leftJoin(results, eq(results.registrationId, registrations.id))
      .where(eq(registrations.itemId, itemId));
    return c.json(allParticipants);
  })
  .get("/participants/group/:itemId", async (c) => {
    const db = c.get("db");
    const itemId = toId(c.req.param("itemId"));
    const allParticipants = await db
      .select()
      .from(groupRegistrations)
      .leftJoin(
        groupResults,
        eq(groupResults.groupRegistrationId, groupRegistrations.id)
      )
      .where(eq(groupRegistrations.groupItemId, itemId));
    return c.json(allParticipants);
  });
