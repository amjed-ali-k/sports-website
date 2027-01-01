import { admins, organizations } from "@sports/database";
import { and, eq, getTableColumns, ne } from "drizzle-orm";
import { describeChanges, logActivity, logEdit } from "../lib/activity";
import { hono, zodValidator } from "../lib/api";
import { requireRole } from "../middleware/auth";
import { z } from "zod";
import bcrypt from "bcryptjs";

const updateProfileSchema = z.object({
    fullName: z.string().min(1),
    email: z.email(),
    description: z.string().nullish(),
    avatar: z.string().nullish(),
  });
  
  const updatePasswordSchema = z.object({
    currentPassword: z.string().min(1),
    // Same minimum as when an admin is created.
    newPassword: z.string().min(8),
  });

const updateOrganizationSchema = z.object({
    name: z.string().min(1),
    description: z.string().nullish(),
  });
  
// The password hash must never leave the server.
const { password: _, ...publicColumns } = getTableColumns(admins);

const router = hono().put("/profile", zodValidator(updateProfileSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const { id: userId } = c.get("user");
    // Check if email is already taken by another user
    const existingUser = await db
      .select()
      .from(admins)
      .where(and(eq(admins.email, data.email), ne(admins.id, userId)))
      .get();

    if (existingUser) {
      return c.json({ error: "Email already taken" }, 400);
    }

    const user = await db
      .update(admins)
      .set({
        name: data.fullName,
        email: data.email,
        description: data.description,
        avatar: data.avatar,
      })
      .where(eq(admins.id, userId))
      .returning(publicColumns)
      .get();

    const before = c.get("user");
    await logEdit(c, {
      entity: "admin",
      entityId: userId,
      summary: "Edited their own profile",
      details: describeChanges(
        { name: before.name, email: before.email, avatar: before.avatar },
        { name: user.name, email: user.email, avatar: user.avatar },
        { name: "Name", email: "Email", avatar: "Photo" }
      ),
    });
    return c.json(user);
  })
  .put("/password", zodValidator(updatePasswordSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const { id: userId } = c.get("user");
    

    const user = await db
      .select()
      .from(admins)
      .where(eq(admins.id, userId))
      .get();
    if (!user) {
      return c.json({ error: "User not found" }, 404);
    }

    const isValid = await bcrypt.compare(data.currentPassword, user.password);
    if (!isValid) {
      return c.json({ error: "Current password is incorrect" }, 400);
    }

    const hashedPassword = await bcrypt.hash(data.newPassword, 10);
    await db
      .update(admins)
      .set({ password: hashedPassword })
      .where(eq(admins.id, userId))
      .run();

    await logActivity(c, {
      entity: "admin",
      entityId: userId,
      summary: "Changed their own password",
    });
    return c.json({ message: "Password updated successfully" });
  }).get("/organization", async (c) => {
    const db = c.get("db");
    const organizationId = c.get("user").organizationId;
    const organization = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .get();
    if (!organization) return c.json({ error: "Organization not found" }, 404);
    return c.json(organization);
  }).put("/organization", requireRole("controller"), zodValidator(updateOrganizationSchema), async (c) => {
    const data = c.req.valid("json");
    const db = c.get("db");
    const organizationId = c.get("user").organizationId;
    const organization = await db
      .update(organizations)
      .set({
        name: data.name,
        description: data.description,
      })
      .where(eq(organizations.id, organizationId))
      .returning()
      .get();
    if (!organization) return c.json({ error: "Organization not found" }, 404);
    await logActivity(c, {
      entity: "settings",
      summary: "Changed the organization",
      details: [`Name: ${organization.name}`],
    });
    return c.json(organization);
  });

  export default router