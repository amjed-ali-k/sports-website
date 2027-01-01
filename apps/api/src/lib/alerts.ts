import {
  groupItems,
  groupRegistrations,
  items,
  participants,
  pushFollows,
  pushOutbox,
  pushSubscriptions,
  registrations,
  sections,
} from "@sports/database";
import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv } from "./api";
import { sendPush, type VapidKeys } from "./web-push";

type Db = AppEnv["Variables"]["db"];
type Env = AppEnv["Bindings"];
type Subject = (typeof pushFollows.$inferSelect)["subject"];
type ItemKind = "item" | "group-item";

export type Alert = {
  /** A later alert with the same tag replaces the earlier one. */
  tag: string;
  /** Path on the public site. */
  url: string;
  en: { title: string; body: string };
  ml: { title: string; body: string };
};

/** Requests a Worker on the free plan may make in one go, with some to spare. */
const BATCH_SIZE = 40;
const REMIND_MINUTES = 10;

export const vapidKeys = (env: Env): VapidKeys | null =>
  env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY
    ? {
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
        subject: env.VAPID_SUBJECT || "mailto:admin@example.com",
      }
    : null;

/** Queues an alert for everyone who follows at least one of the subjects. */
export const queueAlert = async (
  db: Db,
  subjects: { subject: Subject; ids: number[] }[],
  alert: Alert
) => {
  const matches = subjects
    .filter(({ ids }) => ids.length > 0)
    .map(({ subject, ids }) =>
      and(
        eq(pushFollows.subject, subject),
        // One JSON parameter, as D1 caps the number of bound parameters.
        sql`${pushFollows.subjectId} in (select value from json_each(${JSON.stringify(ids)}))`
      )
    );
  if (matches.length === 0) return;

  const { en, ml, tag, url } = alert;
  const payload = (text: Alert["en"]) => JSON.stringify({ ...text, tag, url });
  await db.run(sql`
    insert into ${pushOutbox} (subscription_id, payload)
    select ${pushSubscriptions.id},
      case ${pushSubscriptions.language} when 'ml' then ${payload(ml)} else ${payload(en)} end
    from ${pushSubscriptions}
    where ${pushSubscriptions.id} in (
      select ${pushFollows.subscriptionId} from ${pushFollows} where ${or(...matches)}
    )`);
};

/**
 * Sends the oldest waiting alerts. They are taken off the queue first: an alert
 * lost to a failing push service is better than the same one arriving twice.
 */
export const sendQueuedAlerts = async (db: Db, env: Env) => {
  const keys = vapidKeys(env);
  if (!keys) return;

  const taken = await db
    .delete(pushOutbox)
    .where(
      inArray(
        pushOutbox.id,
        db
          .select({ id: pushOutbox.id })
          .from(pushOutbox)
          .orderBy(pushOutbox.id)
          .limit(BATCH_SIZE)
      )
    )
    .returning();
  if (taken.length === 0) return;

  const targets = await db
    .select()
    .from(pushSubscriptions)
    .where(
      inArray(pushSubscriptions.id, [
        ...new Set(taken.map((row) => row.subscriptionId)),
      ])
    )
    .all();

  const gone = new Set<number>();
  await Promise.all(
    taken.map(async ({ subscriptionId, payload }) => {
      const target = targets.find((row) => row.id === subscriptionId);
      if (!target) return;
      try {
        const response = await sendPush(target, payload, keys);
        if (response.status === 404 || response.status === 410) {
          gone.add(subscriptionId);
        } else if (!response.ok) {
          console.error(`Push service answered ${response.status}`);
        }
      } catch (error) {
        console.error(error);
      }
    })
  );
  if (gone.size > 0) {
    await db
      .delete(pushSubscriptions)
      .where(inArray(pushSubscriptions.id, [...gone]));
  }
};

/**
 * Runs alert work after the response. It never fails the request: a result that
 * was saved stays saved when nobody can be told about it.
 */
export const alertInBackground = async (
  c: Context<AppEnv>,
  queue: (db: Db) => Promise<void>
) => {
  if (!vapidKeys(c.env)) return;
  const db = c.get("db");
  const work = queue(db)
    .then(() => sendQueuedAlerts(db, c.env))
    .catch((error) => console.error(error));

  let context: { waitUntil(promise: Promise<unknown>): void } | undefined;
  try {
    context = c.executionCtx;
  } catch {
    // Outside a Worker, as in tests, there is nothing to hand the work to.
  }
  if (context) context.waitUntil(work);
  else await work;
};

const programUrl = (eventId: number, kind: ItemKind, id: number) =>
  `/${eventId}/items/${id}/${kind === "item" ? "individual" : "group"}`;

/** Participants entered in an item, directly or as a member of a group. */
const entrants = async (db: Db, kind: ItemKind, id: number) => {
  if (kind === "item") {
    const rows = await db
      .select({ id: registrations.participantId })
      .from(registrations)
      .where(eq(registrations.itemId, id))
      .all();
    return rows.map((row) => row.id);
  }
  const rows = await db
    .select({ members: groupRegistrations.participantIds })
    .from(groupRegistrations)
    .where(eq(groupRegistrations.groupItemId, id))
    .all();
  return rows.flatMap((row) => JSON.parse(row.members) as number[]);
};

