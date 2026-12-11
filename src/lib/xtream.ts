import { Capacitor, CapacitorHttp } from "@capacitor/core";
import type { Account, Catalog, Category, EpgProgram, MediaItem, MediaKind, SeasonGroup, Settings } from "../types";

const numberValue = (value: unknown, fallback = 0) => {
  const parsed = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : fallback;
};

export function normalizeServer(input: string) {
  let value = input.trim();
  if (!value) throw new Error("INVALID_URL");
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || !url.hostname) throw new Error("INVALID_URL");
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/(player_api\.php|get\.php|xmltv\.php)$/i, "").replace(/\/+$/, "");
  return url.toString().replace(/\/$/, "");
}

function applyProxy(url: string, proxy?: string) {
  if (!proxy?.trim() || Capacitor.isNativePlatform()) return url;
  const template = proxy.trim();
  if (template.includes("{url}")) return template.replace("{url}", encodeURIComponent(url));
  if (/[=/?]$/.test(template)) return `${template}${encodeURIComponent(url)}`;
  return `${template.replace(/\/$/, "")}/${encodeURIComponent(url)}`;
}

async function request(url: string, asJson: boolean, proxy?: string): Promise<unknown> {
  const finalUrl = applyProxy(url, proxy);
  if (Capacitor.isNativePlatform()) {
    const response = await CapacitorHttp.get({
      url: finalUrl,
      headers: { Accept: asJson ? "application/json" : "text/plain,*/*", "User-Agent": "VLC/3.0.20 LibVLC/3.0.20" },
      connectTimeout: 20000,
      readTimeout: 60000,
      responseType: asJson ? "json" : "text",
    });
    if (response.status < 200 || response.status >= 400) throw new Error(`HTTP_${response.status}`);
    if (asJson && typeof response.data === "string") return JSON.parse(response.data);
    return response.data;
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 60000);
  try {
    const response = await fetch(finalUrl, { signal: controller.signal, headers: { Accept: asJson ? "application/json" : "text/plain,*/*" } });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
    if (asJson) {
      const text = await response.text();
      try { return JSON.parse(text); } catch { throw new Error("INVALID_JSON"); }
    }
    return await response.text();
  } finally {
    window.clearTimeout(timeout);
  }
}

function apiUrl(account: Account, action = "", extra: Record<string, string> = {}) {
  if (!account.server || !account.username || account.password === undefined) throw new Error("INVALID_URL");
  const params = new URLSearchParams({ username: account.username, password: account.password });
  if (action) params.set("action", action);
  Object.entries(extra).forEach(([key, value]) => params.set(key, value));
  return `${normalizeServer(account.server)}/player_api.php?${params.toString()}`;
}

async function api(account: Account, action = "", extra: Record<string, string> = {}, proxy?: string) {
  return request(apiUrl(account, action, extra), true, proxy);
}

function liveUrl(account: Account, streamId: string | number, format: Settings["liveFormat"]) {
  return `${normalizeServer(account.server!)}/live/${encodeURIComponent(account.username!)}/${encodeURIComponent(account.password!)}/${streamId}.${format}`;
}

function movieUrl(account: Account, streamId: string | number, container = "mp4") {
  return `${normalizeServer(account.server!)}/movie/${encodeURIComponent(account.username!)}/${encodeURIComponent(account.password!)}/${streamId}.${container || "mp4"}`;
}

function seriesUrl(account: Account, episodeId: string | number, container = "mp4") {
  return `${normalizeServer(account.server!)}/series/${encodeURIComponent(account.username!)}/${encodeURIComponent(account.password!)}/${episodeId}.${container || "mp4"}`;
}

const asArray = (payload: unknown): Record<string, unknown>[] => Array.isArray(payload) ? payload as Record<string, unknown>[] : [];
const text = (value: unknown) => value === null || value === undefined ? "" : String(value);
const categoryMap = (categories: Record<string, unknown>[]) => new Map(categories.map((category) => [text(category.category_id), text(category.category_name) || "Sans catégorie"]));

export async function authenticate(account: Account, proxy?: string) {
  const payload = await api(account, "", {}, proxy) as { user_info?: Record<string, unknown>; server_info?: Record<string, unknown> };
  const user = payload?.user_info;
  if (!user || numberValue(user.auth) === 0 || (text(user.status) && text(user.status).toLowerCase() !== "active")) throw new Error("AUTH_FAILED");
  return { user, server: payload.server_info ?? {} };
}

const xtreamFetcher = (account: Account, settings: Settings) => async (action: string) => {
  try { return asArray(await api(account, action, {}, settings.corsProxy)); } catch { return []; }
};

