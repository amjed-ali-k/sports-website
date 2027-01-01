import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, createTestApp, seed, type TestApp } from "./helpers";

let database: Awaited<ReturnType<typeof createDatabase>>;
let t: TestApp;
let s: Awaited<ReturnType<typeof seed>>;

beforeAll(async () => {
  database = await createDatabase();
});
afterAll(() => database.dispose());

beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  t = await createTestApp(database.DB);
  s = await seed(t);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const register = (participantId: number) =>
  t.create("/api/registrations", { itemId: s.item.id, participantId });
const addResult = (registrationId: number, position: string) =>
  t.create("/api/results", { itemId: s.item.id, registrationId, position });

describe("authentication", () => {
  it("rejects missing and forged tokens", async () => {
    expect((await t.request("GET", "/api/participants")).status).toBe(401);
    expect((await t.request("GET", "/api/participants", undefined, "x.y.z")).status).toBe(401);
  });

  it("applies demotion and removal to tokens already issued", async () => {
    const token = await t.tokenFor("manager");
    const admins = (await t.request("GET", "/api/admins", undefined, t.controller)).body;
    const { id } = admins.find((a: any) => a.role === "manager");
    await t.create(`/api/admins/${id}`, { role: "rep" }, "PUT");
    expect((await t.request("GET", "/auth/me", undefined, token)).body.role).toBe("rep");
    await t.request("DELETE", `/api/admins/${id}`, undefined, t.controller);
    expect((await t.request("GET", "/auth/me", undefined, token)).status).toBe(401);
  });

  it("only allows setup once", async () => {
    const again = await t.request("POST", "/auth/setup", {
      email: "x@test.dev", password: "password123", name: "X", role: "controller", orgName: "X",
    });
    expect(again.status).toBe(400);
  });
});

describe("authorization", () => {
  it("keeps each role to its own actions", async () => {
    const rep = await t.tokenFor("rep");
    const manager = await t.tokenFor("manager");
    const reg = await register(s.bob.id);
    const as = async (token: string, method: string, path: string, body?: unknown) =>
      (await t.request(method, path, body, token)).status;

    for (const token of [rep, manager]) {
      expect(await as(token, "GET", "/api/admins")).toBe(403);
      expect(await as(token, "POST", "/api/admins", {})).toBe(403);
      expect(await as(token, "DELETE", "/api/admins/1")).toBe(403);
      expect(await as(token, "POST", "/api/results", {})).toBe(403);
      expect(await as(token, "POST", "/api/events", {})).toBe(403);
      expect(await as(token, "PUT", "/api/settings", {})).toBe(403);
      expect(await as(token, "PUT", "/api/profile/organization", { name: "x" })).toBe(403);
    }
    const status = { status: "participated" };
    expect(await as(rep, "PATCH", `/api/registrations/${reg.id}/status`, status)).toBe(403);
    expect(await as(manager, "PATCH", `/api/registrations/${reg.id}/status`, status)).toBe(200);
    expect(await as(rep, "PUT", `/api/items/${s.item.id}`, { name: "x" })).toBe(403);
    expect(await as(manager, "PUT", `/api/items/${s.item.id}`, { name: "x" })).toBe(200);
  });

  it("does not let a controller create or edit a super admin", async () => {
    const email = "root@test.dev";
    const created = await t.request(
      "POST", "/api/admins",
      { email, password: "password123", name: "Root", role: "super_admin" },
      t.controller
    );
    expect(created.status).toBe(403);
    expect((await t.request("PUT", "/api/admins/1", { role: "super_admin" }, t.controller)).status).toBe(403);
  });

  it("does not let the last controller be demoted or deleted", async () => {
    await t.tokenFor("rep");
    expect((await t.request("PUT", "/api/admins/1", { role: "rep" }, t.controller)).status).toBe(400);
    expect((await t.request("DELETE", "/api/admins/1", undefined, t.controller)).status).toBe(400);
  });

  it("never returns password hashes", async () => {
    await t.tokenFor("rep");
    const responses = [
      await t.request("GET", "/api/admins", undefined, t.controller),
      await t.request("PUT", "/api/admins/2", { role: "manager" }, t.controller),
      await t.request("PUT", "/api/profile/profile", { fullName: "C", email: "c@test.dev" }, t.controller),
    ];
    for (const { status, body } of responses) {
      expect(status).toBe(200);
      expect(JSON.stringify(body)).not.toContain("password");
    }
  });

  it("hides other organizations' data", async () => {
    await t.DB.batch([
      t.DB.prepare("insert into organizations (id, name) values (2, 'Other')"),
      t.DB.prepare("update admins set organization_id = 2 where id = 1"),
    ]);
    for (const path of ["participants", "items", "events", "sections", "groups/items"]) {
      expect((await t.request("GET", `/api/${path}`, undefined, t.controller)).body).toEqual([]);
    }
    expect((await t.request("PUT", `/api/items/${s.item.id}`, { name: "x" }, t.controller)).status).toBe(404);
    expect((await t.request("DELETE", `/api/groups/items/${s.groupItem.id}`, undefined, t.controller)).status).toBe(404);
  });
});

