import { eq } from "drizzle-orm";
import { sign } from "hono/jwt";
import { z } from "zod";
import { admins, organizations } from "@sports/database";
import bcrypt from "bcryptjs";
import { hono, zodValidator } from "../lib/api";
import { authMiddleware, DISABLED } from "../middleware/auth";

const loginSchema = z.object({
  email: z.string(),
  password: z.string(),
});

const createAdminSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
  name: z.string(),
  role: z.enum(["rep", "manager", "controller"]),
  orgName: z.string(),
  orgDescription: z.string().nullish(),
});

const auth = hono()
  .post("/login", zodValidator(loginSchema), async (c) => {
    const { email, password } = c.req.valid("json");
    const admin = await c
      .get("db")
      .select()
      .from(admins)
      .where(eq(admins.email, email))
      .get();

    if (!admin) {
      return c.json({ message: "Invalid credentials" }, 401);
    }

    const isValidPassword = await bcrypt.compare(password, admin.password);
    if (!isValidPassword) {
      return c.json({ message: "Invalid credentials" }, 401);
    }

    if (admin.disabledAt) return c.json({ message: DISABLED }, 403);

    // Token expires in 24 hours
    const exp = Math.floor(Date.now() / 1000) + 24 * 60 * 60;

    const token = await sign(
      {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        organizationId: admin.organizationId,
        avatar: admin.avatar,
        eventIds: admin.eventIds,
        exp,
      },
      c.env.JWT_SECRET,
      "HS256"
    );

    return c.json({ token });
  })
  .post("/setup", zodValidator(createAdminSchema), async (c) => {
    // Only allow setup if no admins exist
    const db = c.get("db");
    const existingAdmins = await db.select().from(admins).limit(1);
    if (existingAdmins.length > 0) {
      return c.json({ message: "Setup already completed" }, 400);
    }

    const { email, password, name, role, orgName, orgDescription } =
      c.req.valid("json");

    // Only allow creating controller during setup
    if (role !== "controller") {
      return c.json({ message: "Initial admin must be a controller" }, 400);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [org] = await db
      .insert(organizations)
      .values({
        name: orgName,
        description: orgDescription,
      })
      .returning();

    const [admin] = await c
      .get("db")
      .insert(admins)
      .values({
        email,
        password: hashedPassword,
        name,
        role,
        organizationId: org.id,
      })
      .returning();

    return c.json({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    });
  })
  .post("/logout", async (c) => {
    // Since we're using JWT, we don't need to do anything server-side
    // The client will handle removing the token
    return c.json({ message: "Logged out successfully" });
  })
  // Current details of the signed-in admin; the token only has those at login.
  .get("/me", authMiddleware, (c) => c.json(c.get("user")));

export default auth;
