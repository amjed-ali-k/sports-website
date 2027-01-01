import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import { encryptPayload, fromBase64Url, isPushEndpoint, toBase64Url, vapidAuthorization } from "../src/lib/web-push";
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

const get = async (path: string) => (await t.request("GET", `/public${path}`)).body;
const post = (path: string, body: unknown) => t.request("POST", `/public${path}`, body);
const register = (participantId: number, itemId = s.item.id) =>
  t.create("/api/registrations", { itemId, participantId });
const win = (registrationId: number, position: string, mark?: number, itemId = s.item.id) =>
  t.create("/api/results", { itemId, registrationId, position, mark });
const finish = (status = "finished") => t.create(`/api/items/${s.item.id}`, { status }, "PUT");

describe("programs", () => {
  it("lists both kinds with their schedule, entries and winners", async () => {
    await t.create(`/api/items/${s.item.id}`, {
      startsAt: "2027-01-15T10:30:00+05:30", venue: " Main ground ", markType: "time",
    }, "PUT");
    await win((await register(s.bob.id)).id, "first", 11.2);
    await win((await register(s.cal.id)).id, "first", 11.2);
    await register(s.dan.id);
    const group = await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.cal.id, s.dan.id], sectionId: s.b.id,
    });
    await t.create("/api/groups/results", { groupRegistrationId: group.id, position: "first" });

    const programs = await get(`/envts/${s.event.id}/programs`);
    expect(programs).toMatchObject([
      { kind: "individual", name: "100m", entered: 3, startsAt: "2027-01-15T05:00:00.000Z", venue: "Main ground" },
      { kind: "group", name: "Relay", entered: 1, winners: [{ name: "Mech", sectionId: s.b.id }] },
    ]);
    expect(programs[0].winners.map((w: any) => w.name).sort()).toEqual(["Bob", "Cal"]);

    const latest = await get(`/envts/${s.event.id}/latest`);
    expect(latest).toHaveLength(3);
    expect(latest.map((r: any) => r.kind).sort()).toEqual(["group", "individual", "individual"]);
  });

  it("shows entries with winners first", async () => {
    await register(s.bob.id);
    await win((await register(s.cal.id)).id, "second");
    const { entries } = await get(`/items/program/individual/${s.item.id}`);
    expect(entries.map((e: any) => [e.name, e.position])).toEqual([["Cal", "second"], ["Bob", null]]);

    await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id], name: "A",
    });
    const group = await get(`/items/program/group/${s.groupItem.id}`);
    expect(group.entries[0].members.map((m: any) => m.name).sort()).toEqual(["Ann", "Bob"]);
    expect((await t.request("GET", "/public/items/program/individual/999")).status).toBe(404);
    expect((await t.request("GET", "/public/items/program/other/1")).status).toBe(404);
  });
});

describe("participants", () => {
  it("ranks over the whole event, also when filtered", async () => {
    await win((await register(s.bob.id)).id, "first");
    await win((await register(s.cal.id)).id, "second");
    await register(s.dan.id);
    const all = await get(`/participants/ranking/${s.event.id}`);
    expect(all.participants.map((p: any) => [p.name, p.points, p.rank])).toEqual([
      ["Bob", 5, 1], ["Cal", 3, 2], ["Dan", 0, 3],
    ]);
    const mech = await get(`/participants/ranking/${s.event.id}?section=${s.b.id}&limit=1`);
    expect(mech).toMatchObject({ total: 2, participants: [{ name: "Cal", rank: 2 }] });
    expect((await get(`/participants/ranking/${s.event.id}?search=da`)).participants).toHaveLength(1);
    expect((await get(`/participants/ranking/${s.event.id}?search=${s.cal.chestNo}`)).participants[0].name).toBe("Cal");
    expect((await get(`/participants/ranking/${s.event.id}?search=%25`)).total).toBe(0);
  });

  it("puts group entries on the profile", async () => {
    await win((await register(s.bob.id)).id, "first");
    await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id],
    });
    const { participant, entries } = await get(`/participants/profile/${s.event.id}/${s.bob.id}`);
    expect(participant.name).toBe("Bob");
    expect(entries.map((e: any) => [e.kind, e.points])).toEqual([["individual", 5], ["group", null]]);
  });
});

