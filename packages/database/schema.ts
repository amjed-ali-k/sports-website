import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const sections = sqliteTable("sections", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  logo: text("logo"),
  color: text("color"),
  slug: text("slug"),
  organizationId: integer("organization_id")
    .references(() => organizations.id)
    .notNull(),
  description: text("description"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const participants = sqliteTable("participants", {
  id: integer("id").primaryKey(),
  /**
   * From before each event had its own, see `chestNumbers`. Nothing uses it. It is
   * kept so that the release before still runs on this database.
   */
  oldChestNo: text("chest_no"),
  fullName: text("full_name").notNull(),
  no: text("no").unique(),
  sectionId: integer("section_id")
    .references(() => sections.id)
    .notNull(),
  avatar: text("avatar"),
  organizationId: integer("organization_id")
    .references(() => organizations.id)
    .notNull(),
  batch: text("batch").notNull(),
  gender: text("gender", { enum: ["male", "female"] }).notNull(),
  createdAt: text("created_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
  updatedAt: text("updated_at")
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

/** The number somebody wears in an event. Events may share numbers, by copying them. */
export const chestNumbers = sqliteTable(
  "chest_numbers",
  {
    eventId: integer("event_id")
      .references(() => events.id, { onDelete: "cascade" })
      .notNull(),
    participantId: integer("participant_id")
      .references(() => participants.id, { onDelete: "cascade" })
      .notNull(),
    chestNo: text("chest_no").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.participantId] }),
    uniqueIndex("chest_numbers_event_no_idx").on(table.eventId, table.chestNo),
  ]
);

type Cert = {
  certificateElements: {
    text?: string;
    styles: Record<string, unknown>;
    variable?:
      | "name"
      | "eventName"
      | "itemName"
      | "position"
      | "points"
      | "date"
      | "sectionName"
      | "id";
  }[];
  height: number;
  width: number;
  fonts: string[];
  certificateBackground?: string | undefined;
  issuer?: string;
  issuerDescription?: string;
};

export const events = sqliteTable("events", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  description: text("description"),
  eventStartTime: text("event_start_time"),
  eventEndTime: text("event_end_time"),
  registrationStartDate: text("registration_start_date"),
  registrationEndDate: text("registration_end_date"),
  image: text("image"),
  certificateTemplates: text("certificate_templates", { mode: "json" }).$type<{
    participation?: Cert | undefined;
    first?: Cert | undefined;
    second?: Cert | undefined;
    third?: Cert | undefined;
  }>(),
  logo: text("logo"),
  issuer: text("issuer"),
  issuerDescription: text("issuer_description"),
  maxRegistrationPerParticipant: integer(
    "max_registration_per_participant"
  ).notNull(),
  organizationId: integer("organization_id")
    .references(() => organizations.id, { onDelete: "cascade" })
    .notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const organizations = sqliteTable("organizations", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const items = sqliteTable("items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  pointsFirst: integer("points_first").notNull(),
  pointsSecond: integer("points_second").notNull(),
  gender: text("gender", { enum: ["male", "female", "any"] }).notNull(),
  pointsThird: integer("points_third").notNull(),
  iconName: text("icon_name"),
  canRegister: integer("can_register").default(1).notNull(),
  isFinished: integer("is_finished").default(0).notNull(),
  isResultPublished: integer("is_result_published").default(0).notNull(),
  status: text("status", { enum: ["scheduled", "on-going", "finished"] })
    .default("scheduled")
    .notNull(),
  eventId: integer("event_id")
    .references(() => events.id, { onDelete: "cascade" })
    .notNull(),
  maxParticipants: integer("max_participants"),
  /** When it is due to start, as an ISO 8601 UTC string. */
  startsAt: text("starts_at"),
  venue: text("venue"),
  /** How results are measured: `time` in seconds, `distance` in metres. */
  markType: text("mark_type", { enum: ["time", "distance"] }),
  /** Set once followers were told that it starts soon. */
  reminderSentAt: text("reminder_sent_at"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$default(() => new Date()),
});

export const groupItems = sqliteTable("group_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  pointsFirst: integer("points_first").notNull(),
  pointsSecond: integer("points_second").notNull(),
  pointsThird: integer("points_third").notNull(),
  gender: text("gender", { enum: ["male", "female", "any"] }).notNull(),
  iconName: text("icon_name"),
  eventId: integer("event_id")
    .references(() => events.id, { onDelete: "cascade" })
    .notNull(),
  canRegister: integer("can_register").default(1).notNull(),
  isFinished: integer("is_finished").default(0).notNull(),
  isResultPublished: integer("is_result_published").default(0).notNull(),
  status: text("status", { enum: ["scheduled", "on-going", "finished"] })
    .default("scheduled")
    .notNull(),
  minParticipants: integer("min_participants").notNull(),
  maxParticipants: integer("max_participants").notNull(),
  /** When it is due to start, as an ISO 8601 UTC string. */
  startsAt: text("starts_at"),
  venue: text("venue"),
  /** How results are measured: `time` in seconds, `distance` in metres. */
  markType: text("mark_type", { enum: ["time", "distance"] }),
  /** Set once followers were told that it starts soon. */
  reminderSentAt: text("reminder_sent_at"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$default(() => new Date()),
});

export const groupRegistrations = sqliteTable("group_registrations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupItemId: integer("group_item_id")
    .references(() => groupItems.id, { onDelete: "cascade" })
    .notNull(),
  name: text("name"),
  sectionId: integer("section_id").references(() => sections.id),
  participantIds: text("participant_ids").notNull(), // Stored as JSON array of participant IDs
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$default(() => new Date()),
});

export const groupResults = sqliteTable("group_results", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupRegistrationId: integer("group_registration_id")
    .references(() => groupRegistrations.id, { onDelete: "cascade" })
    .notNull(),
  groupItemId: integer("group-item_id")
    .references(() => groupItems.id)
    .notNull(),
  position: text("position", { enum: ["first", "second", "third"] }).notNull(),
  points: integer("points").notNull(),
  /** The measured result, in the unit given by the item's `markType`. */
  mark: real("mark"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$default(() => new Date()),
});

export const registrations = sqliteTable("registrations", {
  id: integer("id").primaryKey(),
  itemId: integer("item_id")
    .references(() => items.id)
    .notNull(),
  participantId: integer("participant_id")
    .references(() => participants.id)
    .notNull(),
  metaInfo: text("meta_info"),
  status: text("status", {
    enum: ["registered", "participated", "not_participated"],
  })
    .notNull()
    .default("registered"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const results = sqliteTable("results", {
  id: integer("id").primaryKey(),
  itemId: integer("item_id")
    .references(() => items.id)
    .notNull(),
  position: text("position", { enum: ["first", "second", "third"] }).notNull(),
  registrationId: integer("registration_id")
    .references(() => registrations.id)
    .notNull(),
  points: integer("points").notNull(),
  /** The measured result, in the unit given by the item's `markType`. */
  mark: real("mark"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const admins = sqliteTable(
  "admins",
  {
    id: integer("id").primaryKey(),
    email: text("email").notNull(),
    password: text("password").notNull(),
    description: text("description"),
    avatar: text("avatar"),
    organizationId: integer("organization_id")
      .references(() => organizations.id)
      .notNull(),
    name: text("name").notNull(),
    role: text("role", {
      enum: ["rep", "manager", "controller", "super_admin"],
    }).notNull(),
    /** The only events this admin can change. Null is all, and the organization. */
    eventIds: text("event_ids", { mode: "json" }).$type<number[]>(),
    /** Set while the admin may not sign in. */
    disabledAt: text("disabled_at"),
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    emailIdx: uniqueIndex("email_idx").on(table.email),
  })
);

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  organizationId: integer("organization_id")
    .references(() => organizations.id)
    .notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

export const certificates = sqliteTable("certificates", {
  id: integer("id").primaryKey(),
  key: text("key").notNull().unique(),
  type: text("type", {
    enum: ["participation", "first", "second", "third", "custom"],
  }),
  itemtype: text("itemtype", {
    enum: ["event", "item", "group-item"],
  }).default('item'),
  data: text("data", {mode: 'json'}),
  ref: integer("ref"),
  itemId: integer("itemId"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`)
    .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
});

/** Browsers that asked for alerts on the public site. */
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  language: text("language", { enum: ["en", "ml"] }).notNull().default("en"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

/** What each subscribed browser wants to hear about. */
export const pushFollows = sqliteTable(
  "push_follows",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriptionId: integer("subscription_id")
      .references(() => pushSubscriptions.id, { onDelete: "cascade" })
      .notNull(),
    subject: text("subject", {
      enum: ["section", "participant", "item", "group-item"],
    }).notNull(),
    subjectId: integer("subject_id").notNull(),
  },
  (table) => [
    uniqueIndex("push_follow_idx").on(
      table.subscriptionId,
      table.subject,
      table.subjectId
    ),
    index("push_follow_subject_idx").on(table.subject, table.subjectId),
  ]
);

/** Alerts waiting to be sent. A Worker may only make so many requests at once. */
export const pushOutbox = sqliteTable("push_outbox", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriptionId: integer("subscription_id")
    .references(() => pushSubscriptions.id, { onDelete: "cascade" })
    .notNull(),
  payload: text("payload").notNull(),
});

/** Every change admins make. Names are copied, so entries outlive what they are about. */
export const activityLog = sqliteTable(
  "activity_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    organizationId: integer("organization_id")
      .references(() => organizations.id)
      .notNull(),
    adminId: integer("admin_id").notNull(),
    adminName: text("admin_name").notNull(),
    adminRole: text("admin_role").notNull(),
    /** What kind of thing was changed. */
    entity: text("entity").notNull(),
    entityId: integer("entity_id"),
    programKind: text("program_kind", { enum: ["item", "group-item"] }),
    programId: integer("program_id"),
    summary: text("summary").notNull(),
    /** One line for each detail that changed. */
    details: text("details", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("activity_org_idx").on(table.organizationId, table.id),
    index("activity_program_idx").on(
      table.programKind,
      table.programId,
      table.id
    ),
  ]
);
