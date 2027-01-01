import { api } from "./api";
import type { Language } from "./i18n";

export type Subject = "section" | "participant" | "item" | "group-item";

const STORAGE_KEY = "sports-web-follows";
const CHANGE = "sports-web-follows-change";
const keyOf = (subject: Subject, id: number) => `${subject}:${id}`;

const read = (): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

const write = (keys: string[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  window.dispatchEvent(new Event(CHANGE));
};

export const isFollowing = (subject: Subject, id: number) =>
  // Permission may have been taken back in the browser's settings.
  "Notification" in window &&
  Notification.permission === "granted" &&
  read().includes(keyOf(subject, id));

export const subscribeToFollows = (listener: () => void) => {
  window.addEventListener(CHANGE, listener);
  return () => window.removeEventListener(CHANGE, listener);
};

export type AlertSupport = "ok" | "ios" | "unsupported";

export const alertSupport = (): AlertSupport => {
  if (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  ) {
    return "ok";
  }
  // Safari on iOS only offers push to sites opened from the Home Screen.
  return /iPhone|iPad/.test(navigator.userAgent) ? "ios" : "unsupported";
};

const toBytes = (base64Url: string) =>
  Uint8Array.from(
    atob(base64Url.replace(/-/g, "+").replace(/_/g, "/")),
    (char) => char.charCodeAt(0)
  );

const sameKey = (subscription: PushSubscription, key: Uint8Array) => {
  const used = subscription.options.applicationServerKey;
  if (!used) return false;
  const bytes = new Uint8Array(used);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
};

const getSubscription = async (serverKey: string) => {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = toBytes(serverKey);
  const existing = await pushManager.getSubscription();
  if (existing && sameKey(existing, key)) return existing;
  // Made for a key the server no longer has, so nothing would arrive.
  await existing?.unsubscribe();
  // Where the browser can't reach its push service this may never settle.
  return Promise.race([
    pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Subscribing timed out")), 20_000)
    ),
  ]);
};

/** Resolves to false when the visitor doesn't allow notifications. */
export const follow = async (
  subject: Subject,
  subjectId: number,
  language: Language,
  serverKey: string
) => {
  if ((await Notification.requestPermission()) !== "granted") return false;
  const { endpoint, keys } = (await getSubscription(serverKey)).toJSON();
  if (!endpoint || !keys) throw new Error("Incomplete subscription");
  await api.push.follow.$post({
    json: {
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      language,
      subject,
      subjectId,
    },
  });
  write([...new Set([...read(), keyOf(subject, subjectId)])]);
  return true;
};

export const unfollow = async (subject: Subject, subjectId: number) => {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await api.push.unfollow.$post({
      json: { endpoint: subscription.endpoint, subject, subjectId },
    });
  }
  write(read().filter((key) => key !== keyOf(subject, subjectId)));
};
