import { pushFollows, pushSubscriptions } from "@sports/database";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { hono, zodValidator } from "../lib/api";
import { vapidKeys } from "../lib/alerts";
import { fromBase64Url, isPushEndpoint } from "../lib/web-push";

const MAX_FOLLOWS = 50;

const base64Url = (bytes: number) =>
  z
    .string()
    .max(200)
    .regex(/^[\w-]+$/)
    .refine((value) => {
      try {
        return fromBase64Url(value).length === bytes;
      } catch {
        return false;
      }
    }, "Invalid key");

const endpointSchema = z.string().max(1000).refine(isPushEndpoint, "Invalid endpoint");

const subjectSchema = {
  subject: z.enum(["section", "participant", "item", "group-item"]),
  subjectId: z.number().int().positive(),
};

const followSchema = z.object({
  endpoint: endpointSchema,
  p256dh: base64Url(65),
  auth: base64Url(16),
  language: z.enum(["en", "ml"]),
  ...subjectSchema,
});

const unfollowSchema = z.object({ endpoint: endpointSchema, ...subjectSchema });

/** A browser proves who it is by its endpoint, which only it and we know. */
export const pushPublicRouter = hono()
  .get("/key", (c) => c.json({ key: vapidKeys(c.env)?.publicKey ?? null }))
  .post("/follow", zodValidator(followSchema), async (c) => {
    if (!vapidKeys(c.env)) return c.json({ error: "Alerts are off" }, 503);
    const { subject, subjectId, ...subscription } = c.req.valid("json");
    const db = c.get("db");
    const { endpoint: _, ...changes } = subscription;
    const { id } = await db
      .insert(pushSubscriptions)
      .values(subscription)
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: changes })
      .returning({ id: pushSubscriptions.id })
      .get();
    if (
      (await db.$count(pushFollows, eq(pushFollows.subscriptionId, id))) >=
      MAX_FOLLOWS
    ) {
      return c.json({ error: "You follow too many things already" }, 400);
    }
    await db
      .insert(pushFollows)
      .values({ subscriptionId: id, subject, subjectId })
      .onConflictDoNothing();
    return c.json({ success: true });
  })
  .post("/unfollow", zodValidator(unfollowSchema), async (c) => {
    const { endpoint, subject, subjectId } = c.req.valid("json");
    const db = c.get("db");
    const subscription = await db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint))
      .get();
    if (subscription) {
      await db
        .delete(pushFollows)
        .where(
          and(
            eq(pushFollows.subscriptionId, subscription.id),
            eq(pushFollows.subject, subject),
            eq(pushFollows.subjectId, subjectId)
          )
        );
    }
    return c.json({ success: true });
  });
