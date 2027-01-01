import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, createTestApp, seed, type TestApp } from "./helpers";

let database: Awaited<ReturnType<typeof createDatabase>>;
let t: TestApp;
let s: Awaited<ReturnType<typeof seed>>;
/** An event the limited admin has nothing to do with. */
let other: any;
let otherItem: any;
let otherGroup: any;

beforeAll(async () => {
  database = await createDatabase();
});
afterAll(() => database.dispose());
beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  t = await createTestApp(database.DB);
  s = await seed(t);
  const dates = { startDate: "2021-01-01T00:00:00.000Z", endDate: "2021-01-02T00:00:00.000Z" };
  const points = { pointsFirst: 5, pointsSecond: 3, pointsThird: 1 };
  other = await t.create("/api/events", { name: "Other", ...dates });
  otherItem = await t.create("/api/items", { name: "Other 100m", gender: "male", ...points, eventId: other.id });
  otherGroup = await t.create("/api/groups/items", {
    name: "Other relay", gender: "any", minParticipants: 2, maxParticipants: 2, ...points, eventId: other.id,
  });
});
afterEach(() => vi.restoreAllMocks());

const addAdmin = async (role: string, eventIds: number[] | null, email = "limited@test.dev") => {
  const admin = await t.create("/api/admins", { email, password: "password123", name: "Lim", role, eventIds });
  return { id: admin.id as number, token: await t.login(email) };
};

