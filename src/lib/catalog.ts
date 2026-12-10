import type { MediaItem, MediaKind, Settings } from "../types";

export const categoryKey = (item: Pick<MediaItem, "kind" | "categoryId">) => `${item.kind}:${item.categoryId}`;
export const isAdult = (name: string) => /(^|\s|[+_|-])(xxx|adult|18\+|\+18|porn|للكبار|اباحي|إباحي)(\s|$|[+_|-])/i.test(name);
export function isItemHidden(item: MediaItem, settings: Settings) {
  return settings.hiddenCategories.includes(categoryKey(item)) || (settings.hideAdult && isAdult(`${item.categoryName} ${item.name}`));
}
export function isItemLocked(item: MediaItem, settings: Settings) {
  return settings.lockedCategories.includes(categoryKey(item)) || (settings.hideAdult && isAdult(item.categoryName));
}
export function sortItems(items: MediaItem[], kind: MediaKind, settings: Settings) {
  const mode = kind === "live" ? settings.liveSort : kind === "movie" ? settings.vodSort : settings.seriesSort;
  return [...items].sort((a, b) => {
    if (mode === "name") return a.name.localeCompare(b.name, undefined, { numeric: true });
    if (mode === "number") return (a.num ?? 0) - (b.num ?? 0);
    if (mode === "rating") return (b.rating ?? 0) - (a.rating ?? 0);
    if (mode === "added") return (b.added ?? 0) - (a.added ?? 0);
    return 0;
  });
}
export function matchesQuery(item: MediaItem, query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return true;
  return `${item.name} ${item.categoryName} ${item.genre ?? ""} ${item.cast ?? ""}`.toLocaleLowerCase().includes(normalized);
}
