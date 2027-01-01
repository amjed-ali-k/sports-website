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
import { and, desc, eq, or, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { sign } from "hono/jwt";
import { v7 as uuid } from "uuid";
import { z } from "zod";
import type { AppEnv } from "./api";
import { chestNoIn } from "./chest-numbers";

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

/** Something a participant may have a certificate for, and its key if it was issued. */
export type Achievement = {
  itemType: "item" | "group-item";
  itemId: number;
  itemName: string;
  type: CertificateType;
  /** What the certificate is for, see `id` of `newCertGenSchema`. */
  id: number;
  participantId: number;
  name: string;
  chestNo: string | null;
  sectionId: number;
  key: string | null;
};

const TYPES = certificateTypeSchema.options;

/** Everything an event, or one of its programs, has certificates for. */
export const listAchievements = async (
  db: Db,
  eventId: number,
  program?: { itemType: "item" | "group-item"; itemId: number }
): Promise<Achievement[]> => {
  const isWanted = (type: "item" | "group-item") =>
    !program || program.itemType === type;
  const person = {
    participantId: participants.id,
    name: participants.fullName,
    chestNo: chestNoIn(eventId),
    sectionId: participants.sectionId,
  };

  const [individual, group, issued] = await Promise.all([
    isWanted("item")
      ? db
          .select({
            ...person,
            itemId: items.id,
            itemName: items.name,
            registrationId: registrations.id,
            status: registrations.status,
            resultId: results.id,
            position: results.position,
          })
          .from(registrations)
          .innerJoin(items, eq(items.id, registrations.itemId))
          .innerJoin(participants, eq(participants.id, registrations.participantId))
          .leftJoin(results, eq(results.registrationId, registrations.id))
          .where(
            and(
              eq(items.eventId, eventId),
              program && eq(items.id, program.itemId)
            )
          )
          .all()
      : [],
    isWanted("group-item")
      ? db
          .select({
            ...person,
            itemId: groupItems.id,
            itemName: groupItems.name,
            position: groupResults.position,
          })
          .from(groupRegistrations)
          .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
          .innerJoin(
            participants,
            sql`${participants.id} in (select value from json_each(${groupRegistrations.participantIds}))`
          )
          .leftJoin(
            groupResults,
            eq(groupResults.groupRegistrationId, groupRegistrations.id)
          )
          .where(
            and(
              eq(groupItems.eventId, eventId),
              program && eq(groupItems.id, program.itemId)
            )
          )
          .all()
      : [],
    db
      .select({
        key: certificates.key,
        itemType: certificates.itemtype,
        itemId: certificates.itemId,
        type: certificates.type,
        id: certificates.ref,
      })
      .from(certificates)
      .where(
        or(
          and(
            eq(certificates.itemtype, "item"),
            sql`${certificates.itemId} in (select ${items.id} from ${items} where ${items.eventId} = ${eventId})`
          ),
          and(
            eq(certificates.itemtype, "group-item"),
            sql`${certificates.itemId} in (select ${groupItems.id} from ${groupItems} where ${groupItems.eventId} = ${eventId})`
          )
        )
      )
      .orderBy(desc(certificates.id))
      .all(),
  ]);

  // Newest first, so that the first certificate that was issued stays.
  const keys = new Map(issued.map((row) => [achievementId(row), row.key]));
  const all = new Map<string, Achievement>();
  const add = (row: Omit<Achievement, "key">) => {
    const id = achievementId(row);
    // Somebody may be in two groups of one program.
    if (!all.has(id)) all.set(id, { ...row, key: keys.get(id) ?? null });
  };

  for (const { registrationId, resultId, status, position, ...row } of individual) {
    if (position && resultId) {
      add({ ...row, itemType: "item", type: position, id: resultId });
    }
    if (status === "participated") {
      add({ ...row, itemType: "item", type: "participation", id: registrationId });
    }
  }
  for (const { position, ...row } of group) {
    const base = { ...row, itemType: "group-item" as const, id: row.participantId };
    if (position) add({ ...base, type: position });
    add({ ...base, type: "participation" });
  }
  return [...all.values()].sort(
    (a, b) =>
      a.itemName.localeCompare(b.itemName, "en", { numeric: true }) ||
      a.itemType.localeCompare(b.itemType) ||
      a.itemId - b.itemId ||
      TYPES.indexOf(a.type) - TYPES.indexOf(b.type) ||
      Number(a.chestNo) - Number(b.chestNo)
  );
};

export const achievementId = (row: {
  itemType: string | null;
  itemId: number | null;
  type: string | null;
  id: number | null;
}) => [row.itemType, row.itemId, row.type, row.id].join("|");

/** As many rows as fit in one statement: D1 takes 100 parameters. */
const ROWS_PER_INSERT = 12;

/** Issues certificates through the certificate service, all or none. */
export const issueCertificates = async (
  db: Db,
  env: AppEnv["Bindings"],
  organizationId: number,
  eventId: number,
  achievements: Achievement[]
) => {
  if (achievements.length === 0) return [];
  const event = await db
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .get();
  if (!event) throw new HTTPException(404, { message: "Event not found" });
  const [sectionRows, individualPoints, groupPoints] = await Promise.all([
    db.select({ id: sections.id, name: sections.name }).from(sections).all(),
    ...[items, groupItems].map((table) =>
      db
        .select({
          id: table.id,
          first: table.pointsFirst,
          second: table.pointsSecond,
          third: table.pointsThird,
        })
        .from(table)
        .where(eq(table.eventId, eventId))
        .all()
    ),
  ]);

  const rows = achievements.map((achievement) => {
    const { type, itemName, name } = achievement;
    const template = event.certificateTemplates?.[type];
    if (!template) {
      throw new HTTPException(404, { message: "Certificate template not found" });
    }
    const points = (
      achievement.itemType === "item" ? individualPoints : groupPoints
    ).find(({ id }) => id === achievement.itemId);
    const sectionName =
      sectionRows.find(({ id }) => id === achievement.sectionId)?.name ?? "";
    const id = uuid();
    const values = {
      date: format(new Date(), "dd-MM-yyyy"),
      eventName: event.name,
      itemName,
      name,
      position: type,
      points: type === "participation" ? "" : String(points?.[type] ?? ""),
      id,
      sectionName,
    };
    const data = {
      ...template,
      certificateElements: template.certificateElements.map((element) =>
        element.variable ? { ...element, text: values[element.variable] } : element
      ),
      id,
      reciptent: name,
      reciptentDescription: sectionName,
      issuedFor: type,
      issuedForDescription:
        type === "participation"
          ? `Participation in ${itemName} at ${event.name}.`
          : `Achieving ${type} prize in ${itemName} at ${event.name}.`,
      issuer: event.issuer || template.issuer,
      issuerDescription: event.issuerDescription || template.issuerDescription,
    };
    return {
      key: id,
      data,
      itemId: achievement.itemId,
      type,
      ref: achievement.id,
      itemtype: achievement.itemType,
    };
  });

  await sendToService(env, rows.map(({ data }) => data));

  const inserts = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
    inserts.push(
      db.insert(certificates).values(rows.slice(i, i + ROWS_PER_INSERT)).returning()
    );
  }
  const [first, ...rest] = inserts;
  return (await db.batch([first, ...rest])).flat();
};