describe("admins of certain events", () => {
  it("can do everything in their event", async () => {
    const { token } = await addAdmin("controller", [s.event.id]);
    const call = (method: string, path: string, body?: unknown) => t.request(method, path, body, token);

    const me = await call("GET", "/auth/me");
    expect(me.body.eventIds).toEqual([s.event.id]);
    expect((await call("GET", "/api/events")).body.map((e: any) => e.id)).toEqual([s.event.id]);
    const programs = (await call("GET", "/api/scores")).body;
    expect(programs.every((p: any) => p.eventId === s.event.id)).toBe(true);
    expect(programs).toHaveLength(2);

    const registration = await call("POST", "/api/registrations", { itemId: s.item.id, participantId: s.bob.id });
    expect(registration.status).toBe(201);
    const { revision } = (await call("GET", `/api/scores/item/${s.item.id}`)).body;
    const saved = await call("PUT", `/api/scores/item/${s.item.id}`, {
      revision,
      entries: [{ id: registration.body.id, attendance: "participated", place: "first", mark: null }],
    });
    expect(saved.status).toBe(200);
    expect((await call("PUT", `/api/items/${s.item.id}`, { name: "100 m" })).status).toBe(200);
    const event = (await call("GET", `/api/events/${s.event.id}`)).body;
    expect((await call("PUT", `/api/events/${s.event.id}`, { ...event, name: "Meet 2" })).status).toBe(200);
    expect(
      (await call("POST", "/api/groups/registrations", { groupItemId: s.groupItem.id, participantIds: [s.bob.id, s.cal.id] })).status
    ).toBe(201);
  });

  it("can't change anything else", async () => {
    const otherRegistration = await t.create("/api/registrations", { itemId: otherItem.id, participantId: s.bob.id });
    const otherResult = await t.create("/api/results", { itemId: otherItem.id, registrationId: otherRegistration.id, position: "first" });
    const otherTeam = await t.create("/api/groups/registrations", { groupItemId: otherGroup.id, participantIds: [s.bob.id, s.cal.id] });
    const otherTeamResult = await t.create("/api/groups/results", { groupRegistrationId: otherTeam.id, position: "first" });
    const { token } = await addAdmin("controller", [s.event.id]);
    const event = await t.request("GET", `/api/events/${other.id}`, undefined, t.controller);
    const program = { name: "New", gender: "any", pointsFirst: 1, pointsSecond: 1, pointsThird: 1 };

    const refused: [string, string, unknown?][] = [
      ["PUT", `/api/events/${other.id}`, event.body],
      ["DELETE", `/api/events/${s.event.id}`],
      ["POST", "/api/events", event.body],
      ["POST", "/api/items", { ...program, eventId: other.id }],
      ["PUT", `/api/items/${otherItem.id}`, { name: "Mine" }],
      ["PUT", `/api/items/${s.item.id}`, { eventId: other.id }],
      ["DELETE", `/api/items/${otherItem.id}`],
      ["POST", "/api/groups/items", { ...program, minParticipants: 1, maxParticipants: 2, eventId: other.id }],
      ["PUT", `/api/groups/items/${otherGroup.id}`, { name: "Mine" }],
      ["PUT", `/api/groups/items/${s.groupItem.id}`, { eventId: other.id }],
      ["DELETE", `/api/groups/items/${otherGroup.id}`],
      ["POST", "/api/registrations", { itemId: otherItem.id, participantId: s.cal.id }],
      ["PUT", `/api/registrations/${otherRegistration.id}`, { metaInfo: "x" }],
      ["PATCH", `/api/registrations/${otherRegistration.id}/status`, { status: "participated" }],
      ["DELETE", `/api/registrations/${otherRegistration.id}`],
      ["POST", "/api/groups/registrations", { groupItemId: otherGroup.id, participantIds: [s.bob.id, s.dan.id] }],
      ["PUT", `/api/groups/registrations/${otherTeam.id}`, { name: "x" }],
      ["DELETE", `/api/groups/registrations/${otherTeam.id}`],
      ["POST", "/api/results", { itemId: otherItem.id, registrationId: otherRegistration.id, position: "second" }],
      ["PUT", `/api/results/${otherResult.id}`, { registrationId: otherRegistration.id, position: "second" }],
      ["DELETE", `/api/results/${otherResult.id}`],
      ["POST", "/api/groups/results", { groupRegistrationId: otherTeam.id, position: "second" }],
      ["DELETE", `/api/groups/results/${otherTeamResult.id}`],
      ["PUT", `/api/scores/item/${otherItem.id}`, { revision: 0, entries: [] }],
      ["PUT", `/api/scores/group-item/${otherGroup.id}`, { revision: 0, entries: [] }],
      ["POST", "/api/certificates/new", { itemType: "item", itemId: otherItem.id, id: otherResult.id, type: "first", participantId: s.bob.id }],
      ["POST", "/api/certificates/prepare", { eventId: other.id, certificates: [{ itemType: "item", itemId: otherItem.id, id: otherResult.id, type: "first" }] }],
      ["POST", "/api/participants", { fullName: "New", sectionId: s.a.id, batch: "B", gender: "male" }],
      ["PUT", `/api/participants/${s.bob.id}`, { fullName: "New", sectionId: s.a.id, batch: "B", gender: "male" }],
      ["DELETE", `/api/participants/${s.ann.id}`],
      ["POST", "/api/sections", { name: "New", slug: "N" }],
      ["PUT", `/api/sections/${s.a.id}`, { name: "New", slug: "N" }],
      ["DELETE", `/api/sections/${s.a.id}`],
      ["PUT", "/api/settings", {}],
      ["PUT", "/api/profile/organization", { name: "Mine" }],
      ["GET", "/api/admins"],
      ["POST", "/api/admins", { email: "x@test.dev", password: "password123", name: "X", role: "controller" }],
      ["GET", "/api/activity"],
    ];
    for (const [method, path, body] of refused) {
      const { status } = await t.request(method, path, body, token);
      expect([method, path, status]).toEqual([method, path, 403]);
    }
    // Nor by hiding what it is about.
    const sneaky = await t.request("PUT", `/api/items/${s.item.id}/`, { eventId: other.id }, token);
    expect(sneaky.status).toBeGreaterThanOrEqual(400);
  });

  it("still go by their role, and lose access with the event", async () => {
    const { id, token } = await addAdmin("rep", [other.id]);
    expect((await t.request("PUT", `/api/items/${otherItem.id}`, { name: "x" }, token)).status).toBe(403);

    const third = await t.create("/api/events", { name: "Third", startDate: "2021-01-01T00:00:00.000Z", endDate: "2021-01-02T00:00:00.000Z" });
    await t.create(`/api/admins/${id}`, { eventIds: [third.id], role: "controller" }, "PUT");
    await t.create(`/api/events/${third.id}`, undefined, "DELETE");
    expect((await t.request("GET", "/auth/me", undefined, token)).body.eventIds).toEqual([]);
    expect((await t.request("GET", "/api/events", undefined, token)).body).toEqual([]);
  });
});

