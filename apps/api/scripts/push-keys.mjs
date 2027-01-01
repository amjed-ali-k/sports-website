// Prints a new key pair for Web Push, in the form wrangler.toml takes it.
const pair = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"]
);
const publicKey = await crypto.subtle.exportKey("raw", pair.publicKey);
const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
console.log(`VAPID_PUBLIC_KEY = "${Buffer.from(publicKey).toString("base64url")}"`);
console.log(`VAPID_PRIVATE_KEY = "${d}"`);