/** The service keeps the certificates that the QR codes and links lead to. */
const sendToService = async (env: AppEnv["Bindings"], bodies: object[]) => {
  if (!env.CERT_API || !env.CERT_KEY) {
    throw new HTTPException(500, { message: "Certificate service is not configured" });
  }
  // One is sent the way it always was, which every version of the service takes.
  const isSingle = bodies.length === 1;
  try {
    const data = await sign(
      {
        ...(isSingle ? bodies[0] : { certificates: bodies }),
        iat: Math.floor(Date.now() / 1000),
      },
      env.CERT_KEY,
      "HS256"
    );
    const response = await fetch(
      `${env.CERT_API}/${isSingle ? "generate-cert" : "generate-certs"}`,
      {
        method: "PUT",
        body: JSON.stringify({ data }),
        headers: { "Content-Type": "application/json" },
      }
    );
    if (!response.ok) {
      throw new Error(`Certificate service answered ${response.status}`);
    }
  } catch (error) {
    console.error(error);
    throw new HTTPException(502, { message: "Certificate generation failed" });
  }
};

/**
 * Issues a certificate, or returns the one that was issued before.
 */
export const issueCertificate = async (
  db: Db,
  env: AppEnv["Bindings"],
  organizationId: number,
  { itemType, itemId, ...details }: z.infer<typeof newCertGenSchema>
) => {
  const table = itemType === "item" ? items : groupItems;
  const program = await db
    .select({ eventId: table.eventId })
    .from(table)
    .innerJoin(events, eq(events.id, table.eventId))
    .where(and(eq(table.id, itemId), eq(events.organizationId, organizationId)))
    .get();
  if (!program) throw new HTTPException(404, { message: "Program not found" });

  const achievement = (
    await listAchievements(db, program.eventId, { itemType, itemId })
  ).find(
    (row) =>
      row.type === details.type &&
      row.id === details.id &&
      row.participantId === details.participantId
  );
  if (!achievement) {
    throw new HTTPException(400, { message: "Participant is not entitled to this certificate" });
  }

  // Generating again must not issue a second certificate for the same thing.
  const existing =
    achievement.key &&
    (await db
      .select()
      .from(certificates)
      .where(eq(certificates.key, achievement.key))
      .get());
  if (existing) return existing;
  const [issued] = await issueCertificates(db, env, organizationId, program.eventId, [
    achievement,
  ]);
  return issued;
};
