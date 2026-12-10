import { useMemo, useState } from "react";
import { Heart, Search, X } from "lucide-react";
import { useApp } from "../store/AppContext";
import { isItemHidden, isItemLocked, matchesQuery } from "../lib/catalog";
import type { MediaItem, MediaKind } from "../types";
import { EmptyState, MediaCard } from "./UI";

export function FavoritesScreen() {
  const { catalog, favorites, settings, openDetails, openPlayer, t } = useApp();
  const [kind, setKind] = useState<"all" | MediaKind>("all");
  const [query, setQuery] = useState("");
  const items = useMemo(() => catalog?.items.filter((item) => favorites[item.id] && !isItemHidden(item, settings) && !(settings.parentalPin && isItemLocked(item, settings))).filter((item) => kind === "all" || item.kind === kind).filter((item) => matchesQuery(item, query)) ?? [], [catalog, favorites, settings, kind, query]);
  const select = (item: MediaItem) => item.kind === "live" ? openPlayer({ item, queue: items.filter((entry) => entry.kind === "live") }) : openDetails(item);
  return <div className="favorites-screen page-padding"><div className="favorites-intro"><div className="favorite-big-icon"><Heart fill="currentColor" /></div><div><span className="eyebrow">YOUR PERSONAL COLLECTION</span><h2>{t("favorites")}</h2><p>{items.length} {t("items")}</p></div><label className="catalog-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchLibrary")} />{query && <button onClick={() => setQuery("")}><X /></button>}</label></div><div className="search-kind-tabs">{([{ id: "all", label: t("all") }, { id: "live", label: t("live") }, { id: "movie", label: t("movies") }, { id: "series", label: t("series") }] as const).map((entry) => <button key={entry.id} className={kind === entry.id ? "active" : ""} onClick={() => setKind(entry.id)}>{entry.label}</button>)}</div>{items.length ? <div className="search-results-grid">{items.map((item) => <MediaCard key={item.id} item={item} onSelect={() => select(item)} showProgress />)}</div> : <EmptyState title={t("emptyFavorites")} text={t("addFavorite")} />}</div>;
}
