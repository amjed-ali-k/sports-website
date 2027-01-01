import {
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  participants,
  registrations,
  results,
  sections,
} from "@sports/database";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { AppEnv } from "./api";
import { chestNoIn } from "./chest-numbers";

type Db = AppEnv["Variables"]["db"];
export type ProgramKind = "individual" | "group";

const PLACES = { first: 1, second: 2, third: 3 } as const;

/** What the public site shows of an item, whichever table it comes from. */
const programColumns = (table: typeof items | typeof groupItems) => ({
  id: table.id,
  name: table.name,
  gender: table.gender,
  status: table.status,
  startsAt: table.startsAt,
  venue: table.venue,
  markType: table.markType,
  pointsFirst: table.pointsFirst,
  pointsSecond: table.pointsSecond,
  pointsThird: table.pointsThird,
});

/** A prize, with one shape for a participant and for a group. */
const individualPrizes = (db: Db, where: SQL | undefined) =>
  db
    .select({
      id: results.id,
      programId: items.id,
      programName: items.name,
      gender: items.gender,
      markType: items.markType,
      position: results.position,
      points: results.points,
      mark: results.mark,
      name: participants.fullName,
      chestNo: chestNoIn(items.eventId),
      participantId: participants.id,
      sectionId: participants.sectionId,
      eventId: items.eventId,
      at: sql<number>`unixepoch(${results.createdAt})`.as("at"),
    })
    .from(results)
    .innerJoin(registrations, eq(registrations.id, results.registrationId))
    .innerJoin(items, eq(items.id, registrations.itemId))
    .innerJoin(participants, eq(participants.id, registrations.participantId))
    .where(where)
    .$dynamic();

const groupPrizes = (db: Db, where: SQL | undefined) =>
  db
    .select({
      id: groupResults.id,
      programId: groupItems.id,
      programName: groupItems.name,
      gender: groupItems.gender,
      markType: groupItems.markType,
      position: groupResults.position,
      points: groupResults.points,
      mark: groupResults.mark,
      name: sql<string>`coalesce(${groupRegistrations.name}, ${sections.name}, '')`,
      chestNo: sql<string | null>`null`,
      participantId: sql<number | null>`null`,
      sectionId: groupRegistrations.sectionId,
      eventId: groupItems.eventId,
      at: sql<number>`${groupResults.createdAt}`.as("at"),
    })
    .from(groupResults)
    .innerJoin(
      groupRegistrations,
      eq(groupRegistrations.id, groupResults.groupRegistrationId)
    )
    .innerJoin(groupItems, eq(groupItems.id, groupResults.groupItemId))
    .leftJoin(sections, eq(sections.id, groupRegistrations.sectionId))
    .where(where)
    .$dynamic();

/** Every item of an event with its entry count and winners (more than one on a tie). */
export const getPrograms = async (db: Db, eventId: number) => {
  const [individual, group, individualWinners, groupWinners] =
    await Promise.all([
      db
        .select({
          ...programColumns(items),
          entered: sql<number>`count(${registrations.id})`,
        })
        .from(items)
        .leftJoin(registrations, eq(registrations.itemId, items.id))
        .where(eq(items.eventId, eventId))
        .groupBy(items.id)
        .all(),
      db
        .select({
          ...programColumns(groupItems),
          entered: sql<number>`count(${groupRegistrations.id})`,
        })
        .from(groupItems)
        .leftJoin(
          groupRegistrations,
          eq(groupRegistrations.groupItemId, groupItems.id)
        )
        .where(eq(groupItems.eventId, eventId))
        .groupBy(groupItems.id)
        .all(),
      individualPrizes(
        db,
        and(eq(items.eventId, eventId), eq(results.position, "first"))
      ).all(),
      groupPrizes(
        db,
        and(eq(groupItems.eventId, eventId), eq(groupResults.position, "first"))
      ).all(),
    ]);

  type Prize = (typeof individualWinners)[number] | (typeof groupWinners)[number];
  const withWinners = <T extends { id: number }>(
    kind: ProgramKind,
    rows: T[],
    winners: Prize[]
  ) =>
    rows.map((row) => ({
      kind,
      ...row,
      winners: winners
        .filter((winner) => winner.programId === row.id)
        .map(({ name, chestNo, sectionId, participantId }) => ({
          name,
          chestNo,
          sectionId,
          participantId,
        })),
    }));

  return [
    ...withWinners("individual", individual, individualWinners),
    ...withWinners("group", group, groupWinners),
  ];
};