describe("validation and errors", () => {
  it("answers 400 with the reason for bad input", async () => {
    const bad = await t.request("POST", "/api/participants", { fullName: "" }, t.controller);
    expect(bad.status).toBe(400);
    expect(bad.body.error).toContain("fullName");
    expect((await t.request("GET", "/api/items/abc", undefined, t.controller)).status).toBe(400);
    expect((await t.request("GET", "/nope")).status).toBe(404);
  });

  it("reports constraint failures as conflicts", async () => {
    const person = { fullName: "E", sectionId: s.a.id, batch: "B", gender: "male", no: "R1" };
    await t.create("/api/participants", person);
    expect((await t.request("POST", "/api/participants", person, t.controller)).status).toBe(409);
    expect((await t.request("DELETE", `/api/sections/${s.a.id}`, undefined, t.controller)).status).toBe(409);
  });
});

describe("participants", () => {
  it("numbers participants without ever reusing a chest number", async () => {
    // Seeded in order: two per section, continuing each section's own range.
    expect([s.ann, s.bob, s.cal, s.dan].map((p) => p.chestNo)).toEqual(["1", "2", "3", "4"]);
    const add = (chestNo?: string) =>
      t.create("/api/participants", {
        fullName: "N", sectionId: s.b.id, batch: "B", gender: "male", chestNo, eventId: s.event.id,
      });
    await add("99");
    await add("100");
    expect((await add()).chestNo).toBe("101");
  });

  it("keeps a participant who is in a group", async () => {
    await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id],
    });
    expect((await t.request("DELETE", `/api/participants/${s.ann.id}`, undefined, t.controller)).status).toBe(409);
    expect((await t.request("DELETE", `/api/participants/${s.dan.id}`, undefined, t.controller)).status).toBe(200);
  });
});

