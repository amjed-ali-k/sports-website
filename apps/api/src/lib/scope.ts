import { events, groupItems, items } from "@sports/database";
import { eq, inArray } from "drizzle-orm";
import type { AppEnv } from "./api";

type Db = AppEnv["Variables"]["db"];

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