describe("records", () => {
  it("keeps the best mark over all events", async () => {
    await t.create(`/api/items/${s.item.id}`, { markType: "time" }, "PUT");
    await win((await register(s.bob.id)).id, "first", 11.5);
    const next = await t.create("/api/events", {
      name: "Meet 2", startDate: "2099-01-01T00:00:00.000Z", endDate: "2099-01-02T00:00:00.000Z",
    });
    const again = await t.create("/api/items", {
      name: " 100M", gender: "male", markType: "time", pointsFirst: 5, pointsSecond: 3, pointsThird: 1, eventId: next.id,
    });
    await win((await register(s.cal.id, again.id)).id, "first", 11.1, again.id);
    await win((await register(s.dan.id, again.id)).id, "second", 11.9, again.id);
    expect(await get("/records")).toMatchObject([{ name: "Cal", mark: 11.1, eventId: next.id }]);
    // Only the first event is over.
    expect(await get("/records/champions")).toMatchObject([{ eventName: "Meet", points: 5, sectionIds: [s.a.id] }]);
  });

  it("rejects a mark that isn't a measurement", async () => {
    const reg = await register(s.bob.id);
    const bad = await t.request("POST", "/api/results", { itemId: s.item.id, registrationId: reg.id, position: "first", mark: -1 }, t.controller);
    expect(bad.status).toBe(400);
  });
});

describe("certificates", () => {
  const body = (type: string) => ({
    eventId: s.event.id, chestNo: s.bob.chestNo, itemType: "item", itemId: s.item.id, type,
  });

  it("issues only what a finished item entitles to, and only once", async () => {
    const service = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}"));
    const reg = await register(s.bob.id);
    await win(reg.id, "first");
    const find = `/certificates/find/${s.event.id}/${s.bob.chestNo}`;
    expect((await get(find)).certificates).toEqual([]);
    expect((await post("/certificates/issue", body("first"))).status).toBe(404);

    await finish();
    expect((await get(find)).certificates).toEqual([
      { itemType: "item", itemId: s.item.id, itemName: "100m", type: "first" },
    ]);
    expect((await post("/certificates/issue", body("participation"))).status).toBe(404);
    const issued = await post("/certificates/issue", body("first"));
    expect(issued.status).toBe(200);
    expect((await post("/certificates/issue", body("first"))).body).toEqual(issued.body);
    expect(service).toHaveBeenCalledTimes(1);

    expect(await get(`/certificates/verify/${issued.body.key}`)).toMatchObject({
      name: "Bob", section: "Civil", type: "first",
    });
    expect((await t.request("GET", "/public/certificates/verify/nope")).status).toBe(404);

    service.mockImplementation(async () => new Response("<svg/>"));
    const image = await app.request(`/public/certificates/image/${issued.body.key}`, { headers: { Origin: "https://site.test" } }, t.env);
    expect(await image.text()).toBe("<svg/>");
    expect(image.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(service).toHaveBeenLastCalledWith(`https://cert.test/cert/${issued.body.key}/image.svg`);
    service.mockClear();
    expect((await t.request("GET", "/public/certificates/image/nope")).status).toBe(404);
    expect(service).not.toHaveBeenCalled();
    expect((await t.request("GET", `/public/certificates/find/${s.event.id}/999`)).status).toBe(404);
  });

  it("withdraws group prizes with the result", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}"));
    const group = await t.create("/api/groups/registrations", {
      groupItemId: s.groupItem.id, participantIds: [s.ann.id, s.bob.id],
    });
    const result = await t.create("/api/groups/results", { groupRegistrationId: group.id, position: "first" });
    await t.create(`/api/groups/items/${s.groupItem.id}`, { status: "finished" }, "PUT");
    const issue = (type: string) =>
      post("/certificates/issue", { ...body(type), itemType: "group-item", itemId: s.groupItem.id });
    const prize = (await issue("first")).body.key;
    const part = (await issue("participation")).body.key;
    await t.create(`/api/groups/results/${result.id}`, undefined, "DELETE");
    expect((await t.request("GET", `/public/certificates/verify/${prize}`)).status).toBe(404);
    expect((await t.request("GET", `/public/certificates/verify/${part}`)).status).toBe(200);
  });
});

