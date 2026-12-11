/**
 * Player Saddam activation. Three ways to hand an account to a device, all end-to-end encrypted (AES-GCM):
 *  1. QR   – random topic + random key, both carried only in the QR link's #fragment (strongest).
 *  2. KEY  – the 8-digit device key shown in the app (like a MAC). The customer types it on the website.
 *  3. PIN  – the website creates a 6-digit PIN after the account is typed; the customer enters it in the app.
 * KEY/PIN derive the topic name and the AES key from the digits with PBKDF2, so the relay only sees ciphertext
 * on an unguessable-by-enumeration topic. Messages stay on the relay for ~12 h, then disappear.
 */
export const PAIR_SITE = "https://zakizaki25267-glitch.github.io/palyer-saddam/";
export const PAIR_RELAY = "https://ntfy.sh";
const KDF_SALT = "player-saddam/v1";
const KDF_ITERATIONS = 150000;

export interface PairPayload {
  v: 1;
  type: "xtream" | "m3u";
  name: string;
  server?: string;
  username?: string;
  password?: string;
  m3uUrl?: string;
}

export interface Pairing { topic: string; key: string; url: string }
export interface Target { topic: string; key: string }

const toB64Url = (bytes: Uint8Array) => {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromB64Url = (text: string) => {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

export function createPairing(): Pairing {
  const topic = `ps${toB64Url(crypto.getRandomValues(new Uint8Array(16)))}`;
  const key = toB64Url(crypto.getRandomValues(new Uint8Array(32)));
  return { topic, key, url: `${PAIR_SITE}#t=${topic}&k=${key}` };
}

/** Persistent 8-digit key of this installation, shown as 0000-0000. */
export function getDeviceKey(): string {
  try {
    const saved = localStorage.getItem("ps-device-key");
    if (saved && /^\d{8}$/.test(saved)) return saved;
  } catch { /* storage unavailable */ }
  const [a, b] = crypto.getRandomValues(new Uint32Array(2));
  const digits = `${String(a % 10000).padStart(4, "0")}${String(b % 10000).padStart(4, "0")}`;
  try { localStorage.setItem("ps-device-key", digits); } catch { /* ignore */ }
  return digits;
}
export const formatDeviceKey = (digits: string) => `${digits.slice(0, 4)}-${digits.slice(4)}`;
export const onlyDigits = (value: string) => value.replace(/\D/g, "");

export async function deriveSecret(kind: "dev" | "pin", digits: string): Promise<Target> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${kind}:${digits}`), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(KDF_SALT), iterations: KDF_ITERATIONS }, material, 512));
  return { key: toB64Url(bits.slice(0, 32)), topic: `ps${kind[0]}${toB64Url(bits.slice(32, 48))}` };
}

const clean = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 600) : undefined;

export async function decryptPayload(key: string, data: string): Promise<PairPayload> {
  const raw = fromB64Url(data.trim());
  if (raw.length < 29) throw new Error("PAYLOAD");
  const cryptoKey = await crypto.subtle.importKey("raw", fromB64Url(key), "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, cryptoKey, raw.slice(12));
  const parsed = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
  const type = parsed.type === "m3u" ? "m3u" : parsed.type === "xtream" ? "xtream" : undefined;
  if (!type) throw new Error("PAYLOAD");
  return {
    v: 1, type, name: clean(parsed.name) || "Playlist",
    server: clean(parsed.server), username: clean(parsed.username),
    password: typeof parsed.password === "string" ? parsed.password.slice(0, 200) : undefined,
    m3uUrl: clean(parsed.m3uUrl),
  };
}

/* ---- "already delivered" bookkeeping, so reopening the dialog never re-adds the same account ---- */
const SEEN_KEY = "ps-pair-seen";
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]") as string[]; } catch { return []; } };
export const hasSeen = (id: string) => readSeen().includes(id);
export const markSeen = (id: string) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...readSeen().filter((entry) => entry !== id), id].slice(-60))); } catch { /* ignore */ } };

interface RelayMessage { id: string; message: string }

/** One-shot download ("تحميل"): newest message first. */
export async function fetchMessages(topic: string): Promise<RelayMessage[]> {
  const response = await fetch(`${PAIR_RELAY}/${topic}/json?poll=1&since=all`);
  if (!response.ok) return [];
  const found: RelayMessage[] = [];
  (await response.text()).split("\n").forEach((line) => {
    if (!line.trim()) return;
    try { const entry = JSON.parse(line) as { event?: string; id?: string; message?: string }; if (entry.event === "message" && entry.message) found.push({ id: String(entry.id ?? entry.message.slice(0, 24)), message: entry.message }); } catch { /* skip */ }
  });
  return found.reverse();
}

/** Downloads and returns the newest decryptable payload of a target (or null). `skipSeen` ignores already-added ones. */
export async function downloadPayload(target: Target, skipSeen: boolean): Promise<{ id: string; payload: PairPayload } | null> {
  for (const entry of await fetchMessages(target.topic)) {
    if (skipSeen && hasSeen(entry.id)) continue;
    try { return { id: entry.id, payload: await decryptPayload(target.key, entry.message) }; } catch { /* not for us, try older */ }
  }
  return null;
}

/** Live listening on several targets at once (QR + device key). Returns a stop function. */
export function listenForPairing(targets: Target[], onPayload: (payload: PairPayload, id: string) => void): () => void {
  let closed = false;
  const sources = targets.map((target) => {
    const source = new EventSource(`${PAIR_RELAY}/${target.topic}/sse?since=all`);
    source.onmessage = async (event) => {
      if (closed) return;
      try {
        const message = JSON.parse(event.data) as { event?: string; id?: string; message?: string };
        if (message.event !== "message" || !message.message) return;
        const id = String(message.id ?? message.message.slice(0, 24));
        if (hasSeen(id)) return;
        const payload = await decryptPayload(target.key, message.message);
        if (closed) return;
        closed = true;
        sources.forEach((entry) => entry.close());
        onPayload(payload, id);
      } catch { /* ignore anything that is not a valid encrypted payload */ }
    };
    return source;
  });
  return () => { closed = true; sources.forEach((source) => source.close()); };
}
