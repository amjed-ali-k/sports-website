import { Hono, type MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { TimingVariables } from "hono/timing";
import { validator } from "hono/validator";
import { z } from "zod";
import type { createDb } from "../db/index";
import type { Role } from "./roles";

type Bindings = {
  DB: D1Database;
  JWT_SECRET: string;
  IMGBB_API_KEY: string;
  CERT_API: string;
  CERT_KEY: string;
  /** Web Push keys. Alerts are switched off without them. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  /** Contact for the push services, as a `mailto:` or `https:` URL. */
  VAPID_SUBJECT?: string;
};

type Variables = {
  db: ReturnType<typeof createDb>;
  user: {
    id: number;
    email: string;
    name: string;
    role: Role;
    avatar: string | null;
    organizationId: number;
    /** The only events they can change; null for no limit, see `eventScope`. */
    eventIds: number[] | null;
  };
  /** Set once the request is in the activity log. */
  isLogged?: boolean;
} & TimingVariables;

export type AppEnv = { Bindings: Bindings; Variables: Variables };

export const hono = () => new Hono<AppEnv>();

/** The fields of an item that say when, where and how it is held. */
export const programDetailsSchema = z.object({
  startsAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value).toISOString())
    .nullish(),
  venue: z.string().trim().max(80).nullish(),
  markType: z.enum(["time", "distance"]).nullish(),
});

/** A measured result: seconds or metres. */
export const markSchema = z.number().positive().finite().nullish();

/** Parses a numeric route parameter, rejecting anything that isn't a positive integer. */
export const toId = (value: string): number => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new HTTPException(400, { message: "Invalid id" });
  }
  return id;
};

const parseOrThrow = <T extends z.ZodType>(
  schema: T,
  value: unknown
): z.output<T> => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) =>
        issue.path.length
          ? `${issue.path.join(".")}: ${issue.message}`
          : issue.message
      )
      .join("; ");
    throw new HTTPException(400, { message });
  }
  return result.data;
};

// Typed explicitly because a schema may transform: clients send its input type,
// handlers receive its output type.
export const zodValidator = <T extends z.ZodType>(schema: T) =>
  validator("json", (value) =>
    parseOrThrow(schema, value)
  ) as unknown as MiddlewareHandler<
    AppEnv,
    string,
    { in: { json: z.input<T> }; out: { json: z.output<T> } }
  >;
