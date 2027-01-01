import {
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  participants,
  registrations,
  results,
} from "@sports/database";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { AppEnv } from "./api";

const countOf = (column: SQLiteColumn, position: "first" | "second" | "third") =>
  sql<number>`sum(case when ${column} = ${position} then 1 else 0 end)`;

const EMPTY = { points: 0, first: 0, second: 0, third: 0 };

/** Points and prize counts of each section in an event, best section first. */
export const getEventResults = async (
  db: AppEnv["Variables"]["db"],
  eventId: number
) => {
  const [individual, group] = await Promise.all([
    db
      .select({
        sectionId: participants.sectionId,
        points: sql<number>`sum(${results.points})`,
        first: countOf(results.position, "first"),
        second: countOf(results.position, "second"),
        third: countOf(results.position, "third"),
      })
      .from(results)
      .innerJoin(registrations, eq(results.registrationId, registrations.id))
      .innerJoin(items, eq(registrations.itemId, items.id))
      .innerJoin(participants, eq(registrations.participantId, participants.id))
      .where(eq(items.eventId, eventId))
      .groupBy(participants.sectionId),
    db
      .select({
        sectionId: groupRegistrations.sectionId,
        points: sql<number>`sum(${groupResults.points})`,
        first: countOf(groupResults.position, "first"),
        second: countOf(groupResults.position, "second"),
        third: countOf(groupResults.position, "third"),
      })
      .from(groupResults)
      .innerJoin(
        groupRegistrations,
        eq(groupResults.groupRegistrationId, groupRegistrations.id)
      )
      .innerJoin(groupItems, eq(groupResults.groupItemId, groupItems.id))
      .where(
        and(
          eq(groupItems.eventId, eventId),
          isNotNull(groupRegistrations.sectionId)
        )
      )
      .groupBy(groupRegistrations.sectionId),
  ]);

  const pick = (rows: typeof group, sectionId: number | null) => {
    const row = rows.find((r) => r.sectionId === sectionId);
    if (!row) return EMPTY;
    const { points, first, second, third } = row;
    return { points, first, second, third };
  };

  const sectionIds = new Set(
    [...individual, ...group].map((row) => row.sectionId)
  );

  return [...sectionIds]
    .map((sectionId) => {
      const ind = pick(individual, sectionId);
      const grp = pick(group, sectionId);
      return {
        sectionId,
        totalPoints: ind.points + grp.points,
        individual: ind,
        group: grp,
      };
    })
    .sort((a, b) => b.totalPoints - a.totalPoints);
};
