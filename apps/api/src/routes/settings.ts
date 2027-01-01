import { z } from "zod";
import { settings } from "@sports/database";
import { eq } from "drizzle-orm";
import { logActivity } from "../lib/activity";
import { hono, zodValidator } from "../lib/api";
import { requireRole } from "../middleware/auth";

const settingsSchema = z.record(z.string(), z.string());

const router = hono()
  .get("/", async (c) => {
    const db = c.get("db");
    const allSettings = await db
      .select()
      .from(settings)
      .where(eq(settings.organizationId, c.get("user").organizationId))
      .all();

    // Convert to key-value object
    const settingsObject = allSettings.reduce((acc, setting) => {
      acc[setting.key] = setting.value;
      return acc;
    }, {} as Record<string, string>);
    
    return c.json(settingsObject);
  })
  .put("/", requireRole("controller"), zodValidator(settingsSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");

    const { organizationId } = c.get("user");
    const clear = db
      .delete(settings)
      .where(eq(settings.organizationId, organizationId));
    const rows = Object.entries(data).map(([key, value]) => ({
      key,
      value,
      organizationId,
    }));

    // One batch, so a failed insert doesn't leave the settings wiped.
    if (rows.length) await db.batch([clear, db.insert(settings).values(rows)]);
    else await clear;

    await logActivity(c, {
      entity: "settings",
      summary: "Changed the settings",
      details: Object.entries(data).map(([key, value]) => `${key}: ${value}`),
    });
    return c.json(data);
  });

export default router;
