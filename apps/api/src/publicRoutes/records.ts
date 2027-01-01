import { events } from "@sports/database";
import { desc, sql } from "drizzle-orm";
import { hono } from "../lib/api";
import { getEventResults } from "../lib/event-results";
import { getRecords } from "../lib/programs";

export const recordsPublicRouter = hono()
  .get("/", async (c) => c.json(await getRecords(c.get("db"))))
  /** The winning sections of events that are over; several on equal points. */
  .get("/champions", async (c) => {
    const db = c.get("db");
    const ended = await db
      .select({ id: events.id, name: events.name, endDate: events.endDate })
      .from(events)
      // The end date names the last day, which has to pass in India first.
      .where(
        sql`date(${events.endDate}, '+330 minutes') < date('now', '+330 minutes')`
      )
      .orderBy(desc(events.endDate))
      .limit(20)
      .all();
    const champions = await Promise.all(
      ended.map(async (event) => {
        const standings = await getEventResults(db, event.id);
        const points = standings[0]?.totalPoints ?? 0;
        return {
          eventId: event.id,
          eventName: event.name,
          endDate: event.endDate,
          points,
          sectionIds: standings
            .filter((row) => points > 0 && row.totalPoints === points)
            .map((row) => row.sectionId),
        };
      })
    );
    return c.json(champions.filter((row) => row.sectionIds.length > 0));
  });
