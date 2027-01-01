import { events, groupItems, items, participants } from "@sports/database";
import { eq, inArray, sql, type SQL } from "drizzle-orm";
import { hono, toId } from "../lib/api";
import { getEventResults } from "../lib/event-results";
import { orgEventIds } from "../lib/scope";

const total = sql<number>`count(*)`;
// sum() over no rows is null, hence the coalesce.
const countWhere = (condition: SQL) =>
  sql<number>`coalesce(sum(case when ${condition} then 1 else 0 end), 0)`;

const genderCounts = {
  total,
  male: countWhere(sql`${participants.gender} = 'male'`),
  female: countWhere(sql`${participants.gender} = 'female'`),
};

const statusCounts = (table: typeof items | typeof groupItems) => ({
  total,
  scheduled: countWhere(sql`${table.status} = 'scheduled'`),
  ongoing: countWhere(sql`${table.status} = 'on-going'`),
  finished: countWhere(sql`${table.status} = 'finished'`),
});

// endDate holds the last day of the event, so the event is over the day after it.
const isOver = sql`date(${events.endDate}) < date('now')`;

export const statsRouter = hono()
  .get("/stats", async (c) => {
    const db = c.get("db");
    const { organizationId } = c.get("user");
    const inOrg = eq(participants.organizationId, organizationId);

    const [
      participantsCount,
      participantsBySection,
      eventsCount,
      itemsCount,
      groupItemsCount,
    ] = await Promise.all([
      db.select(genderCounts).from(participants).where(inOrg).get(),
      db
        .select({ sectionId: participants.sectionId, ...genderCounts })
        .from(participants)
        .where(inOrg)
        .groupBy(participants.sectionId)
        .all(),
      db
        .select({
          total,
          completed: countWhere(isOver),
          upcoming: countWhere(sql`not (${isOver})`),
        })
        .from(events)
        .where(eq(events.organizationId, organizationId))
        .get(),
      db
        .select(statusCounts(items))
        .from(items)
        .where(inArray(items.eventId, orgEventIds(db, organizationId)))
        .get(),
      db
        .select(statusCounts(groupItems))
        .from(groupItems)
        .where(inArray(groupItems.eventId, orgEventIds(db, organizationId)))
        .get(),
    ]);

    return c.json({
      participants: {
        total: participantsCount,
        bySection: participantsBySection,
      },
      eventsCount,
      itemsCount,
      groupItemsCount,
    });
  })
  .get("/event/:eventId/results", async (c) => {
    const eventId = toId(c.req.param("eventId"));
    return c.json({ results: await getEventResults(c.get("db"), eventId) });
  });
