import type { Catalog } from "../types";

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const STORAGE_KEYS = {
  accounts: "palyer-saddam.accounts.v1",
  settings: "palyer-saddam.settings.v1",
  favorites: "palyer-saddam.favorites.v1",
  history: "palyer-saddam.history.v1",
  progress: "palyer-saddam.progress.v1",
  active: "palyer-saddam.active.v1",
  lastAccount: "palyer-saddam.last-account.v1",
  device: "palyer-saddam.device.v1",
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open("palyer-saddam-library", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("catalogs")) request.result.createObjectStore("catalogs", { keyPath: "accountId" });
      if (!request.result.objectStoreNames.contains("sources")) request.result.createObjectStore("sources");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(storeName: string, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}

export const catalogDB = {
  async save(catalog: Catalog) {
    try { await withStore("catalogs", "readwrite", (store) => store.put(catalog)); } catch { /* memory state remains usable */ }
  },
  async get(accountId: string): Promise<Catalog | undefined> {
    try { return await withStore<Catalog | undefined>("catalogs", "readonly", (store) => store.get(accountId) as IDBRequest<Catalog | undefined>); } catch { return undefined; }
  },
  async remove(accountId: string) {
    try {
      await withStore("catalogs", "readwrite", (store) => store.delete(accountId));
      await withStore("sources", "readwrite", (store) => store.delete(accountId));
    } catch { /* no-op */ }
  },
  async saveSource(accountId: string, text: string) {
    try { await withStore("sources", "readwrite", (store) => store.put(text, accountId)); } catch { /* large lists may exceed private-mode storage */ }
  },
  async getSource(accountId: string): Promise<string | undefined> {
    try { return await withStore<string | undefined>("sources", "readonly", (store) => store.get(accountId) as IDBRequest<string | undefined>); } catch { return undefined; }
  },
};

export function deviceIdentity() {
  const existing = loadJSON<string | null>(STORAGE_KEYS.device, null);
  if (existing) return existing;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = `PS-${Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  saveJSON(STORAGE_KEYS.device, id);
  return id;
}

export async function copyToClipboard(value: string) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); return true; }
  } catch { /* use the selection fallback below */ }
  try {
    const field = document.createElement("textarea");
    field.value = value; field.style.position = "fixed"; field.style.opacity = "0";
    document.body.appendChild(field); field.select();
    const copied = document.execCommand("copy"); field.remove(); return copied;
  } catch { return false; }
}

export function downloadFile(name: string, content: string, type = "application/json") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
