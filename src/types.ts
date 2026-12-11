export type Language = "ar" | "fr" | "en";
export type AccountType = "xtream" | "m3u" | "demo";
export type MediaKind = "live" | "movie" | "series";
export type View = "home" | "live" | "movies" | "series" | "favorites" | "search" | "settings" | "account";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  server?: string;
  username?: string;
  password?: string;
  m3uUrl?: string;
  fileName?: string;
  createdAt: number;
  lastSync?: number;
  status?: "idle" | "loading" | "ready" | "error";
  error?: string;
  expiration?: string;
  maxConnections?: string;
}

export interface MediaItem {
  id: string;
  accountId: string;
  streamId: string;
  kind: MediaKind;
  name: string;
  categoryId: string;
  categoryName: string;
  streamUrl: string;
  logo?: string;
  poster?: string;
  backdrop?: string;
  overview?: string;
  rating?: number;
  year?: string;
  duration?: string;
  durationSecs?: number;
  cast?: string;
  director?: string;
  genre?: string;
  container?: string;
  added?: number;
  num?: number;
  epgChannelId?: string;
}

export interface Category {
  id: string;
  name: string;
  kind: MediaKind;
}

export interface Catalog {
  accountId: string;
  items: MediaItem[];
  categories: Category[];
  syncedAt: number;
  /** true while only live channels were fetched (VOD/series still loading in background) */
  partial?: boolean;
}

export interface SeriesEpisode {
  id: string;
  name: string;
  overview?: string;
  poster?: string;
  durationSecs?: number;
  streamUrl: string;
  season: number;
  episode: number;
  rating?: number;
}

export interface SeasonGroup {
  season: number;
  name?: string;
  overview?: string;
  poster?: string;
  episodes: SeriesEpisode[];
}

export interface EpgProgram {
  id: string;
  title: string;
  description: string;
  start: number;
  end: number;
}

export interface Settings {
  language: Language;
  liveFormat: "m3u8" | "ts";
  liveSort: "default" | "name" | "number";
  vodSort: "added" | "name" | "rating";
  seriesSort: "added" | "name" | "rating";
  autoplay: boolean;
  resume: boolean;
  hideAdult: boolean;
  lockedCategories: string[];
  hiddenCategories: string[];
  parentalPin: string;
  volume: number;
  brightness: number;
  buffer: "low" | "normal" | "high";
  corsProxy: string;
  accent: "magenta" | "cyan" | "amber";
  showIntro: boolean;
}

export interface HistoryEntry {
  key: string;
  itemId: string;
  accountId: string;
  kind: MediaKind;
  name: string;
  logo?: string;
  poster?: string;
  at: number;
}

export interface ProgressEntry {
  position: number;
  duration: number;
  updatedAt: number;
}

export interface PlayRequest {
  item: MediaItem;
  queue: MediaItem[];
  startAt?: number;
  episodeName?: string;
  playKey?: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "success" | "error" | "info";
}
