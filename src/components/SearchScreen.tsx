import { useDeferredValue, useMemo, useState } from "react";
import { Clapperboard, MonitorPlay, Radio, Search, X } from "lucide-react";
import { motion } from "motion/react";
import { useApp } from "../store/AppContext";
import { isItemHidden, isItemLocked, matchesQuery } from "../lib/catalog";
import type { MediaItem, MediaKind } from "../types";
import { EmptyState, MediaCard } from "./UI";

export function SearchScreen() {
  const { catalog, settings, history, openDetails, openPlayer, t } = useApp();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const [kind, setKind] = useState<"all" | MediaKind>("all");
  const [limit, setLimit] = useState(120);
  const results = useMemo(() => {
    if (!catalog) return [];
    return catalog.items.filter((item) => !isItemHidden(item, settings) && !(settings.parentalPin && isItemLocked(item, settings))).filter((item) => kind === "all" || item.kind === kind).filter((item) => matchesQuery(item, deferred)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [catalog, settings, kind, deferred]);
  const recent = useMemo(() => history.map((entry) => catalog?.items.find((item) => item.id === entry.key)).filter((item): item is MediaItem => Boolean(item)).filter((item) => !isItemHidden(item, settings) && !(settings.parentalPin && isItemLocked(item, settings))).filter((item, index, array) => array.findIndex((entry) => entry.id === item.id) === index).slice(0, 18), [history, catalog, settings]);
  const shown = deferred.trim() ? results : recent;
  const select = (item: MediaItem) => item.kind === "live" ? openPlayer({ item, queue: results.filter((entry) => entry.kind === "live") }) : openDetails(item);
  return <div className="search-screen page-padding">
    <div className="global-search-box"><Search /><input autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setLimit(120); }} placeholder={t("searchLibrary")} />{query && <button onClick={() => setQuery("")}><X /></button>}<span>{deferred.trim() ? `${results.length} ${t("results")}` : "PALYER SADDAM"}</span></div>
    <div className="search-kind-tabs">{([{ id: "all", label: t("all"), icon: <Search /> }, { id: "live", label: t("live"), icon: <Radio /> }, { id: "movie", label: t("movies"), icon: <Clapperboard /> }, { id: "series", label: t("series"), icon: <MonitorPlay /> }] as const).map((entry) => <button key={entry.id} className={kind === entry.id ? "active" : ""} onClick={() => setKind(entry.id)}>{entry.icon}{entry.label}</button>)}</div>
    <div className="search-heading"><h2>{deferred.trim() ? `${t("search")} “${deferred}”` : t("recent")}</h2><span>{shown.length}</span></div>
    {shown.length ? <motion.div layout className="search-results-grid">{shown.slice(0, deferred.trim() ? limit : 18).map((item, index) => <motion.div key={item.id} initial={{ opacity: 0, y: 24, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: Math.min(index, 16) * .025 }}><MediaCard item={item} onSelect={() => select(item)} showProgress /></motion.div>)}</motion.div> : <EmptyState title={t("noItems")} text={deferred.trim() ? undefined : t("libraryEmpty")} />}
    {deferred.trim() && limit < results.length && <button className="load-more" onClick={() => setLimit((value) => value + 120)}>{t("more")} • {results.length - limit}</button>}
  </div>;
}