function addKnownCategories(categories: Category[], items: MediaItem[]) {
  const known = new Set(categories.map((category) => `${category.kind}:${category.id}`));
  items.forEach((item) => {
    if (item.categoryId && !known.has(`${item.kind}:${item.categoryId}`)) {
      known.add(`${item.kind}:${item.categoryId}`);
      categories.push({ id: item.categoryId, name: item.categoryName || "Other", kind: item.kind });
    }
  });
  return categories;
}

function buildLiveItems(account: Account, settings: Settings, live: Record<string, unknown>[], names: Map<string, string>) {
  return live.map((entry, index): MediaItem => {
    const streamId = text(entry.stream_id);
    const categoryId = text(entry.category_id);
    return {
      id: `${account.id}:live:${streamId}`, accountId: account.id, streamId, kind: "live",
      name: text(entry.name) || `Channel ${index + 1}`, categoryId, categoryName: names.get(categoryId) ?? "",
      streamUrl: liveUrl(account, streamId, settings.liveFormat), logo: text(entry.stream_icon) || undefined,
      epgChannelId: text(entry.epg_channel_id) || undefined, num: numberValue(entry.num, index + 1),
      added: numberValue(entry.added), container: settings.liveFormat,
    };
  });
}

/** Light first step: login + live channels only, so the app can open quickly. */
export async function fetchXtreamLive(account: Account, settings: Settings): Promise<{ catalog: Catalog; user: Record<string, unknown> }> {
  const auth = await authenticate(account, settings.corsProxy);
  const safe = xtreamFetcher(account, settings);
  const [liveCategories, live] = await Promise.all([safe("get_live_categories"), safe("get_live_streams")]);
  const liveNames = categoryMap(liveCategories);
  const items = buildLiveItems(account, settings, live, liveNames);
  const categories = liveCategories.map((c) => ({ id: text(c.category_id), name: text(c.category_name), kind: "live" as const }));
  if (!items.length) {
    // VOD-only account: nothing to show yet, so read the rest right away.
    const rest = await fetchXtreamRest(account, settings);
    if (!rest.items.length) throw new Error("EMPTY_PLAYLIST");
    return { catalog: { accountId: account.id, items: rest.items, categories: [...categories, ...rest.categories], syncedAt: Date.now() }, user: auth.user };
  }
  addKnownCategories(categories, items);
  return { catalog: { accountId: account.id, items, categories, syncedAt: Date.now(), partial: true }, user: auth.user };
}

/** Heavy second step (movies + series), run in the background after the app is open. */
export async function fetchXtreamRest(account: Account, settings: Settings): Promise<{ items: MediaItem[]; categories: Category[] }> {
  const safe = xtreamFetcher(account, settings);
  const [vodCategories, seriesCategories, vod, series] = await Promise.all([
    safe("get_vod_categories"), safe("get_series_categories"), safe("get_vod_streams"), safe("get_series"),
  ]);
  const vodNames = categoryMap(vodCategories);
  const seriesNames = categoryMap(seriesCategories);
  const categories: Category[] = [
    ...vodCategories.map((c) => ({ id: text(c.category_id), name: text(c.category_name), kind: "movie" as const })),
    ...seriesCategories.map((c) => ({ id: text(c.category_id), name: text(c.category_name), kind: "series" as const })),
  ];
  const items: MediaItem[] = [];
  vod.forEach((entry) => {
    const streamId = text(entry.stream_id);
    const categoryId = text(entry.category_id);
    const container = text(entry.container_extension) || "mp4";
    items.push({
      id: `${account.id}:movie:${streamId}`, accountId: account.id, streamId, kind: "movie",
      name: text(entry.name), categoryId, categoryName: vodNames.get(categoryId) ?? "",
      streamUrl: movieUrl(account, streamId, container), poster: text(entry.stream_icon) || undefined,
      backdrop: text(entry.stream_icon) || undefined, rating: numberValue(entry.rating || entry.rating_5based) || undefined,
      year: text(entry.releaseDate || entry.releasedate || entry.year) || undefined,
      added: numberValue(entry.added), container,
    });
  });
  series.forEach((entry) => {
    const streamId = text(entry.series_id);
    const categoryId = text(entry.category_id);
    const poster = text(entry.cover) || undefined;
    items.push({
      id: `${account.id}:series:${streamId}`, accountId: account.id, streamId, kind: "series",
      name: text(entry.name), categoryId, categoryName: seriesNames.get(categoryId) ?? "",
      streamUrl: "", poster, backdrop: text(entry.backdrop_path) || poster,
      overview: text(entry.plot) || undefined, rating: numberValue(entry.rating || entry.rating_5based) || undefined,
      year: text(entry.releaseDate || entry.releasedate || entry.year) || undefined,
      cast: text(entry.cast) || undefined, director: text(entry.director) || undefined,
      genre: text(entry.genre) || undefined, added: numberValue(entry.last_modified),
    });
  });
  addKnownCategories(categories, items);
  return { items, categories };
}

