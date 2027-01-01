import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import app from "../src/index";

const MIGRATIONS = join(import.meta.dirname, "../drizzle");

/** The key pair of the example in RFC 8291. */
const VAPID = {
  VAPID_PUBLIC_KEY:
    "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  VAPID_PRIVATE_KEY: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
};

export type Role = "rep" | "manager" | "controller" | "super_admin";

// Children before parents, so no foreign key is violated while clearing.
const TABLES = [
  "activity_log", "chest_numbers",
  "push_outbox", "push_follows", "push_subscriptions",
  "certificates", "settings", "group_results", "group_registrations", "results",
  "registrations", "items", "group_items", "events", "participants", "sections",
  "admins", "organizations",
];

/** A real (local, in-memory) D1 database with all migrations applied. */
export const createDatabase = async () => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch: () => new Response() }",
      compatibilityDate: "2025-01-01",
      d1Databases: ["DB"],
    })
  );
  const DB = await mf.getD1Database("DB");
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    const statements = readFileSync(join(MIGRATIONS, file), "utf8")
      .split(/--> statement-breakpoint|(?<=;)\s*\n/)
      .map((statement) => statement.trim())
      .filter(Boolean);
    await DB.batch(statements.map((statement) => DB.prepare(statement)));
  }
  return { DB, dispose: () => mf.dispose() };
};

/** The real app on an emptied database, with the first controller set up. */
export const createTestApp = async (DB: D1Database) => {
  await DB.batch(TABLES.map((table) => DB.prepare(`delete from ${table}`)));

  const env = {
    DB,
    JWT_SECRET: "test-secret",
    IMGBB_API_KEY: "",
    CERT_API: "https://cert.test",
    CERT_KEY: "test-key",
    ...VAPID,
  };

  const request = async (
    method: string,
    path: string,
    body?: unknown,
    token?: string
  ): Promise<{ status: number; body: any }> => {
    const response = await app.request(
      path,
      {
        method,
        headers: {
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      env
    );
    return { status: response.status, body: await response.json() };
  };

  const login = async (email: string, password = "password123") =>
    (await request("POST", "/auth/login", { email, password })).body
      .token as string;

  await request("POST", "/auth/setup", {
    email: "controller@test.dev",
    password: "password123",
    name: "Controller",
    role: "controller",
    orgName: "College",
  });
  const controller = await login("controller@test.dev");

  /** Requests as the initial controller, failing loudly on an unexpected status. */
  const create = async (path: string, body: unknown, method = "POST") => {
    const response = await request(method, path, body, controller);
    if (response.status >= 300) {
      throw new Error(`${method} ${path}: ${JSON.stringify(response)}`);
    }
    return response.body;
  };

  const tokenFor = async (role: Role) => {
    const email = `${role}@test.dev`;
    await create("/api/admins", {
      email,
      password: "password123",
      name: role,
      role,
    });
    return login(email);
  };

  return { DB, env, request, login, create, tokenFor, controller };
};

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

/** An event with two sections, four participants, an item and a group item. */
export const seed = async ({ create }: TestApp) => {
  const event = await create("/api/events", {
    name: "Meet",
    startDate: "2020-01-01T00:00:00.000Z",
    endDate: "2020-01-02T00:00:00.000Z",
    certificateTemplates: Object.fromEntries(
      ["participation", "first"].map((type) => [
        type,
        {
          certificateElements: [
            { variable: "name", styles: { top: 1 } },
            { variable: "points", styles: {} },
          ],
          height: 1,
          width: 1,
          fonts: [],
        },
      ])
    ),
  });
  const a = await create("/api/sections", { name: "Civil", slug: "CE" });
  const b = await create("/api/sections", { name: "Mech", slug: "ME" });
  const person = (fullName: string, sectionId: number, gender = "male") =>
    create("/api/participants", { fullName, sectionId, gender, batch: "B1", no: "", eventId: event.id });
  const ann = await person("Ann", a.id, "female");
  const bob = await person("Bob", a.id);
  const cal = await person("Cal", b.id);
  const dan = await person("Dan", b.id);
  const points = { pointsFirst: 5, pointsSecond: 3, pointsThird: 1, eventId: event.id };
  const item = await create("/api/items", { name: "100m", gender: "male", ...points });
  const groupItem = await create("/api/groups/items", {
    name: "Relay",
    gender: "any",
    minParticipants: 2,
    maxParticipants: 2,
    ...points,
  });
  return { event, a, b, ann, bob, cal, dan, item, groupItem };
};
