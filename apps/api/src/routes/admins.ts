import { admins, events } from "@sports/database";
import bcrypt from "bcryptjs";
import { and, eq, getTableColumns, inArray, isNull } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { describeChanges, logActivity, logEdit } from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import { hasRole, type Role } from "../lib/roles";

const roleSchema = z.enum(["rep", "manager", "controller", "super_admin"]);

/** The events an admin is kept to; null for the whole organization. */
const eventIdsSchema = z
  .array(z.number().int())
  .min(1, "Choose at least one event")
  .transform((ids) => [...new Set(ids)].sort((a, b) => a - b))
  .nullish();

const updateAdminSchema = z.object({
  role: roleSchema.optional(),
  eventIds: eventIdsSchema,
  isDisabled: z.boolean().optional(),
  description: z.string().nullish(),
  name: z.string().min(1).optional(),
  email: z.email().optional(),
});

const createAdminSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: roleSchema,
  eventIds: eventIdsSchema,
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
        inArray(admins.role, ["controller", "super_admin"]),
        isNull(admins.eventIds),
        isNull(admins.disabledAt)
      )
    )
    .all();
  return controllers.some((admin) => admin.id !== id);
};

/** Nobody may grant, or act on, a role above their own. */
const outranks = (user: { role: Role }, ...roles: Role[]) =>
  roles.some((role) => !hasRole(user.role, role));

type Db = AppEnv["Variables"]["db"];

/** The names of the events, for the log. Refuses events of somebody else. */
const nameEvents = async (db: Db, organizationId: number, ids: number[] | null) => {
  if (!ids) return "All";
  const rows = await db
    .select({ id: events.id, name: events.name })
    .from(events)
    .where(eq(events.organizationId, organizationId))
    .all();
  return ids
    .map((id) => {
      const event = rows.find((row) => row.id === id);
      if (!event) throw new HTTPException(400, { message: "Event not found" });
      return event.name;
    })
    .join(", ");
};

/** An admin with this role, kept to these events. */
const checkLimit = (role: Role, eventIds: number[] | null) => {
  if (eventIds && role === "super_admin") {
    throw new HTTPException(400, { message: "A super admin can't be limited to events" });
  }
};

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
    const eventIds = data.eventIds ?? null;
    checkLimit(data.role, eventIds);
    const eventNames = await nameEvents(db, user.organizationId, eventIds);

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
    await logActivity(c, {
      entity: "admin",
      entityId: admin.id,
      summary: `Added admin ${admin.name}`,
      details: [`Role: ${admin.role}`, `Events: ${eventNames}`],
    });
    return c.json(admin, 201);
  })
  .put("/:id", zodValidator(updateAdminSchema), async (c) => {
    const id = toId(c.req.param("id"));
    const { isDisabled, ...data } = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user");
    const isTarget = and(
      eq(admins.id, id),
      eq(admins.organizationId, user.organizationId)
    );

    const existingAdmin = await db
      .select(publicColumns)
      .from(admins)
      .where(isTarget)
      .get();
    if (!existingAdmin) return c.json({ error: "Admin not found" }, 404);
    const next = {
      role: data.role ?? existingAdmin.role,
      eventIds: data.eventIds === undefined ? existingAdmin.eventIds : data.eventIds,
      disabledAt:
        isDisabled === undefined
          ? existingAdmin.disabledAt
          : isDisabled
            ? (existingAdmin.disabledAt ?? new Date().toISOString())
            : null,
    };
    if (outranks(user, existingAdmin.role, next.role)) {
      return c.json(FORBIDDEN, 403);
    }
    checkLimit(next.role, next.eventIds);
    if (id === user.id && next.disabledAt) {
      return c.json({ error: "You can't disable your own account" }, 400);
    }
    const isFullController =
      hasRole(next.role, "controller") && !next.eventIds && !next.disabledAt;
    if (
      !isFullController &&
      !(await hasOtherController(db, user.organizationId, id))
    ) {
      return c.json(
        { error: "Somebody has to stay controller of all events" },
        400
      );
    }
    const [eventsBefore, eventsAfter] = await Promise.all([
      // Events deleted since were taken off the list, see the event route.
      nameEvents(db, user.organizationId, existingAdmin.eventIds),
      nameEvents(db, user.organizationId, next.eventIds),
    ]);

    const updatedAdmin = await db
      .update(admins)
      .set({ ...data, ...next })
      .where(isTarget)
      .returning(publicColumns)
      .get();
    await logEdit(c, {
      entity: "admin",
      entityId: id,
      summary: `Edited admin ${updatedAdmin.name}`,
      details: describeChanges(
        {
          ...existingAdmin,
          events: eventsBefore,
          login: existingAdmin.disabledAt ? "disabled" : "enabled",
        },
        {
          ...updatedAdmin,
          events: eventsAfter,
          login: updatedAdmin.disabledAt ? "disabled" : "enabled",
        },
        {
          name: "Name",
          email: "Email",
          role: "Role",
          events: "Events",
          login: "Login",
          description: "Description",
        }
      ),
    });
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
      .select({ role: admins.role, name: admins.name })
      .from(admins)
      .where(isTarget)
      .get();
    if (!existingAdmin) return c.json({ error: "Admin not found" }, 404);
    if (outranks(user, existingAdmin.role)) return c.json(FORBIDDEN, 403);
    if (!(await hasOtherController(db, user.organizationId, id))) {
      return c.json({ error: "Cannot delete the last controller" }, 400);
    }

    await db.delete(admins).where(isTarget);
    await logActivity(c, {
      entity: "admin",
      summary: `Deleted admin ${existingAdmin.name}`,
    });
    return c.json({ success: true });
  });

export default router;