describe("registrations and results", () => {
  it("enforces gender, duplicates and closed registration", async () => {
    const post = (participantId: number, token: string) =>
      t.request("POST", "/api/registrations", { itemId: s.item.id, participantId }, token);
    expect((await post(s.ann.id, t.controller)).status).toBe(400);
    expect((await post(s.bob.id, t.controller)).status).toBe(201);
    expect((await post(s.bob.id, t.controller)).status).toBe(400);

    await t.create(`/api/items/${s.item.id}`, { canRegister: 0 }, "PUT");
    const rep = await t.tokenFor("rep");
    expect((await post(s.cal.id, rep)).status).toBe(403);
    expect((await post(s.cal.id, t.controller)).status).toBe(201);
  });

  it("leaves the status alone when only the note changes", async () => {
    const reg = await register(s.bob.id);
    await t.create(`/api/registrations/${reg.id}`, { status: "participated" }, "PUT");
    const updated = await t.create(`/api/registrations/${reg.id}`, { metaInfo: "GK" }, "PUT");
    expect(updated).toMatchObject({ status: "participated", metaInfo: "GK" });
  });

  it("allows ties, refuses a second result, and recalculates points", async () => {
    const [bob, cal] = [await register(s.bob.id), await register(s.cal.id)];
    const first = await addResult(bob.id, "first");
    expect((await addResult(cal.id, "first")).points).toBe(5);
    const again = await t.request(
      "POST", "/api/results",
      { itemId: s.item.id, registrationId: bob.id, position: "second" },
      t.controller
    );
    expect(again.status).toBe(400);
    const moved = await t.create(
      `/api/results/${first.id}`, { registrationId: bob.id, position: "third" }, "PUT"
    );
    expect(moved.points).toBe(1);
    expect((await t.request("DELETE", `/api/registrations/${bob.id}`, undefined, t.controller)).status).toBe(409);
  });

  it("runs every read endpoint", async () => {
    const reg = await register(s.bob.id);
    await addResult(reg.id, "first");
    for (const path of [
      "registrations", `registrations/${reg.id}`, `registrations/item/${s.item.id}`,
      `registrations/participant/${s.bob.id}`, "results", `results/item/${s.item.id}`,
      `results/participant/${s.bob.id}`, "results/leaderboard",
      `results/totals/section/${s.a.id}/${s.event.id}`, "groups/registrations",
      "groups/results", `groups/results/section/${s.a.id}`, "settings", "profile/organization",
      `items/${s.item.id}`, `groups/items/${s.groupItem.id}`, `participants/${s.bob.id}`,
      `sections/${s.a.id}`, `events/${s.event.id}`,
    ]) {
      expect([path, (await t.request("GET", `/api/${path}`, undefined, t.controller)).status]).toEqual([path, 200]);
    }
  });
});

describe("groups", () => {
  const group = (participantIds: number[]) =>
    t.request(
      "POST", "/api/groups/registrations",
      { groupItemId: s.groupItem.id, participantIds, sectionId: s.a.id, name: "A team" },
      t.controller
    );

  it("checks group members", async () => {
    expect((await group([s.ann.id])).status).toBe(400);
    expect((await group([s.ann.id, s.ann.id])).status).toBe(400);
    expect((await group([s.ann.id, 999])).status).toBe(400);
    expect((await group([s.ann.id, s.bob.id])).status).toBe(201);
  });

  it("saves the icon and gender of a group item", async () => {
    const saved = await t.create(
      `/api/groups/items/${s.groupItem.id}`, { iconName: "popcorn", gender: "male" }, "PUT"
    );
    expect(saved).toMatchObject({ iconName: "popcorn", gender: "male" });
  });

  it("includes section names and can undo a result", async () => {
    const reg = (await group([s.ann.id, s.bob.id])).body;
    const result = await t.create("/api/groups/results", {
      groupRegistrationId: reg.id, position: "first",
    });
    const [row] = (await t.request("GET", "/api/groups/results", undefined, t.controller)).body;
    expect(JSON.parse(row.participants)[0]).toMatchObject({ name: "Ann", sectionName: "Civil" });
    expect((await t.request("DELETE", `/api/groups/registrations/${reg.id}`, undefined, t.controller)).status).toBe(409);
    expect((await t.request("DELETE", `/api/groups/results/${result.id}`, undefined, t.controller)).status).toBe(200);
    expect((await t.request("DELETE", `/api/groups/items/${s.groupItem.id}`, undefined, t.controller)).status).toBe(200);
  });
});

describe("settings", () => {
  it("accepts an empty object and replaces values", async () => {
    await t.create("/api/settings", { a: "1" }, "PUT");
    await t.create("/api/settings", { a: "2", b: "3" }, "PUT");
    expect((await t.request("GET", "/api/settings", undefined, t.controller)).body).toEqual({ a: "2", b: "3" });
    await t.create("/api/settings", {}, "PUT");
  });
});

