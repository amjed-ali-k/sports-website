import { activityLog } from "@sports/database";
import { and, desc, eq, lt } from "drizzle-orm";
import { hono, toId } from "../lib/api";
import { requireRole } from "../middleware/auth";

const PAGE_SIZE = 50;

export const activityRouter = hono()
  .use("*", requireRole("manager"))
  /** Newest first. `before` is the id of the last entry of the page before. */
  .get("/", async (c) => {
    const { before, adminId, entity } = c.req.query();
    const rows = await c
      .get("db")
      .select()
      .from(activityLog)
      .where(
        and(
          eq(activityLog.organizationId, c.get("user").organizationId),
          before ? lt(activityLog.id, toId(before)) : undefined,
          adminId ? eq(activityLog.adminId, toId(adminId)) : undefined,
          entity ? eq(activityLog.entity, entity) : undefined
        )
      )
      .orderBy(desc(activityLog.id))
      .limit(PAGE_SIZE + 1)
      .all();
    return c.json({
      entries: rows.slice(0, PAGE_SIZE),
      hasMore: rows.length > PAGE_SIZE,
    });
  })
  /** Everyone who changed something, also those who are no longer admins. */
  .get("/admins", async (c) =>
    c.json(
      await c
        .get("db")
        .selectDistinct({ id: activityLog.adminId, name: activityLog.adminName })
        .from(activityLog)
        .where(eq(activityLog.organizationId, c.get("user").organizationId))
        .orderBy(activityLog.adminName)
        .all()
    )
  );
