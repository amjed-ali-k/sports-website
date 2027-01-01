import { admins } from "@sports/database";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { verify } from "hono/jwt";
import type { AppEnv } from "../lib/api";
import { hasRole, type Role } from "../lib/roles";

export const DISABLED = "This account is disabled. Ask a controller to enable it";

/**
 * Authenticates the bearer token. The admin is re-read from the database so that
 * a removed, disabled or demoted admin loses access at once, not when the token expires.
 */
export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = /^Bearer (.+)$/.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!token) {
    throw new HTTPException(401, { message: "Unauthorized" });
  }

  let id: unknown;
  try {
    // verify() also rejects expired tokens.
    ({ id } = await verify(token, c.env.JWT_SECRET, "HS256"));
  } catch {
    throw new HTTPException(401, { message: "Invalid or expired token" });
  }

  const admin =
    typeof id === "number"
      ? await c
          .get("db")
          .select({
            id: admins.id,
            email: admins.email,
            name: admins.name,
            role: admins.role,
            avatar: admins.avatar,
            organizationId: admins.organizationId,
            eventIds: admins.eventIds,
            disabledAt: admins.disabledAt,
          })
          .from(admins)
          .where(eq(admins.id, id))
          .get()
      : undefined;
  if (!admin) {
    throw new HTTPException(401, { message: "Unauthorized" });
  }

  const { disabledAt, ...user } = admin;
  if (disabledAt) throw new HTTPException(401, { message: DISABLED });

  c.set("user", user);
  await next();
});

/** Rejects admins below the given role. Must run after `authMiddleware`. */
export const requireRole = (required: Role) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!hasRole(c.get("user").role, required)) {
      throw new HTTPException(403, {
        message: "You don't have permission to perform this action",
      });
    }
    await next();
  });
