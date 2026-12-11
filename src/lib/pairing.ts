/**
 * QR activation: the TV/phone shows a QR code that opens the activation website (GitHub Pages).
 * The customer types the account there; the browser encrypts it (AES-GCM) with a key that only lives in
 * the QR link's #fragment, then drops the ciphertext into a one-time random topic of a public relay.
 * The app listens on that topic, decrypts locally and adds the account. The relay never sees the data.
 */
export const PAIR_SITE = "https://zakizaki25267-glitch.github.io/palyer-saddam/";
export const PAIR_RELAY = "https://ntfy.sh";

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

/** Starts listening; returns a function that stops it. */
export function listenForPairing(pairing: Pairing, onPayload: (payload: PairPayload) => void): () => void {
  let closed = false;
  const source = new EventSource(`${PAIR_RELAY}/${pairing.topic}/sse`);
  source.onmessage = async (event) => {
    if (closed) return;
    try {
      const message = JSON.parse(event.data) as { event?: string; message?: string };
      if (message.event !== "message" || !message.message) return;
      const payload = await decryptPayload(pairing.key, message.message);
      if (closed) return;
      closed = true;
      source.close();
      onPayload(payload);
    } catch { /* ignore anything that is not a valid encrypted payload */ }
  };
  return () => { closed = true; source.close(); };
}
