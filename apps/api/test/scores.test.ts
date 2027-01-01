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

const get = async (path: string, token = t.controller) =>
  (await t.request("GET", path, undefined, token)).body;
const log = async () => (await get("/api/activity")).entries;
const register = (participantId: number) =>
  t.create("/api/registrations", { itemId: s.item.id, participantId });
const entry = (id: number, place: string | null, mark: number | null = null, attendance = "registered") =>
  ({ id, place, mark, attendance });

describe("score sheet", () => {
  const path = () => `/api/scores/item/${s.item.id}`;
  const save = (body: object, token = t.controller) => t.request("PUT", path(), body, token);

  it("saves places, attendance and status together and logs them once", async () => {
    await t.create(`/api/items/${s.item.id}`, { markType: "time" }, "PUT");
    const [bob, cal, dan] = [await register(s.bob.id), await register(s.cal.id), await register(s.dan.id)];
    const { revision, entries } = await get(path());
    expect(entries).toHaveLength(3);

    const saved = await save({
      revision, status: "finished",
      entries: [entry(bob.id, "first", 11.2), entry(cal.id, "second"), entry(dan.id, null, null, "not_participated")],
    });
    expect(saved.status).toBe(200);
    const of = (id: number) => saved.body.entries.find((e: any) => e.id === id);
    expect(of(bob.id)).toMatchObject({ place: "first", mark: 11.2, attendance: "participated" });
    expect(of(dan.id)).toMatchObject({ place: null, attendance: "not_participated" });
    expect(saved.body.program.status).toBe("finished");

    const [latest, previous] = await log();
    expect(latest).toMatchObject({ adminName: "Controller", adminRole: "controller", summary: "Scored 100m, men" });
    expect(latest.details).toEqual([
      "First: 1 Bob, 11.2 s".replace("1 Bob", `${of(bob.id).chestNo} Bob`),
      `Second: ${of(cal.id).chestNo} Cal`,
      expect.stringContaining("Absent: "),
      "Status: Finished, was Scheduled",
    ]);
    expect(previous.summary).toContain("Entered");
    const results = await get("/api/results");
    expect(results.map((r: any) => r.result.points).sort()).toEqual([3, 5]);
  });

  it("corrects and removes places, and refuses what can't be true", async () => {
    const [bob, cal] = [await register(s.bob.id), await register(s.cal.id)];
    let { revision } = await get(path());
    ({ revision } = (await save({ revision, entries: [entry(bob.id, "first")] })).body);

    const swapped = await save({ revision, entries: [entry(bob.id, "second"), entry(cal.id, "first")] });
    expect(swapped.status).toBe(200);
    ({ revision } = swapped.body);
    expect((await get("/api/results")).map((r: any) => [r.result.position, r.result.points]).sort()).toEqual([["first", 5], ["second", 3]]);

    const both = await save({ revision, entries: [entry(bob.id, "first", null, "not_participated")] });
    expect(both.status).toBe(400);
    expect((await save({ revision, entries: [entry(999, "first")] })).status).toBe(400);
    expect((await save({ revision, entries: [entry(bob.id, null), entry(bob.id, null)] })).status).toBe(400);

    const cleared = await save({ revision, entries: [entry(bob.id, null, null, "participated")] });
    expect(cleared.body.entries.filter((e: any) => e.place)).toHaveLength(1);
    expect((await log())[0].details[0]).toMatch(/^Second: removed .*Bob$/);
  });

  it("doesn't overwrite somebody else's scores, but allows new entries", async () => {
    const bob = await register(s.bob.id);
    const { revision } = await get(path());
    const cal = await register(s.cal.id);
    const first = await save({ revision, entries: [entry(bob.id, "first")] });
    expect(first.status).toBe(200);
    const late = await save({ revision, entries: [entry(cal.id, "first")] });
    expect(late.status).toBe(409);
    expect(late.body.error).toContain("Controller changed this program");
  });

  it("logs nothing when nothing changed", async () => {
    const bob = await register(s.bob.id);
    const { revision } = await get(path());
    const before = (await log()).length;
    expect((await save({ revision, entries: [entry(bob.id, null)] })).status).toBe(200);
    expect(await log()).toHaveLength(before);
  });

  it("lets managers mark attendance but not places, and reps only look", async () => {
    const bob = await register(s.bob.id);
    const manager = await t.tokenFor("manager");
    const rep = await t.tokenFor("rep");
    const { revision } = await get(path(), rep);
    expect((await save({ revision, entries: [entry(bob.id, "first")] }, manager)).status).toBe(403);
    expect((await save({ revision, entries: [entry(bob.id, null, null, "participated")] }, rep)).status).toBe(403);
    expect((await save({ revision, entries: [entry(bob.id, null, null, "participated")] }, manager)).status).toBe(200);
  });

  it("scores groups and lists every program", async () => {
    const group = await t.create("/api/groups/registrations", { groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id] });
    const url = `/api/scores/group-item/${s.groupItem.id}`;
    const { revision, entries } = await get(url);
    expect(entries[0]).toMatchObject({ sectionId: s.a.id, attendance: null });
    expect(entries[0].members).toHaveLength(2);
    const saved = await t.request("PUT", url, { revision, status: "finished", entries: [{ id: group.id, place: "third", mark: null, attendance: null }] }, t.controller);
    expect(saved.status).toBe(200);
    const programs = await get("/api/scores");
    expect(programs.find((p: any) => p.kind === "group-item")).toMatchObject({ entries: 1, places: ["third"], status: "finished", lastChange: { admin: "Controller" } });
    expect(programs.find((p: any) => p.kind === "item")).toMatchObject({ entries: 0, places: [] });
  });
});

