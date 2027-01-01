/**
 * Web Push with the Web Crypto API, as the usual libraries need Node's `https`.
 * Encryption follows RFC 8291 (aes128gcm), authentication RFC 8292 (VAPID).
 */

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

const encoder = new TextEncoder();

export const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const fromBase64Url = (value: string) =>
  Uint8Array.from(
    atob(value.replace(/-/g, "+").replace(/_/g, "/")),
    (char) => char.charCodeAt(0)
  );

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

const hkdf = async (
  salt: Uint8Array,
  secret: Uint8Array,
  info: Uint8Array,
  length: number
) => {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      key,
      length * 8
    )
  );
};

/** A P-256 private key needs its public point too, which the public key holds. */
const toJwk = (publicKey: Uint8Array, privateKey: string): JsonWebKey => ({
  kty: "EC",
  crv: "P-256",
  x: toBase64Url(publicKey.slice(1, 33)),
  y: toBase64Url(publicKey.slice(33, 65)),
  d: privateKey,
});

/** `fixed` replaces the random values, so that a test can compare the result. */
export const encryptPayload = async (
  payload: string,
  target: Pick<PushTarget, "p256dh" | "auth">,
  fixed?: { salt: Uint8Array; publicKey: string; privateKey: string }
) => {
  const ecdh = { name: "ECDH", namedCurve: "P-256" } as const;
  const clientPublic = fromBase64Url(target.p256dh);

  let serverPublic: Uint8Array;
  let serverPrivate: CryptoKey;
  if (fixed) {
    serverPublic = fromBase64Url(fixed.publicKey);
    serverPrivate = await crypto.subtle.importKey(
      "jwk",
      toJwk(serverPublic, fixed.privateKey),
      ecdh,
      false,
      ["deriveBits"]
    );
  } else {
    const pair = (await crypto.subtle.generateKey(ecdh, true, [
      "deriveBits",
    ])) as CryptoKeyPair;
    serverPrivate = pair.privateKey;
    serverPublic = new Uint8Array(
      (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer
    );
  }

  const clientKey = await crypto.subtle.importKey(
    "raw",
    clientPublic,
    ecdh,
    false,
    []
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      // The Workers types call this field `$public`; every runtime wants `public`.
      { name: "ECDH", public: clientKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      serverPrivate,
      256
    )
  );

  const ikm = await hkdf(
    fromBase64Url(target.auth),
    shared,
    concat(encoder.encode("WebPush: info\0"), clientPublic, serverPublic),
    32
  );
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const contentKey = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: aes128gcm\0"),
    16
  );
  const nonce = await hkdf(
    salt,
    ikm,
    encoder.encode("Content-Encoding: nonce\0"),
    12
  );

  const key = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, [
    "encrypt",
  ]);
  // The delimiter 2 marks the last, and here only, record.
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      concat(encoder.encode(payload), new Uint8Array([2]))
    )
  );

  const recordSize = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(
    salt,
    recordSize,
    new Uint8Array([serverPublic.length]),
    serverPublic,
    sealed
  );
};

export const vapidAuthorization = async (endpoint: string, keys: VapidKeys) => {
  const json = (value: unknown) =>
    toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${json({ typ: "JWT", alg: "ES256" })}.${json({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: keys.subject,
  })}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    toJwk(fromBase64Url(keys.publicKey), keys.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      encoder.encode(unsigned)
    )
  );
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${keys.publicKey}`;
};

export const sendPush = async (
  target: PushTarget,
  payload: string,
  keys: VapidKeys
) =>
  fetch(target.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(target.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "3600",
      Urgency: "high",
    },
    body: await encryptPayload(payload, target),
  });

/** Browsers only ever use these. Anything else would let visitors aim our requests. */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export const isPushEndpoint = (value: string) => {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port } = new URL(value);
  return (
    protocol === "https:" &&
    port === "" &&
    PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
  );
};