describe("alerts", () => {
  const P256DH = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
  const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
  const follow = (subject: string, subjectId: number, name = "one", language = "en") =>
    post("/push/follow", {
      endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: P256DH, auth: AUTH, language, subject, subjectId,
    });
  const pushes = (status = 201) => {
    const sent: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      sent.push(String(url).split("/").pop()!);
      return new Response(null, { status });
    });
    return sent;
  };
  const count = async (table: string) =>
    (await t.DB.prepare(`select count(*) as n from ${table}`).first<{ n: number }>())!.n;

  it("encrypts as the example in RFC 8291", async () => {
    const sealed = await encryptPayload(
      "When I grow up, I want to be a watermelon",
      { p256dh: P256DH, auth: AUTH },
      {
        salt: fromBase64Url("DGv6ra1nlYgDCS1FRnbzlw"),
        publicKey: t.env.VAPID_PUBLIC_KEY,
        privateKey: t.env.VAPID_PRIVATE_KEY,
      }
    );
    expect(toBase64Url(sealed)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
    );
  });

  it("signs with the key that browsers subscribed to", async () => {
    const header = await vapidAuthorization("https://web.push.apple.com/abc", {
      publicKey: t.env.VAPID_PUBLIC_KEY, privateKey: t.env.VAPID_PRIVATE_KEY, subject: "mailto:a@b.c",
    });
    const [, jwt, key] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    const [head, claims, signature] = jwt.split(".");
    const publicKey = await crypto.subtle.importKey(
      "raw", fromBase64Url(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]
    );
    expect(await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" }, publicKey, fromBase64Url(signature), new TextEncoder().encode(`${head}.${claims}`)
    )).toBe(true);
    expect(JSON.parse(atob(claims))).toMatchObject({ aud: "https://web.push.apple.com", sub: "mailto:a@b.c" });
  });

  it("only accepts endpoints of push services", async () => {
    for (const bad of [
      "http://fcm.googleapis.com/x", "https://evil.test/x", "https://evilpush.apple.com.test/x",
      "https://fcm.googleapis.com:8080/x", "https://notfcm.googleapis.com.evil/x", "nonsense",
    ]) expect(isPushEndpoint(bad), bad).toBe(false);
    for (const good of ["https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"])
      expect(isPushEndpoint(good), good).toBe(true);
  });

  it("tells each follower once about a start and a result", async () => {
    const reg = await register(s.bob.id);
    await follow("participant", s.bob.id);
    await follow("item", s.item.id);
    await follow("section", s.b.id, "other");
    const sent = pushes();
    await finish("on-going");
    await finish("on-going");
    expect(sent).toEqual(["one"]);
    await win(reg.id, "first");
    expect(sent).toEqual(["one", "one"]);
    expect(await count("push_outbox")).toBe(0);

    await post("/push/unfollow", { endpoint: "https://fcm.googleapis.com/fcm/send/one", subject: "item", subjectId: s.item.id });
    expect(await count("push_follows")).toBe(2);
  });

  it("forgets browsers that are gone, and still saves the result", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await follow("participant", s.bob.id);
    pushes(410);
    await win((await register(s.bob.id)).id, "first");
    expect(await count("push_subscriptions")).toBe(0);
    expect(await count("push_follows")).toBe(0);

    await follow("participant", s.cal.id);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
    await win((await register(s.cal.id)).id, "second");
    expect(await count("results")).toBe(2);
  });

  it("reminds once, and again after a new time", async () => {
    await follow("item", s.item.id);
    const at = (minutes: number) =>
      t.create(`/api/items/${s.item.id}`, { startsAt: new Date(Date.now() + minutes * 60_000).toISOString() }, "PUT");
    const sent = pushes();
    const tick = () => app.scheduled(undefined, t.env);
    await at(60);
    await tick();
    expect(sent).toHaveLength(0);
    await at(8);
    await tick();
    await tick();
    expect(sent).toHaveLength(1);
    await at(5);
    await tick();
    expect(sent).toHaveLength(2);
  });

  it("sends a long queue in batches", async () => {
    for (let i = 0; i < 45; i++) await follow("item", s.item.id, `n${i}`);
    const sent = pushes();
    await finish("on-going");
    expect(sent).toHaveLength(40);
    await app.scheduled(undefined, t.env);
    expect(new Set(sent).size).toBe(45);
  });
});
