import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEMO_ACCOUNT, DEMO_CATALOG, DEMO_EPISODES } from "../data/demo";
import { translate } from "../lib/i18n";
import { catalogDB, downloadFile, loadJSON, saveJSON, STORAGE_KEYS } from "../lib/storage";
import { buildM3U, fetchEpg, fetchM3UCatalog, fetchSeriesDetails, fetchVodDetails, fetchXtreamLive, fetchXtreamRest, normalizeServer } from "../lib/xtream";
import type { Account, Catalog, EpgProgram, HistoryEntry, MediaItem, MediaKind, PlayRequest, ProgressEntry, SeasonGroup, Settings, ToastMessage, View } from "../types";

const DEFAULT_SETTINGS: Settings = {
  language: "ar", liveFormat: "m3u8", liveSort: "default", vodSort: "added", seriesSort: "added",
  autoplay: true, resume: true, hideAdult: false, lockedCategories: [], hiddenCategories: [], parentalPin: "",
  volume: 0.85, brightness: 1, buffer: "normal", corsProxy: "", accent: "magenta", showIntro: true,
};

interface AccountDraft extends Partial<Account> { name: string; type: Account["type"] }
interface AppContextValue {
  accounts: Account[]; activeAccount?: Account; activeId: string | null; catalog: Catalog | null;
  settings: Settings; favorites: Record<string, boolean>; history: HistoryEntry[]; progress: Record<string, ProgressEntry>;
  view: View; setView: (view: View) => void; loading: boolean; loadingMore: boolean; toasts: ToastMessage[];
  playRequest: PlayRequest | null; detailsItem: MediaItem | null; editorOpen: boolean; editingAccount?: Account;
  t: (key: string) => string; isFavorite: (item: MediaItem) => boolean;
  saveAccount: (draft: AccountDraft, sourceText?: string) => Promise<boolean>;
  selectAccount: (id: string) => Promise<void>; refreshAccount: () => Promise<void>; deleteAccount: (id: string) => void;
  openAccountEditor: (account?: Account) => void; closeAccountEditor: () => void;
  updateSettings: (patch: Partial<Settings>) => void; toggleFavorite: (item: MediaItem) => void;
  openPlayer: (request: PlayRequest) => void; closePlayer: () => void; saveProgress: (key: string, position: number, duration: number) => void;
  openDetails: (item: MediaItem) => void; closeDetails: () => void;
  loadVodDetails: (item: MediaItem) => Promise<MediaItem>; loadSeries: (item: MediaItem) => Promise<{ seasons: SeasonGroup[]; item: MediaItem }>;
  getEpg: (item: MediaItem) => Promise<EpgProgram[]>; clearHistory: (kind?: MediaKind | "vod") => void;
  notify: (text: string, tone?: ToastMessage["tone"]) => void; dismissToast: (id: number) => void;
  exportBackup: () => void; importBackup: (text: string) => boolean; exportFavorites: () => void;
  switchToAccounts: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const initialAccounts = loadJSON<Account[] | null>(STORAGE_KEYS.accounts, null) ?? [DEMO_ACCOUNT];
const storedActive = loadJSON<string | null>(STORAGE_KEYS.active, null);
const rememberedAccount = loadJSON<string | null>(STORAGE_KEYS.lastAccount, null);
const initialActive = [storedActive, rememberedAccount].find((id) => id && initialAccounts.some((account) => account.id === id)) ?? null;

function accountError(error: unknown) {
  const code = error instanceof Error ? error.message : "CONNECTION_ERROR";
  if (code === "AUTH_FAILED") return "authError";
  if (code === "INVALID_URL" || code === "INVALID_JSON") return "invalidUrl";
  if (code === "EMPTY_PLAYLIST") return "emptyPlaylist";
  return "connectionError";
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [activeId, setActiveId] = useState<string | null>(initialActive && initialAccounts.some((a) => a.id === initialActive) ? initialActive : null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...loadJSON<Partial<Settings>>(STORAGE_KEYS.settings, {}) }));
  const [favorites, setFavorites] = useState<Record<string, boolean>>(() => loadJSON(STORAGE_KEYS.favorites, {}));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadJSON(STORAGE_KEYS.history, []));
  const [progress, setProgress] = useState<Record<string, ProgressEntry>>(() => loadJSON(STORAGE_KEYS.progress, {}));
  const [view, setViewState] = useState<View>("home");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const [playRequest, setPlayRequest] = useState<PlayRequest | null>(null);
  const [detailsItem, setDetailsItem] = useState<MediaItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | undefined>();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const accountsRef = useRef(accounts);
  const settingsRef = useRef(settings);
  const requestToken = useRef(0);
  const toastId = useRef(0);
  accountsRef.current = accounts;
  settingsRef.current = settings;

  const t = useCallback((key: string) => translate(settings.language, key), [settings.language]);
  const notify = useCallback((text: string, tone: ToastMessage["tone"] = "info") => {
    const id = ++toastId.current;
    setToasts((current) => [...current.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);

  useEffect(() => { saveJSON(STORAGE_KEYS.accounts, accounts); }, [accounts]);
  useEffect(() => { saveJSON(STORAGE_KEYS.settings, settings); }, [settings]);
  useEffect(() => { saveJSON(STORAGE_KEYS.favorites, favorites); }, [favorites]);
  useEffect(() => { saveJSON(STORAGE_KEYS.history, history.slice(0, 150)); }, [history]);
  useEffect(() => {
    const entries = Object.entries(progress).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 250);
    saveJSON(STORAGE_KEYS.progress, Object.fromEntries(entries));
  }, [progress]);
  useEffect(() => { saveJSON(STORAGE_KEYS.active, activeId); }, [activeId]);
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.accent = settings.accent;
  }, [settings.language, settings.accent]);

  const patchAccount = useCallback((id: string, patch: Partial<Account>) => {
    setAccounts((current) => current.map((account) => account.id === id ? { ...account, ...patch } : account));
  }, []);

  const enterAccount = useCallback((account: Account) => {
    setActiveId(account.id);
    saveJSON(STORAGE_KEYS.active, account.id);
    saveJSON(STORAGE_KEYS.lastAccount, account.id);
    setPlayRequest(null);
    setDetailsItem(null);
    setViewState("home");
  }, []);

  // Movies + series are heavy: they load in the background after the live channels are already usable.
  const loadRest = useCallback(async (account: Account, base: Catalog, token: number) => {
    if (account.type !== "xtream") return;
    setLoadingMore(true);
    try {
      const rest = await fetchXtreamRest(account, settingsRef.current);
      if (token !== requestToken.current) return;
      const full: Catalog = { ...base, items: [...base.items, ...rest.items], categories: [...base.categories, ...rest.categories], syncedAt: Date.now(), partial: false };
      setCatalog((current) => current && current.accountId === account.id ? full : current);
      await catalogDB.save(full);
    } catch { /* live channels stay usable; a refresh retries the rest */ } finally {
      if (token === requestToken.current) setLoadingMore(false);
    }
  }, []);

  const syncAccount = useCallback(async (account: Account, sourceText?: string, token?: number, enter = false) => {
    const currentToken = token ?? ++requestToken.current;
    setLoading(true);
    patchAccount(account.id, { status: "loading", error: undefined });
    try {
      let nextCatalog: Catalog;
      let expiration: string | undefined;
      let maxConnections: string | undefined;
      if (account.type === "demo") {
        nextCatalog = { ...DEMO_CATALOG, syncedAt: Date.now() };
      } else if (account.type === "xtream") {
        const result = await fetchXtreamLive(account, settingsRef.current);
        nextCatalog = result.catalog;
        expiration = String(result.user.exp_date ?? "") || undefined;
        maxConnections = String(result.user.max_connections ?? "") || undefined;
      } else {
        const cachedSource = sourceText ?? (account.fileName ? await catalogDB.getSource(account.id) : undefined);
        const result = await fetchM3UCatalog(account, cachedSource, settingsRef.current.corsProxy);
        nextCatalog = result.catalog;
        if (account.fileName && sourceText) await catalogDB.saveSource(account.id, sourceText);
      }
      if (currentToken !== requestToken.current) return;
      if (enter) enterAccount(account);
      setCatalog(nextCatalog);
      await catalogDB.save(nextCatalog);
      patchAccount(account.id, { status: "ready", lastSync: Date.now(), expiration, maxConnections, error: undefined });
      notify(translate(settingsRef.current.language, "connected"), "success");
      if (nextCatalog.partial) void loadRest(account, nextCatalog, currentToken);
    } catch (error) {
      if (currentToken !== requestToken.current) return;
      const key = accountError(error);
      patchAccount(account.id, { status: "error", error: key });
      notify(translate(settingsRef.current.language, key), "error");
    } finally {
      if (currentToken === requestToken.current) setLoading(false);
    }
  }, [notify, patchAccount, enterAccount, loadRest]);

  const activateAccount = useCallback(async (account: Account, force = false, sourceText?: string) => {
    const token = ++requestToken.current;
    setLoadingMore(false);
    if (account.type === "demo") {
      enterAccount(account);
      setCatalog({ ...DEMO_CATALOG, syncedAt: Date.now() });
      patchAccount(account.id, { status: "ready", error: undefined });
      setLoading(false);
      return;
    }
    if (!force) {
      setLoading(true);
      const cached = await catalogDB.get(account.id);
      if (token !== requestToken.current) return;
      if (cached) {
        enterAccount(account);
        setCatalog(cached);
        setLoading(false);
        patchAccount(account.id, { status: "ready", error: undefined });
        if (cached.partial) void loadRest(account, cached, token);
        return;
      }
    }
    // Nothing cached (new account or manual refresh): read the channels first, then open the player.
    const alreadyInside = activeIdRef.current === account.id;
    if (alreadyInside) { enterAccount(account); setCatalog(null); }
    await syncAccount(account, sourceText, token, !alreadyInside);
  }, [patchAccount, syncAccount, enterAccount, loadRest]);

  const activatedInitially = useRef(false);
  useEffect(() => {
    if (activatedInitially.current) return;
    activatedInitially.current = true;
    const account = accountsRef.current.find((entry) => entry.id === activeId);
    if (account) void activateAccount(account);
  }, [activateAccount, activeId]);

  const saveAccount = useCallback(async (draft: AccountDraft, sourceText?: string) => {
    try {
      if (!draft.name.trim()) throw new Error("REQUIRED");
      if (draft.type === "xtream" && (!draft.server || !draft.username || draft.password === undefined || draft.password === "")) throw new Error("REQUIRED");
      if (draft.type === "m3u" && !sourceText && !draft.m3uUrl && !draft.fileName) throw new Error("REQUIRED");
      const existing = draft.id ? accountsRef.current.find((account) => account.id === draft.id) : undefined;
      const account: Account = {
        ...existing, ...draft, id: draft.id ?? crypto.randomUUID(), name: draft.name.trim(), createdAt: existing?.createdAt ?? Date.now(),
        server: draft.type === "xtream" ? normalizeServer(draft.server!) : undefined,
        m3uUrl: draft.type === "m3u" && draft.m3uUrl ? new URL(draft.m3uUrl).toString() : undefined,
        fileName: sourceText ? draft.fileName : existing?.fileName,
        status: "loading", error: undefined,
      };
      const nextAccounts = existing ? accountsRef.current.map((entry) => entry.id === account.id ? account : entry) : [...accountsRef.current, account];
      accountsRef.current = nextAccounts;
      setAccounts(nextAccounts);
      // Persist credentials before any network request, so closing during sync never loses them.
      saveJSON(STORAGE_KEYS.accounts, nextAccounts);
      setEditorOpen(false);
      await activateAccount(account, true, sourceText);
      if (!existing) notify(translate(settingsRef.current.language, "accountAdded"), "success");
      return true;
    } catch (error) {
      notify(translate(settingsRef.current.language, error instanceof Error && error.message === "REQUIRED" ? "required" : "invalidUrl"), "error");
      return false;
    }
  }, [activateAccount, notify]);

  const selectAccount = useCallback(async (id: string) => {
    const account = accountsRef.current.find((entry) => entry.id === id);
    if (account) await activateAccount(account);
  }, [activateAccount]);
  const refreshAccount = useCallback(async () => {
    const account = accountsRef.current.find((entry) => entry.id === activeId);
    if (account) await activateAccount(account, true);
  }, [activateAccount, activeId]);
  const deleteAccount = useCallback((id: string) => {
    ++requestToken.current;
    const remaining = accountsRef.current.filter((account) => account.id !== id);
    if (loadJSON<string | null>(STORAGE_KEYS.lastAccount, null) === id) saveJSON(STORAGE_KEYS.lastAccount, remaining[0]?.id ?? null);
    setAccounts(remaining);
    void catalogDB.remove(id);
    setFavorites((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
    setHistory((current) => current.filter((entry) => entry.accountId !== id));
    setProgress((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
    if (activeId === id) { setActiveId(null); setCatalog(null); setPlayRequest(null); }
    notify(translate(settingsRef.current.language, "accountDeleted"), "success");
  }, [activeId, notify]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    const previous = settingsRef.current;
    setSettings((current) => ({ ...current, ...patch }));
    if (patch.liveFormat && patch.liveFormat !== previous.liveFormat) {
      setCatalog((current) => {
        if (!current) return current;
        const account = accountsRef.current.find((entry) => entry.id === current.accountId);
        if (account?.type !== "xtream") return current;
        const next = { ...current, items: current.items.map((item) => item.kind === "live" ? { ...item, streamUrl: item.streamUrl.replace(/\.(m3u8|ts)$/i, `.${patch.liveFormat}`), container: patch.liveFormat } : item) };
        void catalogDB.save(next);
        return next;
      });
    }
  }, []);

  const toggleFavorite = useCallback((item: MediaItem) => {
    setFavorites((current) => ({ ...current, [item.id]: !current[item.id] }));
  }, []);
  const isFavorite = useCallback((item: MediaItem) => Boolean(favorites[item.id]), [favorites]);
  const openPlayer = useCallback((request: PlayRequest) => {
    const entry: HistoryEntry = { key: request.item.id, itemId: request.item.streamId, accountId: request.item.accountId, kind: request.item.kind, name: request.item.name, logo: request.item.logo, poster: request.item.poster, at: Date.now() };
    setHistory((current) => [entry, ...current.filter((item) => item.key !== entry.key)].slice(0, 150));
    setPlayRequest(request);
    setDetailsItem(null);
  }, []);
  const closePlayer = useCallback(() => setPlayRequest(null), []);
  const saveProgress = useCallback((key: string, position: number, duration: number) => {
    if (!settingsRef.current.resume || !Number.isFinite(position)) return;
    setProgress((current) => ({ ...current, [key]: { position, duration, updatedAt: Date.now() } }));
  }, []);
  const openDetails = useCallback((item: MediaItem) => setDetailsItem(item), []);
  const closeDetails = useCallback(() => setDetailsItem(null), []);
  const setView = useCallback((next: View) => { setDetailsItem(null); setViewState(next); }, []);
  const openAccountEditor = useCallback((account?: Account) => { setEditingAccount(account); setEditorOpen(true); }, []);
  const closeAccountEditor = useCallback(() => setEditorOpen(false), []);
  const switchToAccounts = useCallback(() => { setActiveId(null); setCatalog(null); setPlayRequest(null); setDetailsItem(null); ++requestToken.current; }, []);

  const loadVodDetails = useCallback(async (item: MediaItem) => {
    const account = accountsRef.current.find((entry) => entry.id === item.accountId);
    if (!account || account.type !== "xtream") return item;
    const details = await fetchVodDetails(account, item, settingsRef.current.corsProxy);
    const merged = { ...item, ...details };
    setCatalog((current) => {
      if (!current) return current;
      const next = { ...current, items: current.items.map((entry) => entry.id === item.id ? merged : entry) };
      void catalogDB.save(next);
      return next;
    });
    setDetailsItem((current) => current?.id === item.id ? merged : current);
    return merged;
  }, []);

  const loadSeries = useCallback(async (item: MediaItem) => {
    const account = accountsRef.current.find((entry) => entry.id === item.accountId);
    if (account?.type === "demo") return { seasons: DEMO_EPISODES[item.streamId] ?? [], item };
    if (!account || account.type !== "xtream") return { seasons: [], item };
    const result = await fetchSeriesDetails(account, item, settingsRef.current.corsProxy);
    const merged = { ...item, ...result.details };
    setCatalog((current) => {
      if (!current) return current;
      const next = { ...current, items: current.items.map((entry) => entry.id === item.id ? merged : entry) };
      void catalogDB.save(next);
      return next;
    });
    return { seasons: result.seasons, item: merged };
  }, []);
  const getEpg = useCallback(async (item: MediaItem) => {
    const account = accountsRef.current.find((entry) => entry.id === item.accountId);
    return account ? fetchEpg(account, item, settingsRef.current.corsProxy) : [];
  }, []);
  const clearHistory = useCallback((kind?: MediaKind | "vod") => {
    setHistory((current) => !kind ? [] : current.filter((entry) => kind === "vod" ? entry.kind === "live" : entry.kind !== kind));
    if (!kind || kind === "vod") setProgress((current) => kind ? Object.fromEntries(Object.entries(current).filter(([key]) => key.includes(":live:"))) : {});
    notify(translate(settingsRef.current.language, "historyCleared"), "success");
  }, [notify]);

  const exportBackup = useCallback(() => {
    const payload = { app: "PLAYER SADDAM", version: 1, exportedAt: new Date().toISOString(), accounts, settings, favorites, history, progress };
    downloadFile(`PLAYER-SADDAM-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
  }, [accounts, settings, favorites, history, progress]);
  const importBackup = useCallback((source: string) => {
    try {
      const data = JSON.parse(source) as Partial<{ accounts: Account[]; settings: Settings; favorites: Record<string, boolean>; history: HistoryEntry[]; progress: Record<string, ProgressEntry> }>;
      if (!Array.isArray(data.accounts) || data.accounts.some((account) => !account.id || !account.name || !account.type)) throw new Error("invalid");
      setAccounts(data.accounts); if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      if (data.favorites) setFavorites(data.favorites); if (data.history) setHistory(data.history); if (data.progress) setProgress(data.progress);
      if (!data.accounts.some((account) => account.id === activeId)) { setActiveId(null); setCatalog(null); }
      notify(translate(settingsRef.current.language, "backupImported"), "success");
      return true;
    } catch { notify(translate(settingsRef.current.language, "importInvalid"), "error"); return false; }
  }, [activeId, notify]);
  const exportFavorites = useCallback(() => {
    const items = catalog?.items.filter((item) => item.kind === "live" && favorites[item.id]) ?? [];
    if (!items.length) { notify(translate(settingsRef.current.language, "favoriteExportEmpty"), "error"); return; }
    downloadFile("PLAYER-SADDAM-favorites.m3u", buildM3U(items), "audio/x-mpegurl");
  }, [catalog, favorites, notify]);

  const value = useMemo<AppContextValue>(() => ({
    accounts, activeAccount: accounts.find((account) => account.id === activeId), activeId, catalog, settings, favorites, history, progress,
    view, setView, loading, loadingMore, toasts, playRequest, detailsItem, editorOpen, editingAccount, t, isFavorite,
    saveAccount, selectAccount, refreshAccount, deleteAccount, openAccountEditor, closeAccountEditor, updateSettings,
    toggleFavorite, openPlayer, closePlayer, saveProgress, openDetails, closeDetails, loadVodDetails, loadSeries, getEpg,
    clearHistory, notify, dismissToast, exportBackup, importBackup, exportFavorites, switchToAccounts,
  }), [accounts, activeId, catalog, settings, favorites, history, progress, view, setView, loading, loadingMore, toasts, playRequest, detailsItem, editorOpen, editingAccount, t, isFavorite, saveAccount, selectAccount, refreshAccount, deleteAccount, openAccountEditor, closeAccountEditor, updateSettings, toggleFavorite, openPlayer, closePlayer, saveProgress, openDetails, closeDetails, loadVodDetails, loadSeries, getEpg, clearHistory, notify, dismissToast, exportBackup, importBackup, exportFavorites, switchToAccounts]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