type Program = {
  id: number;
  name: string;
  eventId: number;
  venue: string | null;
};

export const queueStarted = async (db: Db, kind: ItemKind, item: Program) =>
  queueAlert(
    db,
    [
      { subject: kind, ids: [item.id] },
      { subject: "participant", ids: await entrants(db, kind, item.id) },
    ],
    {
      tag: `start-${kind}-${item.id}`,
      url: programUrl(item.eventId, kind, item.id),
      en: { title: item.name, body: "Starting now" + (item.venue ? ` at ${item.venue}` : "") },
      ml: { title: item.name, body: "ഇപ്പോൾ തുടങ്ങുന്നു" + (item.venue ? `: ${item.venue}` : "") },
    }
  );

const PLACE = {
  first: { en: "First", ml: "ഒന്നാം സ്ഥാനം" },
  second: { en: "Second", ml: "രണ്ടാം സ്ഥാനം" },
  third: { en: "Third", ml: "മൂന്നാം സ്ഥാനം" },
};

const queueResult = (
  db: Db,
  kind: ItemKind,
  item: Program,
  result: { position: keyof typeof PLACE; points: number },
  winner: { name: string; participantIds: number[]; sectionIds: number[] }
) =>
  queueAlert(
    db,
    [
      { subject: kind, ids: [item.id] },
      { subject: "participant", ids: winner.participantIds },
      { subject: "section", ids: winner.sectionIds },
    ],
    {
      tag: `result-${kind}-${item.id}-${result.position}`,
      url: programUrl(item.eventId, kind, item.id),
      en: {
        title: `${item.name}: result`,
        body: `${PLACE[result.position].en}: ${winner.name}, +${result.points}`,
      },
      ml: {
        title: `${item.name}: ഫലം`,
        body: `${PLACE[result.position].ml}: ${winner.name}, +${result.points}`,
      },
    }
  );

export const queueIndividualResult = async (
  db: Db,
  result: {
    registrationId: number;
    position: keyof typeof PLACE;
    points: number;
  }
) => {
  const row = await db
    .select({
      item: items,
      participantId: participants.id,
      name: participants.fullName,
      sectionId: sections.id,
      sectionName: sections.name,
    })
    .from(registrations)
    .innerJoin(items, eq(items.id, registrations.itemId))
    .innerJoin(participants, eq(participants.id, registrations.participantId))
    .innerJoin(sections, eq(sections.id, participants.sectionId))
    .where(eq(registrations.id, result.registrationId))
    .get();
  if (!row) return;
  await queueResult(db, "item", row.item, result, {
    name: `${row.name} (${row.sectionName})`,
    participantIds: [row.participantId],
    sectionIds: [row.sectionId],
  });
};

export const queueGroupResult = async (
  db: Db,
  result: {
    groupRegistrationId: number;
    position: keyof typeof PLACE;
    points: number;
  }
) => {
  const row = await db
    .select({
      item: groupItems,
      name: groupRegistrations.name,
      members: groupRegistrations.participantIds,
      sectionId: groupRegistrations.sectionId,
      sectionName: sections.name,
    })
    .from(groupRegistrations)
    .innerJoin(groupItems, eq(groupItems.id, groupRegistrations.groupItemId))
    .leftJoin(sections, eq(sections.id, groupRegistrations.sectionId))
    .where(eq(groupRegistrations.id, result.groupRegistrationId))
    .get();
  if (!row) return;
  await queueResult(db, "group-item", row.item, result, {
    name: row.sectionName ?? row.name ?? "-",
    participantIds: JSON.parse(row.members) as number[],
    sectionIds: row.sectionId ? [row.sectionId] : [],
  });
};

/** Reminds followers of items that start within the next few minutes. */
export const queueReminders = async (db: Db, now = new Date()) => {
  const until = new Date(now.getTime() + REMIND_MINUTES * 60_000);
  for (const [kind, table] of [
    ["item", items],
    ["group-item", groupItems],
  ] as const) {
    const due = await db
      .update(table)
      .set({ reminderSentAt: now.toISOString() })
      .where(
        and(
          eq(table.status, "scheduled"),
          isNull(table.reminderSentAt),
          gt(table.startsAt, now.toISOString()),
          lte(table.startsAt, until.toISOString())
        )
      )
      .returning()
      .all();
    for (const item of due) {
      const time = new Date(item.startsAt!).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
      });
      const at = item.venue ? `${time}, ${item.venue}` : time;
      await queueAlert(
        db,
        [
          { subject: kind, ids: [item.id] },
          { subject: "participant", ids: await entrants(db, kind, item.id) },
        ],
        {
          tag: `start-${kind}-${item.id}`,
          url: programUrl(item.eventId, kind, item.id),
          en: { title: item.name, body: `Starts soon: ${at}` },
          ml: { title: item.name, body: `ഉടൻ തുടങ്ങും: ${at}` },
        }
      );
    }
  }
};