function decodeAttribute(line: string, key: string) {
  const double = line.match(new RegExp(`${key}="([^"]*)"`, "i"));
  if (double) return double[1];
  const single = line.match(new RegExp(`${key}='([^']*)'`, "i"));
  return single?.[1] ?? "";
}

export function parseM3U(source: string, account: Account): Catalog {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  const items: MediaItem[] = [];
  let currentGroup = "";
  let pending: { line: string; name: string; group: string } | null = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#EXTGRP:")) { currentGroup = line.slice(8).trim(); continue; }
    if (line.startsWith("#EXTINF:")) {
      let comma = -1; let quote = "";
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (quote) { if (ch === quote) quote = ""; } else if (ch === '"' || ch === "'") quote = ch; else if (ch === ",") { comma = i; break; }
      }
      if (comma < 0) comma = line.lastIndexOf(",");
      pending = { line, name: comma >= 0 ? line.slice(comma + 1).trim() || "Untitled" : "Untitled", group: decodeAttribute(line, "group-title") || currentGroup };
      continue;
    }
    if (line.startsWith("#")) continue;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(line)) { pending = null; continue; }
    const meta = pending ?? { line: "", name: decodeURIComponent(line.split("?")[0].split("/").pop() || "").replace(/\.[a-z0-9]{2,5}$/i, "") || `Stream ${items.length + 1}`, group: currentGroup };
    pending = null;
    const haystack = `${meta.group} ${meta.name}`.toLowerCase();
    const xtreamPath = line.match(/\/(live|movie|series)\/[^/]+\/[^/]+\/[^/?#]+$/i)?.[1]?.toLowerCase();
    const isSeries = xtreamPath ? xtreamPath === "series" : /series|séries|مسلسل|مسلسلات|episode|حلقات/.test(haystack);
    const isMovie = !isSeries && (xtreamPath ? xtreamPath === "movie" : /vod|movie|film|أفلام|فيلم|cinema|سينما/.test(haystack) || /\.(mp4|mkv|avi|mov|webm)(\?|#|$)/i.test(line));
    const kind: MediaKind = isSeries ? "series" : isMovie ? "movie" : "live";
    // WebView cannot play raw MPEG-TS; Xtream panels serve the same live stream as HLS.
    const streamUrl = kind === "live" && xtreamPath === "live" ? line.replace(/\.ts(?=$|\?)/i, ".m3u8") : line;
    const categoryName = meta.group || (kind === "live" ? "Live TV" : kind === "movie" ? "VOD" : "Series");
    const categoryId = `${kind}:${categoryName}`;
    const streamId = `${items.length + 1}`;
    items.push({
      id: `${account.id}:${kind}:${streamId}`, accountId: account.id, streamId, kind,
      name: decodeAttribute(meta.line, "tvg-name") || meta.name || `Stream ${streamId}`,
      categoryId, categoryName, streamUrl,
      logo: decodeAttribute(meta.line, "tvg-logo") || undefined,
      poster: kind === "live" ? undefined : decodeAttribute(meta.line, "tvg-logo") || undefined,
      epgChannelId: decodeAttribute(meta.line, "tvg-id") || undefined,
      num: kind === "live" ? items.filter((item) => item.kind === "live").length : undefined,
      container: streamUrl.split(".").pop()?.split(/[?#]/)[0]?.slice(0, 5),
    });
  }
  if (!items.length) throw new Error("EMPTY_PLAYLIST");
  const seen = new Set<string>();
  const categories: Category[] = [];
  items.forEach((item) => {
    if (!seen.has(item.categoryId)) { seen.add(item.categoryId); categories.push({ id: item.categoryId, name: item.categoryName, kind: item.kind }); }
  });
  return { accountId: account.id, items, categories, syncedAt: Date.now() };
}

export async function fetchM3UCatalog(account: Account, sourceText: string | undefined, proxy?: string) {
  const source = sourceText ?? text(await request(account.m3uUrl!, false, proxy));
  return { catalog: parseM3U(source, account), source };
}

export async function fetchVodDetails(account: Account, item: MediaItem, proxy?: string): Promise<Partial<MediaItem>> {
  if (account.type !== "xtream") return {};
  const payload = await api(account, "get_vod_info", { vod_id: item.streamId }, proxy) as { info?: Record<string, unknown>; movie_data?: Record<string, unknown> };
  const info = payload?.info ?? {};
  const data = payload?.movie_data ?? {};
  const backdrop = Array.isArray(info.backdrop_path) ? text(info.backdrop_path[0]) : text(info.backdrop_path);
  return {
    overview: text(info.plot || info.description) || undefined,
    cast: text(info.cast || info.actors) || undefined,
    director: text(info.director) || undefined,
    genre: text(info.genre) || undefined,
    rating: numberValue(info.rating || data.rating) || undefined,
    year: text(info.releasedate || info.releaseDate) || undefined,
    duration: text(info.duration) || undefined,
    durationSecs: numberValue(info.duration_secs) || undefined,
    backdrop: backdrop || item.poster,
    poster: text(info.movie_image || info.cover_big) || item.poster,
  };
}

export async function fetchSeriesDetails(account: Account, item: MediaItem, proxy?: string): Promise<{ seasons: SeasonGroup[]; details: Partial<MediaItem> }> {
  if (account.type !== "xtream") return { seasons: [], details: {} };
  const payload = await api(account, "get_series_info", { series_id: item.streamId }, proxy) as { info?: Record<string, unknown>; episodes?: Record<string, Record<string, unknown>[]> };
  const info = payload?.info ?? {};
  const seasonsMap = new Map<number, SeasonGroup>();
  Object.entries(payload?.episodes ?? {}).forEach(([seasonKey, entries]) => {
    const season = Number.parseInt(seasonKey, 10) || 1;
    const group: SeasonGroup = { season, episodes: [] };
    asArray(entries).forEach((entry, index) => {
      const episodeInfo = (entry.info ?? {}) as Record<string, unknown>;
      const id = text(entry.id);
      group.episodes.push({
        id, name: text(entry.title) || `Episode ${index + 1}`, season,
        episode: numberValue(entry.episode_num, index + 1), streamUrl: seriesUrl(account, id, text(entry.container_extension) || "mp4"),
        overview: text(episodeInfo.plot) || undefined, poster: text(episodeInfo.movie_image) || item.poster,
        durationSecs: numberValue(episodeInfo.duration_secs) || undefined, rating: numberValue(episodeInfo.rating) || undefined,
      });
    });
    seasonsMap.set(season, group);
  });
  const backdrop = Array.isArray(info.backdrop_path) ? text(info.backdrop_path[0]) : text(info.backdrop_path);
  return {
    seasons: Array.from(seasonsMap.values()).sort((a, b) => a.season - b.season),
    details: {
      overview: text(info.plot) || item.overview, cast: text(info.cast) || item.cast, director: text(info.director) || item.director,
      genre: text(info.genre) || item.genre, rating: numberValue(info.rating) || item.rating,
      year: text(info.releaseDate || info.releasedate) || item.year, poster: text(info.cover) || item.poster,
      backdrop: backdrop || item.backdrop,
    },
  };
}

function decodeBase64(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  try {
    const bytes = Uint8Array.from(atob(raw), (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch { return raw; }
}

export async function fetchEpg(account: Account, item: MediaItem, proxy?: string): Promise<EpgProgram[]> {
  if (account.type !== "xtream") return [];
  const payload = await api(account, "get_short_epg", { stream_id: item.streamId, limit: "8" }, proxy) as { epg_listings?: Record<string, unknown>[] };
  return asArray(payload?.epg_listings).map((entry) => {
    const start = numberValue(entry.start_timestamp) || new Date(text(entry.start).replace(" ", "T")).getTime() / 1000;
    const end = numberValue(entry.stop_timestamp) || new Date(text(entry.end).replace(" ", "T")).getTime() / 1000;
    return { id: text(entry.id), title: decodeBase64(entry.title), description: decodeBase64(entry.description), start, end };
  }).filter((program) => program.start > 0).sort((a, b) => a.start - b.start);
}

export function buildM3U(items: MediaItem[]) {
  const rows = ["#EXTM3U", "# Generated locally by PLAYER SADDAM"];
  items.forEach((item) => {
    rows.push(`#EXTINF:-1 tvg-id="${item.epgChannelId ?? ""}" tvg-name="${item.name.replace(/"/g, "")}" tvg-logo="${item.logo ?? item.poster ?? ""}" group-title="${item.categoryName.replace(/"/g, "")}",${item.name}`);
    rows.push(item.streamUrl);
  });
  return rows.join("\n");
}
