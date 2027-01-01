import { z } from "zod";
import { sections } from "@sports/database";
import { and, eq } from "drizzle-orm";
import { describeChanges, logActivity, logEdit } from "../lib/activity";
import { hono, toId, zodValidator } from "../lib/api";
import { requireRole } from "../middleware/auth";

const createSectionSchema = z.object({
  name: z.string().min(1),
  logo: z.string().nullish(),
  color: z.string().nullish(),
  description: z.string().nullish(),
  slug: z.string().min(1).max(3)
});

const updateSectionSchema = z.object({
  name: z.string().min(1).optional(),
  logo: z.string().nullish(),
  color: z.string().nullish(),
  description: z.string().nullish(),
  slug: z.string().min(1).max(3).nullish()
});

const router = hono()
  .get("/", async (c) => {
    const db = c.get("db");
    const allSections = await db
      .select()
      .from(sections)
      .where(eq(sections.organizationId, c.get("user").organizationId))
      .all();
    return c.json(allSections);
  })
  .get("/:id", async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    const section = await db
      .select()
      .from(sections)
      .where(
        and(
          eq(sections.id, id),
          eq(sections.organizationId, c.get("user").organizationId)
        )
      )
      .get();

    if (!section) {
      return c.json({ error: "Section not found" }, 404);
    }

    return c.json(section);
  })
  .post("/", requireRole("controller"), zodValidator(createSectionSchema), async (c) => {
    const { name, logo, color, description, slug } = c.req.valid("json");
    const db = c.get("db");
    const organizationId = c.get("user").organizationId;
    // Check if section with same name exists
    const existingSection = await db
      .select()
      .from(sections)
      .where(
        and(
          eq(sections.name, name),
          eq(sections.organizationId, organizationId)
        )
      )
      .get();

    if (existingSection) {
      return c.json({ error: "Section already exists" }, 400);
    }

    const section = await db
      .insert(sections)
      .values({
        name,
        logo,
        color,
        description,
        organizationId,
        slug
      })
      .returning()
      .get();

    await logActivity(c, {
      entity: "section",
      entityId: section.id,
      summary: `Added department ${section.name}`,
    });
    return c.json(section, 201);
  })
  .put("/:id", requireRole("controller"), zodValidator(updateSectionSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const data = c.req.valid("json");
    const db = c.get("db");

    // Check if section exists
    const existingSection = await db
      .select()
      .from(sections)
      .where(
        and(
          eq(sections.id, id),
          eq(sections.organizationId, c.get("user").organizationId)
        )
      )
      .get();

    if (!existingSection) {
      return c.json({ error: "Section not found" }, 404);
    }

    const section = await db
      .update(sections)
      .set(data)
      .where(eq(sections.id, id))
      .returning()
      .get();
    await logEdit(c, {
      entity: "section",
      entityId: id,
      summary: `Edited department ${section.name}`,
      details: describeChanges(existingSection, section, {
        name: "Name",
        slug: "Short name",
        color: "Colour",
        logo: "Logo",
        description: "Description",
      }),
    });

    return c.json(section);
  })
  .delete("/:id", requireRole("controller"), async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");

    // Check if section exists
    const existingSection = await db
      .select()
      .from(sections)
      .where(
        and(
          eq(sections.id, id),
          eq(sections.organizationId, c.get("user").organizationId)
        )
      )
      .get();

    if (!existingSection) {
      return c.json({ error: "Section not found" }, 404);
    }

    // Rejected by a foreign key (409) while participants still belong to it.
    await db.delete(sections).where(eq(sections.id, id));
    await logActivity(c, {
      entity: "section",
      summary: `Deleted department ${existingSection.name}`,
    });
    return c.json({ success: true });
  });

export default router;