describe("certificates", () => {
  it("issues one certificate per achievement, only to those entitled", async () => {
    const upstream = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}));
    const reg = await register(s.bob.id);
    const body = {
      itemId: s.item.id, id: reg.id, type: "participation", participantId: s.bob.id, itemType: "item",
    };
    const generate = (b: object) => t.request("POST", "/api/certificates/new", b, t.controller);
    expect((await generate(body)).status).toBe(400); // hasn't participated yet

    await t.create(`/api/registrations/${reg.id}`, { status: "participated" }, "PUT");
    const one = await generate(body);
    expect(one.status).toBe(200);
    expect((await generate(body)).body.id).toBe(one.body.id);
    expect(upstream).toHaveBeenCalledTimes(1);

    const result = await addResult(reg.id, "first");
    const prize = await generate({ ...body, type: "first", id: result.id });
    expect(prize.body.data.certificateElements.map((e: any) => e.text)).toEqual(["Bob", "5"]);
    expect((await generate({ ...body, type: "first", id: result.id, participantId: s.cal.id })).status).toBe(400);

    // A new result may reuse the id, and must not inherit the old certificate.
    await t.request("DELETE", `/api/results/${result.id}`, undefined, t.controller);
    const left = await t.request("GET", `/api/certificates/all/${s.item.id}/first`, undefined, t.controller);
    expect(left.body).toEqual([]);
  });

  it("stores nothing when the certificate service fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 500 }));
    const reg = await register(s.bob.id);
    await t.create(`/api/registrations/${reg.id}`, { status: "participated" }, "PUT");
    const failed = await t.request("POST", "/api/certificates/new", {
      itemId: s.item.id, id: reg.id, type: "participation", participantId: s.bob.id, itemType: "item",
    }, t.controller);
    expect(failed.status).toBe(502);
    expect((await t.request("GET", `/api/certificates/all/${s.item.id}/participation`, undefined, t.controller)).body).toEqual([]);
  });
});

describe("public site and dashboard", () => {
  it("lists an event's participants once each, with a matching total", async () => {
    const other = await t.create("/api/items", {
      name: "200m", gender: "any", pointsFirst: 1, pointsSecond: 1, pointsThird: 1, eventId: s.event.id,
    });
    await register(s.bob.id);
    await t.create("/api/registrations", { itemId: other.id, participantId: s.bob.id });
    await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id],
    });
    const list = (await t.request("GET", `/public/participants/all/${s.event.id}?limit=1`)).body;
    expect(list).toMatchObject({ total: 2, page: 1, limit: 1, participants: [{ name: "Ann" }] });
    expect((await t.request("GET", "/public/participants/all/999")).body.total).toBe(0);
  });

  it("adds up points for sections and top participants", async () => {
    await addResult((await register(s.bob.id)).id, "first");
    await addResult((await register(s.cal.id)).id, "second");
    const group = await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.cal.id, s.dan.id], sectionId: s.b.id,
    });
    await t.create("/api/groups/results", { groupRegistrationId: group.id, position: "first" });

    const { results } = (await t.request("GET", `/public/envts/${s.event.id}/results`)).body;
    expect(results.map((r: any) => [r.sectionId, r.totalPoints])).toEqual([[s.b.id, 8], [s.a.id, 5]]);
    const top = (await t.request("GET", `/public/participants/top/${s.event.id}/5`)).body;
    expect(top.map((p: any) => [p.name, p.points])).toEqual([["Bob", 5], ["Cal", 3]]);
    expect((await t.request("GET", `/public/participants/stats/${s.bob.id}/${s.event.id}`)).body).toHaveLength(1);
  });

  it("does not publish certificate templates", async () => {
    const [event] = (await t.request("GET", "/public/envts")).body;
    expect(event.name).toBe("Meet");
    expect(event).not.toHaveProperty("certificateTemplates");
  });

  it("counts past events as completed", async () => {
    const stats = (await t.request("GET", "/api/stats/stats", undefined, t.controller)).body;
    expect(stats.eventsCount).toEqual({ total: 1, completed: 1, upcoming: 0 });
    expect(stats.participants.total).toEqual({ total: 4, male: 3, female: 1 });
    expect(stats.participants.bySection).toHaveLength(2);
  });
});