describe("activity log", () => {
  it("names who did what, for every kind of change", async () => {
    const reg = await register(s.bob.id);
    await t.create(`/api/registrations/${reg.id}/status`, { status: "participated" }, "PATCH");
    const result = await t.create("/api/results", { itemId: s.item.id, registrationId: reg.id, position: "first" });
    await t.create(`/api/results/${result.id}`, { registrationId: reg.id, position: "second" }, "PUT");
    await t.create(`/api/results/${result.id}`, undefined, "DELETE");
    await t.create(`/api/registrations/${reg.id}`, undefined, "DELETE");
    const group = await t.create("/api/groups/registrations", { groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id] });
    await t.create(`/api/groups/registrations/${group.id}`, { participantIds: [s.ann.id, s.cal.id] }, "PUT");
    const won = await t.create("/api/groups/results", { groupRegistrationId: group.id, position: "first" });
    await t.create(`/api/groups/results/${won.id}`, undefined, "DELETE");
    await t.create(`/api/groups/registrations/${group.id}`, undefined, "DELETE");
    await t.create(`/api/groups/items/${s.groupItem.id}`, { venue: "Hall" }, "PUT");
    await t.create(`/api/groups/items/${s.groupItem.id}`, undefined, "DELETE");
    await t.create(`/api/items/${s.item.id}`, undefined, "DELETE");
    await t.create(`/api/participants/${s.dan.id}`, { fullName: "Dan B", sectionId: s.b.id, gender: "male", batch: "B1", chestNo: "44", no: "" }, "PUT");
    await t.create(`/api/participants/${s.dan.id}`, undefined, "DELETE");
    await t.create(`/api/sections/${s.a.id}`, { color: "#ff0000" }, "PUT");
    await t.create("/api/settings", { theme: "x" }, "PUT");
    await t.create("/api/profile/organization", { name: "College 2" }, "PUT");
    await t.create("/api/profile/password", { currentPassword: "password123", newPassword: "password456" }, "PUT");

    const all = (await log()).reverse();
    // Nothing fell through to the unspecific wording of the middleware.
    expect(all.filter((e: any) => /^(Added to|Changed|Deleted from) [a-z-]+$/.test(e.summary))).toEqual([]);
    const summaries = all.slice(-20).map((e: any) => e.summary);
    expect(summaries).toEqual([
      expect.stringMatching(/^Entered .*Bob in 100m, men$/),
      expect.stringMatching(/^Changed .*Bob in 100m, men$/),
      "Scored 100m, men", "Corrected 100m, men", "Removed a result from 100m, men",
      expect.stringMatching(/^Removed .*Bob from 100m, men$/),
      "Entered a group in Relay", "Edited a group in Relay", "Scored Relay", "Removed a result from Relay",
      "Removed a group from Relay", "Edited Relay", "Deleted Relay with its entries and results",
      "Deleted 100m, men with its entries and results",
      "Edited participant 44 Dan B", "Deleted participant 44 Dan B", "Edited department Civil",
      "Changed the settings", "Changed the organization", "Changed their own password",
    ]);
    expect(all.find((e: any) => e.summary === "Edited Relay").details).toEqual(["Venue: Hall, was none"]);
    expect(JSON.stringify(all)).not.toContain("password456");
  });

  it("is for managers and up, and can be filtered and paged", async () => {
    const rep = await t.tokenFor("rep");
    expect((await t.request("GET", "/api/activity", undefined, rep)).status).toBe(403);
    await t.request("POST", "/api/participants", { fullName: "Eve", sectionId: s.a.id, gender: "female", batch: "B1" }, rep);
    const people = await get("/api/activity/admins");
    const repId = people.find((p: any) => p.name === "rep").id;
    const mine = await get(`/api/activity?adminId=${repId}`);
    expect(mine.entries.map((e: any) => e.summary)).toEqual([expect.stringContaining("Eve")]);
    expect((await get("/api/activity?entity=event")).entries).toHaveLength(1);
    const all = await log();
    expect((await get(`/api/activity?before=${all[1].id}`)).entries[0].id).toBe(all[2].id);
  });
});
