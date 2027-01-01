import {
  certificates,
  events,
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  participants,
  registrations,
  results,
} from "@sports/database";
import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { hono, toId, zodValidator, type AppEnv } from "../lib/api";
import {
  certificateTypeSchema,
  issueCertificate,
  type CertificateType,
} from "../lib/certificates";
import { isInEvent } from "./participants";

type Db = AppEnv["Variables"]["db"];

type Entitlement = {
  itemType: "item" | "group-item";
  itemId: number;
  itemName: string;
  type: CertificateType;
  /** What the certificate refers to, see `newCertGenSchema`. */
  ref: number;
};

const TYPES: CertificateType[] = ["first", "second", "third", "participation"];

/**
 * Certificates a participant may have for an event. Only finished items count,
 * so that nobody downloads a prize that is still being corrected.
 */
const findEntitlements = async (db: Db, eventId: number, chestNo: string) => {
  const event = await db
    .select({
      organizationId: events.organizationId,
      templates: events.certificateTemplates,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .get();
  const participant = await db
    .select({
      id: participants.id,
      name: participants.fullName,
      chestNo: participants.chestNo,
      sectionId: participants.sectionId,
    })
    .from(participants)
    .where(and(eq(participants.chestNo, chestNo), isInEvent(eventId)))
    .get();
  if (!event || !participant) {
    throw new HTTPException(404, { message: "Chest number not found" });
  }

  const [individual, group] = await Promise.all([
    db
      .select({
        itemId: items.id,
        itemName: items.name,
        registrationId: registrations.id,
        status: registrations.status,
        resultId: results.id,
        position: results.position,
      })
      .from(registrations)
      .innerJoin(items, eq(items.id, registrations.itemId))
      .leftJoin(results, eq(results.registrationId, registrations.id))
      .where(
        and(
          eq(registrations.participantId, participant.id),
          eq(items.eventId, eventId),
          eq(items.status, "finished")
        )
      )
      .all(),
    db
      .select({
        itemId: groupItems.id,
        itemName: groupItems.name,
        position: groupResults.position,
      })
      .from(groupRegistrations)
      .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
      .leftJoin(
        groupResults,
        eq(groupResults.groupRegistrationId, groupRegistrations.id)
      )
      .where(
        and(
          eq(groupItems.eventId, eventId),
          eq(groupItems.status, "finished"),
          sql`exists (select 1 from json_each(${groupRegistrations.participantIds}) where value = ${participant.id})`
        )
      )
      .all(),
  ]);

  const all: Entitlement[] = [];
  for (const row of individual) {
    const base = { itemType: "item" as const, itemId: row.itemId, itemName: row.itemName };
    if (row.position && row.resultId) {
      all.push({ ...base, type: row.position, ref: row.resultId });
    }
    if (row.status === "participated") {
      all.push({ ...base, type: "participation", ref: row.registrationId });
    }
  }
  for (const row of group) {
    const base = {
      itemType: "group-item" as const,
      itemId: row.itemId,
      itemName: row.itemName,
      ref: participant.id,
    };
    if (row.position) all.push({ ...base, type: row.position });
    all.push({ ...base, type: "participation" });
  }

  return {
    organizationId: event.organizationId,
    participant,
    entitlements: all
      .filter(({ type }) => event.templates?.[type])
      .sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type)),
  };
};

const issueSchema = z.object({
  eventId: z.number().int(),
  chestNo: z.string().min(1),
  itemType: z.enum(["item", "group-item"]),
  itemId: z.number().int(),
  type: certificateTypeSchema,
});

export const certificatePublicRouter = hono()
  .get("/find/:eventId/:chestNo", async (c) => {
    const { participant, entitlements } = await findEntitlements(
      c.get("db"),
      toId(c.req.param("eventId")),
      c.req.param("chestNo").trim()
    );
    return c.json({
      participant,
      certificates: entitlements.map(({ ref: _, ...rest }) => rest),
    });
  })
  .post("/issue", zodValidator(issueSchema), async (c) => {
    const { eventId, chestNo, ...wanted } = c.req.valid("json");
    const db = c.get("db");
    const { organizationId, participant, entitlements } =
      await findEntitlements(db, eventId, chestNo.trim());
    const match = entitlements.find(
      (row) =>
        row.itemType === wanted.itemType &&
        row.itemId === wanted.itemId &&
        row.type === wanted.type
    );
    if (!match) return c.json({ error: "Certificate not found" }, 404);

    const { key } = await issueCertificate(db, c.env, organizationId, {
      id: match.ref,
      itemId: match.itemId,
      itemType: match.itemType,
      type: match.type,
      participantId: participant.id,
    });
    return c.json({ key });
  })
  /** The drawn certificate. Its service doesn't let browsers on other sites read it. */
  .get("/image/:key", async (c) => {
    const key = c.req.param("key");
    const isKnown = await c
      .get("db")
      .$count(certificates, eq(certificates.key, key));
    if (!isKnown) return c.json({ error: "Certificate not found" }, 404);
    const image = await fetch(
      `${c.env.CERT_API}/cert/${encodeURIComponent(key)}/image.svg`
    );
    if (!image.ok) {
      console.error(`Certificate service answered ${image.status}`);
      return c.json({ error: "Certificate image is not available" }, 502);
    }
    return new Response(await image.text(), {
      headers: {
        "Content-Type": "image/svg+xml",
        // Opened by itself, an SVG could run scripts on the API's domain.
        "Content-Security-Policy":
          "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      },
    });
  })
  .get("/verify/:key", async (c) => {
    const certificate = await c
      .get("db")
      .select({
        type: certificates.type,
        createdAt: certificates.createdAt,
        data: certificates.data,
      })
      .from(certificates)
      .where(eq(certificates.key, c.req.param("key")))
      .get();
    if (!certificate) return c.json({ error: "Certificate not found" }, 404);
    // Stored by `issueCertificate`, including its spelling.
    const data = certificate.data as {
      reciptent?: string;
      reciptentDescription?: string;
      issuedForDescription?: string;
      issuer?: string | null;
    };
    return c.json({
      type: certificate.type,
      issuedAt: `${certificate.createdAt.replace(" ", "T")}Z`,
      name: data.reciptent ?? "",
      section: data.reciptentDescription ?? "",
      description: data.issuedForDescription ?? "",
      issuer: data.issuer ?? null,
    });
  });
