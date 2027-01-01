import { events, groupItems, items } from "@sports/database";
import { eq, inArray, sql } from "drizzle-orm";
import type { AppEnv } from "./api";

type Db = AppEnv["Variables"]["db"];

/** Matches the events an admin was given, or all without a limit. */
export const isOwnEvent = (eventIds: number[] | null) =>
  eventIds
    ? sql`${events.id} in (select value from json_each(${JSON.stringify(eventIds)}))`
    : undefined;

/**
 * Sub-queries for the ids an organization owns. Items and registrations carry no
 * organization id of their own; they belong to one through their event.
 */
export const orgEventIds = (db: Db, organizationId: number) =>
  db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.organizationId, organizationId));

export const orgItemIds = (db: Db, organizationId: number) =>
  db
    .select({ id: items.id })
    .from(items)
    .where(inArray(items.eventId, orgEventIds(db, organizationId)));

export const orgGroupItemIds = (db: Db, organizationId: number) =>
  db
    .select({ id: groupItems.id })
    .from(groupItems)
    .where(inArray(groupItems.eventId, orgEventIds(db, organizationId)));
