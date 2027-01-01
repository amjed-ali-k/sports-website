import { admins } from "@sports/database";
import bcrypt from "bcryptjs";
import { and, eq, getTableColumns, inArray } from "drizzle-orm";
import { z } from "zod";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import { hasRole, type Role } from "../lib/roles";

const roleSchema = z.enum(["rep", "manager", "controller", "super_admin"]);

const updateAdminSchema = z.object({
  role: roleSchema,
  description: z.string().nullish(),
  name: z.string().min(1).optional(),
  email: z.email().optional(),
});

const createAdminSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: roleSchema,
  description: z.string().nullish(),
});

// The password hash must never leave the server.
const { password: _, ...publicColumns } = getTableColumns(admins);

/** Whether someone other than `id` could still manage the organization's admins. */
const hasOtherController = async (
  db: AppEnv["Variables"]["db"],
  organizationId: number,
  id: number
) => {
  const controllers = await db
    .select({ id: admins.id })
    .from(admins)
    .where(
      and(
        eq(admins.organizationId, organizationId),
        inArray(admins.role, ["controller", "super_admin"])
      )
    )
    .all();
  return controllers.some((admin) => admin.id !== id);
};

/** Nobody may grant, or act on, a role above their own. */
const outranks = (user: { role: Role }, ...roles: Role[]) =>
  roles.some((role) => !hasRole(user.role, role));

const FORBIDDEN = { error: "You can't manage an admin with a higher role" };

// Mounted behind requireRole("controller").
const router = hono()
  .get("/", async (c) => {
    const allAdmins = await c
      .get("db")
      .select(publicColumns)
      .from(admins)
      .where(eq(admins.organizationId, c.get("user").organizationId))
      .all();
    return c.json(allAdmins);
  })
  .post("/", zodValidator(createAdminSchema), async (c) => {
    const { password, ...data } = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user");

    if (outranks(user, data.role)) return c.json(FORBIDDEN, 403);

    const existingAdmin = await db
      .select({ id: admins.id })
      .from(admins)
      .where(eq(admins.email, data.email))
      .get();
    if (existingAdmin) {
      return c.json({ error: "Admin with this email already exists" }, 400);
    }

    const admin = await db
      .insert(admins)
      .values({
        ...data,
        password: await bcrypt.hash(password, 10),
        organizationId: user.organizationId,
      })
      .returning(publicColumns)
      .get();
    return c.json(admin, 201);
  })
  .put("/:id", zodValidator(updateAdminSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const data = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user");
    const isTarget = and(
      eq(admins.id, id),
      eq(admins.organizationId, user.organizationId)
    );

    const existingAdmin = await db
      .select({ role: admins.role })
      .from(admins)
      .where(isTarget)
      .get();
    if (!existingAdmin) return c.json({ error: "Admin not found" }, 404);
    if (outranks(user, existingAdmin.role, data.role)) {
      return c.json(FORBIDDEN, 403);
    }
    if (
      !hasRole(data.role, "controller") &&
      !(await hasOtherController(db, user.organizationId, id))
    ) {
      return c.json({ error: "Cannot demote the last controller" }, 400);
    }

    const updatedAdmin = await db
      .update(admins)
      .set(data)
      .where(isTarget)
      .returning(publicColumns)
      .get();
    return c.json(updatedAdmin);
  })
  .delete("/:id", async (c) => {
    const id = toId(c.req.param("id"));
    const db = c.get("db");
    const user = c.get("user");
    const isTarget = and(
      eq(admins.id, id),
      eq(admins.organizationId, user.organizationId)
    );

    const existingAdmin = await db
      .select({ role: admins.role })
      .from(admins)
      .where(isTarget)
      .get();
    if (!existingAdmin) return c.json({ error: "Admin not found" }, 404);
    if (outranks(user, existingAdmin.role)) return c.json(FORBIDDEN, 403);
    if (!(await hasOtherController(db, user.organizationId, id))) {
      return c.json({ error: "Cannot delete the last controller" }, 400);
    }

    await db.delete(admins).where(isTarget);
    return c.json({ success: true });
  });

export default router;
