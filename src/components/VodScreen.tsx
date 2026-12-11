import { useEffect, useMemo, useState } from "react";
import { ArrowDownWideNarrow, Clock3, Grid2X2, Heart, Info, List, Play, Search, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../store/AppContext";
import { isItemHidden, isItemLocked, matchesQuery, sortItems } from "../lib/catalog";
import { CategoryList } from "./CategoryList";
import { EmptyState, IconButton, Poster } from "./UI";

export function VodScreen({ kind }: { kind: "movie" | "series" }) {
  const { catalog, settings, updateSettings, history, favorites, progress, openDetails, openPlayer, loadVodDetails, loadingMore, t } = useApp();
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [limit, setLimit] = useState(60);
  const [grid, setGrid] = useState(true);
  const all = useMemo(() => catalog?.items.filter((item) => item.kind === kind && !isItemHidden(item, settings)) ?? [], [catalog, settings, kind]);
  const filtered = useMemo(() => {
    let result = all;
    if (category === "favorites") result = result.filter((item) => favorites[item.id]);
    else if (category === "recent") {
      const recent = new Set(history.filter((entry) => entry.kind !== "live").map((entry) => entry.key));
      result = result.filter((item) => recent.has(item.id) && (kind === "series" || (progress[item.id]?.position ?? 0) > 0));
    } else if (category === "locked") result = result.filter((item) => isItemLocked(item, settings));
    else if (category !== "all") result = result.filter((item) => item.categoryId === category);
    return sortItems(result.filter((item) => matchesQuery(item, query)), kind, settings);
  }, [all, category, favorites, history, progress, settings, query, kind]);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  useEffect(() => { setCategory("all"); setQuery(""); setSelectedId(undefined); }, [kind, catalog?.accountId]);
  useEffect(() => { if (selected && selected.id !== selectedId) setSelectedId(selected.id); }, [selected, selectedId]);
  useEffect(() => { setLimit(60); }, [category, query, kind]);
  useEffect(() => {
    if (!selected || kind !== "movie" || selected.overview) return;
    const timer = window.setTimeout(() => { void loadVodDetails(selected).catch(() => undefined); }, 450);
    return () => clearTimeout(timer);
  }, [selected, kind, loadVodDetails]);
  if (!catalog) return null;
  const playSelected = () => {
    if (!selected) return;
    if (kind === "series") openDetails(selected);
    else openPlayer({ item: selected, queue: filtered, startAt: progress[selected.id]?.position });
  };
  const sortMode = kind === "movie" ? settings.vodSort : settings.seriesSort;
  return <div className="vod-screen">
    <div className="vod-categories"><CategoryList kind={kind} categories={catalog.categories} items={all} value={category} onChange={setCategory} /></div>
    <section className="vod-content">
      <div className="vod-toolbar"><label className="catalog-search vod-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchLibrary")} />{query && <button onClick={() => setQuery("")}><X /></button>}</label><div className="sort-control"><ArrowDownWideNarrow /><select value={sortMode} onChange={(event) => updateSettings(kind === "movie" ? { vodSort: event.target.value as typeof settings.vodSort } : { seriesSort: event.target.value as typeof settings.seriesSort })}><option value="added">{t("sortAdded")}</option><option value="name">{t("sortName")}</option><option value="rating">{t("sortRating")}</option></select></div><IconButton label={grid ? "List" : "Grid"} onClick={() => setGrid((value) => !value)}>{grid ? <List /> : <Grid2X2 />}</IconButton></div>
      {selected ? <><div className="vod-feature"><AnimatePresence mode="sync"><motion.div key={selected.id} className="vod-feature-bg" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ backgroundImage: `url("${selected.backdrop || selected.poster || ""}")` }} /></AnimatePresence><div className="vod-feature-shade" /><AnimatePresence mode="wait"><motion.div key={selected.id} className="vod-feature-copy" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}><span className="eyebrow">{selected.categoryName}</span><h2>{selected.name}</h2><div className="hero-meta">{selected.year && <span>{selected.year.slice(0, 4)}</span>}{selected.duration && <span><Clock3 />{selected.duration}</span>}{selected.rating && <span className="rating-chip"><Star />{selected.rating.toFixed(1)}</span>}</div><p>{selected.overview || t("noInfo")}</p>{selected.genre && <span className="feature-genre">{selected.genre}</span>}<div className="feature-buttons"><button className="hero-play" onClick={playSelected}><Play fill="currentColor" />{progress[selected.id]?.position ? t("resume") : t("play")}</button><button className="hero-info" onClick={() => openDetails(selected)}><Info />{t("details")}</button></div></motion.div></AnimatePresence></div>
        <div className="vod-results-heading"><h3>{category === "all" ? t("all") : category === "favorites" ? t("favorite") : category === "recent" ? t("continueWatching") : selected.categoryName}<span>{filtered.length}</span></h3></div>
        <motion.div layout className={`vod-grid ${grid ? "" : "vod-list"}`}>{filtered.slice(0, limit).map((item, index) => <motion.button layout key={item.id} className={`vod-poster ${selected.id === item.id ? "selected" : ""}`} onClick={() => setSelectedId(item.id)} onDoubleClick={() => openDetails(item)} initial={{ opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 18) * .025 }} whileFocus={{ scale: 1.04, zIndex: 2 }}><Poster item={item} showProgress />{favorites[item.id] && <Heart className="poster-favorite" fill="currentColor" />}<div><strong>{item.name}</strong><span>{item.year || item.categoryName}{item.rating ? ` • ★ ${item.rating.toFixed(1)}` : ""}</span></div></motion.button>)}</motion.div>
        {limit < filtered.length && <button className="load-more" onClick={() => setLimit((value) => value + 80)}>{t("more")} • {filtered.length - limit}</button>}
      </> : loadingMore ? <div className="screen-loader"><div className="loader-logo">S</div><h2>{t("syncing")}</h2><div className="skeleton-row"><i /><i /><i /><i /></div></div> : <EmptyState title={t("noItems")} text={t("libraryEmpty")} />}
    </section>
  </div>;
}