describe("disabled admins", () => {
  it("are signed out at once and can't sign in until enabled", async () => {
    const { id, token } = await addAdmin("manager", null);
    await t.create(`/api/admins/${id}`, { isDisabled: true }, "PUT");
    expect((await t.request("GET", "/api/events", undefined, token)).status).toBe(401);
    const login = await t.request("POST", "/auth/login", { email: "limited@test.dev", password: "password123" });
    expect(login).toMatchObject({ status: 403, body: { message: expect.stringContaining("disabled") } });
    // Somebody without the password doesn't learn about it.
    const wrong = await t.request("POST", "/auth/login", { email: "limited@test.dev", password: "wrong-password" });
    expect(wrong.status).toBe(401);

    await t.create(`/api/admins/${id}`, { isDisabled: false }, "PUT");
    expect((await t.request("GET", "/api/events", undefined, token)).status).toBe(200);
    const { entries } = (await t.request("GET", "/api/activity", undefined, t.controller)).body;
    expect(entries[0].details).toEqual(["Login: enabled, was disabled"]);
  });

  it("always leaves somebody who can manage everything", async () => {
    const me = (await t.request("GET", "/auth/me", undefined, t.controller)).body;
    const put = (id: number, body: unknown, token = t.controller) => t.request("PUT", `/api/admins/${id}`, body, token);
    expect((await put(me.id, { isDisabled: true })).status).toBe(400);
    expect((await put(me.id, { eventIds: [s.event.id] })).status).toBe(400);

    // Neither of these could take over.
    await addAdmin("controller", [s.event.id], "one@test.dev");
    const two = await addAdmin("controller", null, "two@test.dev");
    await t.create(`/api/admins/${two.id}`, { isDisabled: true }, "PUT");
    expect((await put(me.id, { eventIds: [s.event.id] })).status).toBe(400);
    expect((await t.request("DELETE", `/api/admins/${me.id}`, undefined, t.controller)).status).toBe(400);

    await t.create(`/api/admins/${two.id}`, { isDisabled: false }, "PUT");
    expect((await put(me.id, { isDisabled: true }, two.token)).status).toBe(200);
    expect((await put(two.id, { eventIds: [99999] }, two.token)).status).toBe(400);
  });
});

describe("bulk certificates", () => {
  it("issues what is missing in one go, and never twice", async () => {
    const sent: { path: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ path: new URL(url).pathname, body: String(init.body) });
      return new Response("{}");
    });
    const ids = [];
    for (const person of [s.bob, s.cal, s.dan]) {
      ids.push((await t.create("/api/registrations", { itemId: s.item.id, participantId: person.id })).id);
    }
    await t.create("/api/groups/registrations", { groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id] });
    const { revision } = (await t.request("GET", `/api/scores/item/${s.item.id}`, undefined, t.controller)).body;
    await t.create(`/api/scores/item/${s.item.id}`, {
      revision,
      entries: [
        { id: ids[0], attendance: "participated", place: "first", mark: null },
        { id: ids[1], attendance: "participated", place: "second", mark: null },
        { id: ids[2], attendance: "not_participated", place: null, mark: null },
      ],
    }, "PUT");

    const list = async () =>
      (await t.request("GET", `/api/certificates/printable/${s.event.id}`, undefined, t.controller)).body;
    const before = await list();
    // There is no design for second, and Dan was absent.
    expect(before.types).toEqual(["participation", "first"]);
    expect(before.certificates.map((c: any) => [c.itemName, c.type, c.name, c.key])).toEqual([
      ["100m", "participation", "Bob", null],
      ["100m", "participation", "Cal", null],
      ["100m", "first", "Bob", null],
      ["Relay", "participation", "Ann", null],
      ["Relay", "participation", "Bob", null],
    ]);

    const prepare = (certificates: any[]) =>
      t.request("POST", "/api/certificates/prepare", { eventId: s.event.id, certificates }, t.controller);
    const one = await prepare([before.certificates[1]]);
    expect(one.status).toBe(200);
    const all = await prepare(before.certificates);
    expect(all.body.map((c: any) => c.data.reciptent)).toEqual(["Bob", "Cal", "Bob", "Ann", "Bob"]);
    expect(all.body[1].key).toBe(one.body[0].key);
    expect(all.body[2].data.certificateElements.map((e: any) => e.text)).toEqual(["Bob", "5"]);
    expect(sent.map(({ path }) => path)).toEqual(["/generate-cert", "/generate-certs"]);

    const again = await prepare(before.certificates);
    expect(again.body).toEqual(all.body);
    expect(sent).toHaveLength(2);
    expect((await list()).certificates.every((c: any) => c.key)).toBe(true);

    expect((await prepare([{ ...before.certificates[0], id: 9999 }])).status).toBe(409);
    const { entries } = (await t.request("GET", "/api/activity?entity=certificate", undefined, t.controller)).body;
    expect(entries.map((e: any) => e.summary)).toEqual(["Made 4 certificates for Meet", "Made 1 certificate for Meet"]);
  });
});
