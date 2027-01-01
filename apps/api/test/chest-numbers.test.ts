import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase, createTestApp, seed, type TestApp } from "./helpers";

let database: Awaited<ReturnType<typeof createDatabase>>;
let t: TestApp;
let s: Awaited<ReturnType<typeof seed>>;
/** Another event, with a program each of the two kinds. */
let arts: any;
let song: any;
let dance: any;

const points = { pointsFirst: 5, pointsSecond: 3, pointsThird: 1 };

beforeAll(async () => {
  database = await createDatabase();
});
afterAll(() => database.dispose());
beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  t = await createTestApp(database.DB);
  s = await seed(t);
  arts = await t.create("/api/events", {
    name: "Arts", startDate: "2021-01-01T00:00:00.000Z", endDate: "2021-01-02T00:00:00.000Z",
  });
  song = await t.create("/api/items", { name: "Song", gender: "any", ...points, eventId: arts.id });
  dance = await t.create("/api/groups/items", {
    name: "Dance", gender: "any", minParticipants: 1, maxParticipants: 5, ...points, eventId: arts.id,
  });
});
afterEach(() => vi.restoreAllMocks());

const request = (method: string, path: string, body?: unknown) =>
  t.request(method, path, body, t.controller);
/** Everybody's number in an event, by name. */
const numbers = async (eventId: number) =>
  Object.fromEntries(
    (await request("GET", `/api/participants?eventId=${eventId}`)).body.map((row: any) => [
      row.participant.fullName,
      row.participant.chestNo,
    ])
  );
const setNumber = (eventId: number, id: number, chestNo: string) =>
  request("PUT", `/api/chest-numbers/${eventId}/${id}`, { chestNo });
const enter = (id: number, itemId = song.id) =>
  t.create("/api/registrations", { itemId, participantId: id });
const copy = (to: number, from: number, replace = false) =>
  request("POST", `/api/chest-numbers/${to}/copy`, { from, replace });

