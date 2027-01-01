import { events } from "@sports/database";
import { getTableColumns } from "drizzle-orm";
import { hono, toId } from "../lib/api";
import { getEventResults } from "../lib/event-results";
import { getLatestResults, getPrograms } from "../lib/programs";

// Certificate templates are large and of no use to the public site.
const { certificateTemplates: _, ...publicColumns } = getTableColumns(events);

const LATEST_COUNT = 5;

export const eventPublicrouter = hono()
  .get("/", async (c) => {
    const allEvents = await c.get("db").select(publicColumns).from(events).all();
    return c.json(allEvents);
  })
  .get("/:eventId/results", async (c) => {
    const eventId = toId(c.req.param("eventId"));
    return c.json({ results: await getEventResults(c.get("db"), eventId) });
  })
  .get("/:eventId/programs", async (c) =>
    c.json(await getPrograms(c.get("db"), toId(c.req.param("eventId"))))
  )
  .get("/:eventId/latest", async (c) =>
    c.json(
      await getLatestResults(
        c.get("db"),
        toId(c.req.param("eventId")),
        LATEST_COUNT
      )
    )
  );
