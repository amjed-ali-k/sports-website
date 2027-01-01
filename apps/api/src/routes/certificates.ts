import { certificates, events } from "@sports/database";
import { and, eq, inArray, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { logActivity } from "../lib/activity";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import {
  achievementId,
  certificateTypeSchema,
  issueCertificate,
  issueCertificates,
  listAchievements,
  newCertGenSchema,
  type CertificateType,
} from "../lib/certificates";

type Db = AppEnv["Variables"]["db"];

const listCertificates = (
  db: Db,
  itemtype: "item" | "group-item",
  itemId: number,
  type: CertificateType
) =>
  db
    .select()
    .from(certificates)
    .where(
      and(
        eq(certificates.itemId, itemId),
        eq(certificates.itemtype, itemtype),
        eq(certificates.type, type)
      )
    )
    .all();

/** How many certificates one request prepares, to stay within a Worker's limits. */
const MAX_PREPARED = 40;

const prepareSchema = z.object({
  eventId: z.number().int(),
  certificates: z
    .array(newCertGenSchema.pick({ itemType: true, itemId: true, type: true, id: true }))
    .min(1)
    .max(MAX_PREPARED),
});

const findEvent = async (db: Db, organizationId: number, id: number) => {
  const event = await db
    .select({ name: events.name, templates: events.certificateTemplates })
    .from(events)
    .where(and(eq(events.id, id), eq(events.organizationId, organizationId)))
    .get();
  if (!event) throw new HTTPException(404, { message: "Event not found" });
  return event;
};

export const certificateRouter = hono()
  /** Everyone an event can print a certificate for. */
  .get("/printable/:eventId", async (c) => {
    const db = c.get("db");
    const eventId = toId(c.req.param("eventId"));
    const { templates } = await findEvent(db, c.get("user").organizationId, eventId);
    const types = certificateTypeSchema.options.filter((type) => templates?.[type]);
    const all = await listAchievements(db, eventId);
    return c.json({
      types,
      certificates: all.filter(
        // One that was issued keeps its own design.
        ({ type, key }) => key || types.includes(type)
      ),
    });
  })
  /** The designs to draw, in the order asked for. Issues those that are missing. */
  .post("/prepare", zodValidator(prepareSchema), async (c) => {
    const db = c.get("db");
    const { organizationId } = c.get("user");
    const { eventId, certificates: wanted } = c.req.valid("json");
    const event = await findEvent(db, organizationId, eventId);

    const all = new Map(
      (await listAchievements(db, eventId)).map((row) => [achievementId(row), row])
    );
    const chosen = [...new Set(wanted.map(achievementId))].map((id) => {
      const achievement = all.get(id);
      if (!achievement) {
        throw new HTTPException(409, {
          message: "The results changed meanwhile. Reload and try again",
        });
      }
      return achievement;
    });

    const missing = chosen.filter(({ key }) => !key);
    const issued = await issueCertificates(db, c.env, organizationId, eventId, missing);
    if (missing.length > 0) {
      const names = [...new Set(missing.map(({ itemName }) => itemName))];
      await logActivity(c, {
        entity: "certificate",
        summary: `Made ${missing.length} ${missing.length === 1 ? "certificate" : "certificates"} for ${event.name}`,
        details: [`Programs: ${names.join(", ")}`],
      });
    } else {
      c.set("isLogged", true);
    }

    const keys = chosen.flatMap(({ key }) => key ?? []);
    const existing = await db
      .select()
      .from(certificates)
      .where(inArray(certificates.key, sql`(select value from json_each(${JSON.stringify(keys)}))`))
      .all();
    const rows = new Map(
      [...existing, ...issued].map((row) => [
        achievementId({ ...row, itemType: row.itemtype, id: row.ref }),
        row,
      ])
    );
    return c.json(
      chosen.flatMap((achievement) => {
        const row = rows.get(achievementId(achievement));
        return row ? [{ key: row.key, data: row.data }] : [];
      })
    );
  })
  .get("/single/:type/:id", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    const cert = await c
      .get("db")
      .select()
      .from(certificates)
      .where(
        and(
          eq(certificates.ref, toId(c.req.param("id"))),
          eq(certificates.type, type.data)
        )
      )
      .get();
    if (!cert) return c.json({ error: "Certificates not found" }, 404);
    return c.json(cert);
  })
  .get("/all/:itemId/:type", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    return c.json(
      await listCertificates(
        c.get("db"),
        "item",
        toId(c.req.param("itemId")),
        type.data
      )
    );
  })
  .get("/allgroup/:itemId/:type", async (c) => {
    const type = certificateTypeSchema.safeParse(c.req.param("type"));
    if (!type.success) return c.json({ error: "Certificates not found" }, 404);
    return c.json(
      await listCertificates(
        c.get("db"),
        "group-item",
        toId(c.req.param("itemId")),
        type.data
      )
    );
  })
  .post("/new", zodValidator(newCertGenSchema), async (c) => {
    const details = c.req.valid("json");
    const certificate = await issueCertificate(
      c.get("db"),
      c.env,
      c.get("user").organizationId,
      details
    );
    const { reciptent } = certificate.data as { reciptent?: string };
    await logActivity(c, {
      entity: "certificate",
      program: { kind: details.itemType, id: details.itemId },
      summary: `Made a certificate for ${reciptent ?? "a participant"}`,
      details: [`Type: ${details.type}`],
    });
    return c.json(certificate);
  });