describe("chest numbers", () => {
  it("belong to an event, and everything in it shows its own", async () => {
    await setNumber(arts.id, s.bob.id, "501");
    const sung = await enter(s.bob.id);
    const ran = await enter(s.bob.id, s.item.id);
    await t.create("/api/groups/registrations", { groupItemId: dance.id, participantIds: [s.bob.id] });
    for (const [itemId, registrationId] of [[song.id, sung.id], [s.item.id, ran.id]]) {
      await t.create("/api/results", { itemId, registrationId, position: "first" });
    }

    const both = async (path: (eventId: number, itemId: number) => string, pick: (body: any) => unknown) => [
      pick((await request("GET", path(s.event.id, s.item.id))).body),
      pick((await request("GET", path(arts.id, song.id))).body),
    ];
    const expected = [s.bob.chestNo, "501"];
    expect(expected[0]).not.toBe("501");
    expect(await both((_, item) => `/api/scores/item/${item}`, (b) => b.entries[0].chestNo)).toEqual(expected);
    expect(await both((_, item) => `/api/results/item/${item}`, (b) => b[0].participant.chestNo)).toEqual(expected);
    expect(await both((_, item) => `/api/registrations/item/${item}`, (b) => b[0].participant.chestNo)).toEqual(expected);
    expect(await both((_, item) => `/public/items/participants/individual/${item}`, (b) => b[0].participants.chestNo)).toEqual(expected);
    expect(await both((event) => `/public/participants/top/${event}/5`, (b) => b[0].chestNo)).toEqual(expected);
    expect(await both((event) => `/public/participants/all/${event}`, (b) => b.participants[0].chestNo)).toEqual(expected);
    expect(await both((event) => `/public/participants/ranking/${event}`, (b) => b.participants[0].chestNo)).toEqual(expected);
    expect(await both((event) => `/public/participants/profile/${event}/${s.bob.id}`, (b) => b.participant.chestNo)).toEqual(expected);
    const results = (await request("GET", "/api/results")).body;
    expect(results.map((r: any) => r.participant.chestNo).sort()).toEqual([...expected].sort());

    const sheet = (await request("GET", `/api/scores/group-item/${dance.id}`)).body;
    expect(sheet.entries[0].members).toEqual(["501 Bob"]);
    const [group] = (await request("GET", `/api/groups/registrations/${dance.id}`)).body;
    expect(JSON.parse(group.participants)[0].chestNo).toBe("501");

    // The public certificate search goes by the number in that event.
    expect((await request("GET", `/public/certificates/find/${arts.id}/501`)).body.participant.name).toBe("Bob");
    expect((await request("GET", `/public/certificates/find/${s.event.id}/501`)).status).toBe(404);
  });

  it("are given when somebody is entered, each only once", async () => {
    expect(await numbers(arts.id)).toEqual({ Ann: null, Bob: null, Cal: null, Dan: null });
    // Civil starts at 100 here, Mech at 200.
    await setNumber(arts.id, s.ann.id, "100");
    await setNumber(arts.id, s.cal.id, "200");
    const people = [];
    for (let i = 0; i < 6; i++) {
      people.push(
        await t.create("/api/participants", {
          fullName: `P${i}`, sectionId: i % 2 ? s.b.id : s.a.id, batch: "B", gender: "male",
        })
      );
    }
    // All at once, as the dashboard does.
    await Promise.all(people.map(({ id }) => enter(id)));
    const given = await numbers(arts.id);
    expect(people.map((_, i) => given[`P${i}`]).sort()).toEqual(["101", "102", "103", "201", "202", "203"]);
    expect(Number(given.P0)).toBeLessThan(200);

    await t.create("/api/groups/registrations", { groupItemId: dance.id, participantIds: [s.bob.id, s.ann.id] });
    expect(await numbers(arts.id)).toMatchObject({ Bob: "104", Ann: "100", Dan: null });
    // The other event is as it was.
    expect(await numbers(s.event.id)).toMatchObject({ Ann: s.ann.chestNo, P0: null });
  });

  it("can't be worn by two people of one event", async () => {
    await setNumber(arts.id, s.bob.id, "7");
    const taken = await setNumber(arts.id, s.cal.id, " 7 ");
    expect(taken).toMatchObject({ status: 409, body: { error: "7 is the number of Bob" } });
    expect((await setNumber(arts.id, s.bob.id, "7")).status).toBe(200);
    expect((await setNumber(arts.id, s.bob.id, " ")).status).toBe(400);
    const person = { fullName: "New", sectionId: s.a.id, batch: "B", gender: "male" };
    expect((await request("POST", "/api/participants", { ...person, chestNo: "7", eventId: arts.id })).status).toBe(409);
    expect((await request("POST", "/api/participants", { ...person, chestNo: "9" })).status).toBe(400);
    expect(Object.keys(await numbers(arts.id))).toHaveLength(4);
  });

  it("are copied from another event, without taking anybody's away", async () => {
    const before = await numbers(s.event.id);
    // Bob has one here, and somebody the meet doesn't number wears Cal's.
    await setNumber(arts.id, s.bob.id, "50");
    const guest = await t.create("/api/participants", {
      fullName: "Guest", sectionId: s.a.id, batch: "B", gender: "male", eventId: arts.id, chestNo: before.Cal,
    });
    await enter(s.cal.id);
    const calHere = (await numbers(arts.id)).Cal;

    const first = await copy(arts.id, s.event.id);
    expect(first.body).toEqual({
      same: 2,
      different: [
        { name: "Bob", wanted: before.Bob, chestNo: "50" },
        { name: "Cal", wanted: before.Cal, chestNo: calHere },
      ],
    });
    const second = await copy(arts.id, s.event.id, true);
    expect(second.body.different).toEqual([{ name: "Cal", wanted: before.Cal, chestNo: calHere }]);
    expect(await numbers(arts.id)).toEqual({ ...before, Cal: calHere, Guest: before.Cal });
    expect(guest.chestNo).toBe(before.Cal);

    expect((await copy(arts.id, arts.id)).status).toBe(400);
    expect((await copy(arts.id, 9999)).status).toBe(404);
  });

  it("are swapped by a copy that replaces", async () => {
    const before = await numbers(s.event.id);
    await setNumber(arts.id, s.ann.id, before.Bob);
    await setNumber(arts.id, s.bob.id, before.Ann);
    expect((await copy(arts.id, s.event.id, true)).body).toEqual({ same: 4, different: [] });
    expect(await numbers(arts.id)).toEqual(before);
  });

  it("follow a program to another event, and go with what they belong to", async () => {
    await enter(s.bob.id, s.item.id);
    await enter(s.cal.id, s.item.id);
    await setNumber(arts.id, s.dan.id, s.cal.chestNo);
    await t.create(`/api/items/${s.item.id}`, { eventId: arts.id }, "PUT");
    const moved = await numbers(arts.id);
    expect(moved.Bob).toBe(s.bob.chestNo);
    expect(moved.Cal).not.toBe(s.cal.chestNo);
    expect(moved.Cal).toMatch(/^\d+$/);

    await t.create(`/api/participants/${s.ann.id}`, undefined, "DELETE");
    const { n } = (await t.DB.prepare("select count(*) as n from chest_numbers where participant_id = ?").bind(s.ann.id).first()) as { n: number };
    expect(n).toBe(0);
  });

  it("can be changed by an admin of that event only", async () => {
    await t.create("/api/admins", { email: "a@test.dev", password: "password123", name: "A", role: "manager", eventIds: [arts.id] });
    const token = await t.login("a@test.dev");
    const put = (eventId: number) => t.request("PUT", `/api/chest-numbers/${eventId}/${s.bob.id}`, { chestNo: "88" }, token);
    expect((await put(arts.id)).status).toBe(200);
    expect((await put(s.event.id)).status).toBe(403);
    const copyTo = (eventId: number, from: number) => t.request("POST", `/api/chest-numbers/${eventId}/copy`, { from, replace: false }, token);
    expect((await copyTo(arts.id, s.event.id)).status).toBe(200);
    expect((await copyTo(s.event.id, arts.id)).status).toBe(403);
  });
});