export const getLatestResults = async (
  db: Db,
  eventId: number,
  limit: number
) => {
  const [individual, group] = await Promise.all([
    individualPrizes(db, eq(items.eventId, eventId))
      .orderBy(desc(sql`at`), desc(results.id))
      .limit(limit)
      .all(),
    groupPrizes(db, eq(groupItems.eventId, eventId))
      .orderBy(desc(sql`at`), desc(groupResults.id))
      .limit(limit)
      .all(),
  ]);
  return [
    ...individual.map((row) => ({ kind: "individual" as const, ...row })),
    ...group.map((row) => ({ kind: "group" as const, ...row })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
};

/** An item with everyone who entered: winners first, then by chest number. */
export const getProgram = async (db: Db, kind: ProgramKind, id: number) => {
  if (kind === "individual") {
    const program = await db
      .select({ ...programColumns(items), eventId: items.eventId })
      .from(items)
      .where(eq(items.id, id))
      .get();
    if (!program) return null;
    const rows = await db
      .select({
        id: registrations.id,
        status: registrations.status,
        position: results.position,
        points: results.points,
        mark: results.mark,
        sectionId: participants.sectionId,
        member: {
          id: participants.id,
          name: participants.fullName,
          chestNo: chestNoIn(program.eventId),
        },
      })
      .from(registrations)
      .innerJoin(participants, eq(participants.id, registrations.participantId))
      .leftJoin(results, eq(results.registrationId, registrations.id))
      .where(eq(registrations.itemId, id))
      .orderBy(asc(sql`cast(${chestNoIn(program.eventId)} as integer)`))
      .all();
    return {
      program,
      entries: byPlace(
        rows.map(({ member, ...row }) => ({
          ...row,
          name: member.name,
          members: [member],
        }))
      ),
    };
  }

  const program = await db
    .select({ ...programColumns(groupItems), eventId: groupItems.eventId })
    .from(groupItems)
    .where(eq(groupItems.id, id))
    .get();
  if (!program) return null;
  const rows = await db
    .select({
      id: groupRegistrations.id,
      position: groupResults.position,
      points: groupResults.points,
      mark: groupResults.mark,
      sectionId: groupRegistrations.sectionId,
      name: sql<string>`coalesce(${groupRegistrations.name}, '')`,
      members: sql<string>`(
        select json_group_array(json_object(
          'id', ${participants.id},
          'name', ${participants.fullName},
          'chestNo', ${chestNoIn(program.eventId)}
        ))
        from json_each(${groupRegistrations.participantIds}) as member
        inner join ${participants} on ${participants.id} = member.value
      )`,
    })
    .from(groupRegistrations)
    .leftJoin(
      groupResults,
      eq(groupResults.groupRegistrationId, groupRegistrations.id)
    )
    .where(eq(groupRegistrations.groupItemId, id))
    .orderBy(asc(groupRegistrations.id))
    .all();
  return {
    program,
    entries: byPlace(
      rows.map((row) => ({
        ...row,
        status: "registered" as const,
        members: JSON.parse(row.members) as {
          id: number;
          name: string;
          chestNo: string | null;
        }[],
      }))
    ),
  };
};

const byPlace = <T extends { position: keyof typeof PLACES | null }>(
  entries: T[]
) =>
  entries.toSorted(
    (a, b) =>
      (a.position ? PLACES[a.position] : 4) -
      (b.position ? PLACES[b.position] : 4)
  );

/**
 * The best measured result of each program over all events. Programs are
 * matched by name and gender, as every event has items of its own.
 */
export const getRecords = async (db: Db) => {
  const [individual, group] = await Promise.all([
    individualPrizes(
      db,
      sql`${results.mark} is not null and ${items.markType} is not null`
    ).all(),
    groupPrizes(
      db,
      sql`${groupResults.mark} is not null and ${groupItems.markType} is not null`
    ).all(),
  ]);

  type Mark = (
    | ({ kind: "individual" } & (typeof individual)[number])
    | ({ kind: "group" } & (typeof group)[number])
  ) & { mark: number; markType: "time" | "distance" };
  const best = new Map<string, Mark>();
  for (const row of [
    ...individual.map((r) => ({ kind: "individual" as const, ...r })),
    ...group.map((r) => ({ kind: "group" as const, ...r })),
  ] as Mark[]) {
    const key = [
      row.kind,
      row.programName.trim().toLowerCase(),
      row.gender,
      row.markType,
    ].join("|");
    const current = best.get(key);
    const isBetter =
      !current ||
      (row.markType === "time"
        ? row.mark < current.mark
        : row.mark > current.mark) ||
      // Whoever did it first keeps the record.
      (row.mark === current.mark && row.at < current.at);
    if (isBetter) best.set(key, row);
  }
  return [...best.values()].sort((a, b) =>
    a.programName.localeCompare(b.programName, "en", { numeric: true })
  );
};
