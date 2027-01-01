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
  sections,
} from "@sports/database";
import { format } from "date-fns/format";
import { and, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { sign } from "hono/jwt";
import { v7 as uuid } from "uuid";
import { z } from "zod";
import type { AppEnv } from "./api";

type Db = AppEnv["Variables"]["db"];

export const certificateTypeSchema = z.enum([
  "participation",
  "first",
  "second",
  "third",
]);
export type CertificateType = z.infer<typeof certificateTypeSchema>;

export const newCertGenSchema = z.object({
  itemId: z.number(),
  /**
   * What the certificate is for. Individual items: the registration id for a
   * participation certificate, the result id for a prize. Group items: the
   * participant id.
   */
  id: z.number(),
  type: certificateTypeSchema,
  participantId: z.number(),
  itemType: z.enum(["item", "group-item"]),
});

/** Whether the participant really took part in, or won, what is being certified. */
const isEntitled = async (
  db: Db,
  details: z.infer<typeof newCertGenSchema>
): Promise<boolean> => {
  const { id, itemId, participantId, type } = details;

  if (details.itemType === "item") {
    const isOwnRegistration = and(
      eq(registrations.itemId, itemId),
      eq(registrations.participantId, participantId)
    );
    if (type === "participation") {
      const count = await db.$count(
        registrations,
        and(
          isOwnRegistration,
          eq(registrations.id, id),
          eq(registrations.status, "participated")
        )
      );
      return count > 0;
    }
    const result = await db
      .select({ id: results.id })
      .from(results)
      .innerJoin(registrations, eq(registrations.id, results.registrationId))
      .where(
        and(isOwnRegistration, eq(results.id, id), eq(results.position, type))
      )
      .get();
    return !!result;
  }

  if (id !== participantId) return false;
  const groups = await db
    .select({ position: groupResults.position })
    .from(groupRegistrations)
    .leftJoin(
      groupResults,
      eq(groupResults.groupRegistrationId, groupRegistrations.id)
    )
    .where(
      and(
        eq(groupRegistrations.groupItemId, itemId),
        sql`exists (select 1 from json_each(${groupRegistrations.participantIds}) where value = ${participantId})`
      )
    )
    .all();
  return groups.some(
    (group) => type === "participation" || group.position === type
  );
};

/**
 * Issues a certificate through the certificate service, or returns the one that
 * was issued before.
 */
export const issueCertificate = async (
  db: Db,
  env: AppEnv["Bindings"],
  organizationId: number,
  details: z.infer<typeof newCertGenSchema>
) => {
  const table = details.itemType === "item" ? items : groupItems;
  const found = await db
    .select({
      item: {
        id: table.id,
        name: table.name,
        first: table.pointsFirst,
        second: table.pointsSecond,
        third: table.pointsThird,
      },
      event: events,
    })
    .from(table)
    .innerJoin(events, eq(events.id, table.eventId))
    .where(
      and(
        eq(table.id, details.itemId),
        eq(events.organizationId, organizationId)
      )
    )
    .get();
  if (!found) throw new HTTPException(404, { message: "Item not found" });
  const { item, event } = found;

  const template = event.certificateTemplates?.[details.type];
  if (!template) {
    throw new HTTPException(404, { message: "Certificate template not found" });
  }

  const participant = await db
    .select({ name: participants.fullName, sectionName: sections.name })
    .from(participants)
    .innerJoin(sections, eq(sections.id, participants.sectionId))
    .where(
      and(
        eq(participants.id, details.participantId),
        eq(participants.organizationId, organizationId)
      )
    )
    .get();
  if (!participant) throw new HTTPException(404, { message: "Participant not found" });

  if (!(await isEntitled(db, details))) {
    throw new HTTPException(400, { message: "Participant is not entitled to this certificate" });
  }

  // Generating again must not issue a second certificate for the same thing.
  const existing = await db
    .select()
    .from(certificates)
    .where(
      and(
        eq(certificates.itemtype, details.itemType),
        eq(certificates.itemId, item.id),
        eq(certificates.type, details.type),
        eq(certificates.ref, details.id)
      )
    )
    .get();
  if (existing) return existing;

  const id = uuid();
  const values = {
    date: format(new Date(), "dd-MM-yyyy"),
    eventName: event.name,
    itemName: item.name,
    name: participant.name,
    position: details.type,
    points:
      details.type === "participation" ? "" : String(item[details.type]),
    id,
    sectionName: participant.sectionName,
  };

  const body = {
    ...template,
    certificateElements: template.certificateElements.map((element) =>
      element.variable
        ? { ...element, text: values[element.variable] }
        : element
    ),
    id,
    reciptent: participant.name,
    reciptentDescription: participant.sectionName,
    issuedFor: details.type,
    issuedForDescription:
      details.type === "participation"
        ? `Participation in ${item.name} at ${event.name}.`
        : `Achieving ${details.type} prize in ${item.name} at ${event.name}.`,
    issuer: event.issuer || template.issuer,
    issuerDescription: event.issuerDescription || template.issuerDescription,
  };

  if (!env.CERT_API || !env.CERT_KEY) {
    throw new HTTPException(500, { message: "Certificate service is not configured" });
  }
  try {
    const data = await sign(
      { ...body, iat: Math.floor(Date.now() / 1000) },
      env.CERT_KEY,
      "HS256"
    );
    const response = await fetch(`${env.CERT_API}/generate-cert`, {
      method: "PUT",
      body: JSON.stringify({ data }),
      headers: { "Content-Type": "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Certificate service answered ${response.status}`);
    }
  } catch (error) {
    console.error(error);
    throw new HTTPException(502, { message: "Certificate generation failed" });
  }

  const cert = await db
    .insert(certificates)
    .values({
      key: id,
      data: body,
      itemId: item.id,
      type: details.type,
      ref: details.id,
      itemtype: details.itemType,
    })
    .returning()
    .get();
  return cert;
};
