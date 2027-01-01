import {
  groupItems,
  groupRegistrations,
  groupResults,
  items,
  registrations,
  results,
} from "@sports/database";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../lib/api";

type Db = AppEnv["Variables"]["db"];
type Body = Record<string, unknown>;
/** The event of something, or undefined if there is no such thing. */
type Find = (db: Db, id: number) => Promise<number | undefined>;

const ofEvent: Find = async (_, id) => id;

const ofItem: Find = async (db, id) =>
  (await db.select({ id: items.eventId }).from(items).where(eq(items.id, id)).get())?.id;

const ofGroupItem: Find = async (db, id) =>
  (
    await db
      .select({ id: groupItems.eventId })
      .from(groupItems)
      .where(eq(groupItems.id, id))
      .get()
  )?.id;

const ofRegistration: Find = async (db, id) =>
  (
    await db
      .select({ id: items.eventId })
      .from(registrations)
      .innerJoin(items, eq(items.id, registrations.itemId))
      .where(eq(registrations.id, id))
      .get()
  )?.id;

const ofGroupRegistration: Find = async (db, id) =>
  (
    await db
      .select({ id: groupItems.eventId })
      .from(groupRegistrations)
      .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
      .where(eq(groupRegistrations.id, id))
      .get()
  )?.id;

const ofResult: Find = async (db, id) =>
  (
    await db
      .select({ id: items.eventId })
      .from(results)
      .innerJoin(registrations, eq(registrations.id, results.registrationId))
      .innerJoin(items, eq(items.id, registrations.itemId))
      .where(eq(results.id, id))
      .get()
  )?.id;

const ofGroupResult: Find = async (db, id) =>
  (
    await db
      .select({ id: groupItems.eventId })
      .from(groupResults)
      .innerJoin(groupItems, eq(groupItems.id, groupResults.groupItemId))
      .where(eq(groupResults.id, id))
      .get()
  )?.id;

const ofKind = (kind: unknown) => (kind === "group-item" ? ofGroupItem : ofItem);

/** What a request changes: each of these has to be in one of the admin's events. */
type Targets = (match: string[], body: Body) => [Find, unknown][];

const given = (find: Find, id: unknown): [Find, unknown][] =>
  id === undefined ? [] : [[find, id]];

/** The changes an admin of some events can make. Any other is refused. */
const RULES: [method: RegExp, path: RegExp, targets: Targets][] = [
  [/^PUT$/, /^\/profile\/(?:profile|password)$/, () => []],
  // Pictures for an event. Uploading changes nothing by itself.
  [/^POST$/, /^\/file\/upload-image$/, () => []],
  [/^PUT$/, /^\/events\/(\d+)$/, ([id]) => [[ofEvent, id]]],
  [/^POST$/, /^\/items$/, (_, body) => [[ofEvent, body.eventId]]],
  [
    /^(?:PUT|DELETE)$/,
    /^\/items\/(\d+)$/,
    ([id], body) => [[ofItem, id], ...given(ofEvent, body.eventId)],
  ],
  [/^POST$/, /^\/groups\/items$/, (_, body) => [[ofEvent, body.eventId]]],
  [
    /^(?:PUT|DELETE)$/,
    /^\/groups\/items\/(\d+)$/,
    ([id], body) => [[ofGroupItem, id], ...given(ofEvent, body.eventId)],
  ],
  [/^POST$/, /^\/registrations$/, (_, body) => [[ofItem, body.itemId]]],
  [
    /^(?:PUT|PATCH|DELETE)$/,
    /^\/registrations\/(\d+)(?:\/status)?$/,
    ([id]) => [[ofRegistration, id]],
  ],
  [
    /^POST$/,
    /^\/groups\/registrations$/,
    (_, body) => [[ofGroupItem, body.groupItemId]],
  ],
  [
    /^(?:PUT|DELETE)$/,
    /^\/groups\/registrations\/(\d+)$/,
    ([id]) => [[ofGroupRegistration, id]],
  ],
  [
    /^POST$/,
    /^\/results$/,
    (_, body) => [
      [ofItem, body.itemId],
      [ofRegistration, body.registrationId],
    ],
  ],
  [
    /^(?:PUT|DELETE)$/,
    /^\/results\/(\d+)$/,
    ([id], body) => [[ofResult, id], ...given(ofRegistration, body.registrationId)],
  ],
  [
    /^POST$/,
    /^\/groups\/results$/,
    (_, body) => [[ofGroupRegistration, body.groupRegistrationId]],
  ],
  [/^DELETE$/, /^\/groups\/results\/(\d+)$/, ([id]) => [[ofGroupResult, id]]],
  [/^PUT$/, /^\/scores\/(item|group-item)\/(\d+)$/, ([kind, id]) => [[ofKind(kind), id]]],
  [
    /^POST$/,
    /^\/certificates\/new$/,
    (_, body) => [[ofKind(body.itemType), body.itemId]],
  ],
  [
    /^(?:PUT|POST)$/,
    /^\/chest-numbers\/(\d+)\/(?:\d+|copy)$/,
    ([id]) => [[ofEvent, id]],
  ],
  // It only takes what is part of the event.
  [/^POST$/, /^\/certificates\/prepare$/, (_, body) => [[ofEvent, body.eventId]]],
];

/** These are about the whole organization, so reading them is refused as well. */
const HIDDEN = /^\/(?:admins|activity)(?:\/|$)/;

const refuse = (message: string) => new HTTPException(403, { message });

/**
 * Keeps an admin who was given certain events to those. What they can do there
 * still depends on their role. Refuses whatever it has no rule for, so a new
 * route is closed to them until it gets one. Must run after `authMiddleware`.
 */
export const eventScope = createMiddleware<AppEnv>(async (c, next) => {
  const { eventIds } = c.get("user");
  if (!eventIds) return next();

  const path = c.req.path.replace(/^\/api/, "").replace(/\/$/, "");
  if (HIDDEN.test(path)) throw refuse("You only have access to your events");
  if (c.req.method === "GET" || c.req.method === "HEAD") return next();

  const rule = RULES.find(
    ([method, pattern]) => method.test(c.req.method) && pattern.test(path)
  );
  if (!rule) throw refuse("You can only change your events");

  const [, pattern, targets] = rule;
  const isForm = /^multipart\//i.test(c.req.header("Content-Type") ?? "");
  // Kept by Hono, so the route reads the same body again.
  const body: unknown = isForm ? null : await c.req.json().catch(() => null);
  const match = pattern.exec(path)!.slice(1);
  for (const [find, value] of targets(match, (body ?? {}) as Body)) {
    const id = Number(value);
    const eventId = Number.isSafeInteger(id) ? await find(c.get("db"), id) : undefined;
    if (eventId === undefined || !eventIds.includes(eventId)) {
      throw refuse("This isn't one of your events");
    }
  }
  return next();
});
