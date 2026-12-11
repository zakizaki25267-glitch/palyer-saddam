import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Heart, List, LoaderCircle, Play, Radio, Search, Tv, X } from "lucide-react";
import { useApp } from "../store/AppContext";
import { isItemHidden, isItemLocked, matchesQuery, sortItems } from "../lib/catalog";
import type { EpgProgram, MediaItem } from "../types";
import { CategoryList } from "./CategoryList";
import { EmptyState, IconButton, Modal } from "./UI";
import { InlinePlayer } from "./VideoPlayer";

function ChannelLogo({ item }: { item: MediaItem }) {
  return <div className="channel-logo"><span>{item.name.charAt(0)}</span>{item.logo && <img src={item.logo} alt="" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.style.display = "none"; }} />}</div>;
}

const ChannelRow = memo(function ChannelRow({ channel, index, active, favorite, onSelect, onOpen }: { channel: MediaItem; index: number; active: boolean; favorite: boolean; onSelect: (channel: MediaItem) => void; onOpen: (channel: MediaItem) => void }) {
  return <button className={`channel-row ${active ? "active" : ""}`} onClick={() => onSelect(channel)} onDoubleClick={() => onOpen(channel)}><span className="channel-number">{channel.num ?? index + 1}</span><ChannelLogo item={channel} /><strong>{channel.name}</strong>{favorite && <Heart className="channel-favorite" fill="currentColor" />}{active && <Radio className="channel-playing" />}</button>;
});

function LiveEpg({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const { getEpg, t } = useApp();
  const [programs, setPrograms] = useState<EpgProgram[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; setLoading(true); void getEpg(item).then((result) => { if (active) setPrograms(result); }).catch(() => { if (active) setPrograms([]); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [item, getEpg]);
  const now = Date.now() / 1000;
  return <Modal label={t("epg")} onClose={onClose} className="epg-modal"><div className="epg-modal-header"><div><span>{item.categoryName}</span><h2>{item.name}</h2></div><IconButton label={t("close")} onClick={onClose}><X /></IconButton></div>{loading ? <div className="center-loading"><LoaderCircle className="spin" />{t("loading")}</div> : <div className="epg-timeline">{programs.length ? programs.map((program) => <article key={`${program.id}-${program.start}`} className={program.start <= now && program.end >= now ? "current" : ""}><div className="epg-time"><strong>{new Date(program.start * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><span>{new Date(program.end * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div><i /><div><h3>{program.title || t("noInfo")}</h3><p>{program.description || t("noDescription")}</p>{program.start <= now && program.end >= now && <span className="epg-now">{t("now")}</span>}</div></article>) : <EmptyState title={t("noEpg")} />}</div>}</Modal>;
}

export function LiveScreen() {
  const { catalog, settings, history, favorites, toggleFavorite, isFavorite, openPlayer, t } = useApp();
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [limit, setLimit] = useState(60);
  const deferredQuery = useDeferredValue(query);
  const [epgOpen, setEpgOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"categories" | "channels" | "preview">("channels");
  const all = useMemo(() => catalog?.items.filter((item) => item.kind === "live" && !isItemHidden(item, settings)) ?? [], [catalog, settings]);
  const filtered = useMemo(() => {
    let result = all;
    if (category === "favorites") result = result.filter((item) => favorites[item.id]);
    else if (category === "recent") { const recent = new Set(history.filter((entry) => entry.kind === "live").map((entry) => entry.key)); result = result.filter((item) => recent.has(item.id)); }
    else if (category === "locked") result = result.filter((item) => isItemLocked(item, settings));
    else if (category !== "all") result = result.filter((item) => item.categoryId === category);
    return sortItems(result.filter((item) => matchesQuery(item, deferredQuery)), "live", settings);
  }, [all, category, favorites, history, settings, deferredQuery]);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  useEffect(() => { if (selected && selected.id !== selectedId) setSelectedId(selected.id); if (!selected) setSelectedId(undefined); }, [selected, selectedId]);
  useEffect(() => { setLimit(60); }, [category, deferredQuery]);
  const stateRef = useRef({ selectedId: "", filtered: [] as MediaItem[] });
  stateRef.current = { selectedId: selected?.id ?? "", filtered };
  const onSelect = useCallback((channel: MediaItem) => {
    const { selectedId: current, filtered: list } = stateRef.current;
    if (current === channel.id) { openPlayer({ item: channel, queue: list }); return; }
    setSelectedId(channel.id);
    if (window.innerWidth < 700) setMobileTab("preview");
  }, [openPlayer]);
  const onOpen = useCallback((channel: MediaItem) => openPlayer({ item: channel, queue: stateRef.current.filtered }), [openPlayer]);
  const onListScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 500) setLimit((value) => value < stateRef.current.filtered.length ? value + 60 : value);
  }, []);
  if (!catalog) return null;
  return <div className={`live-screen mobile-${mobileTab}`}>
    <div className="live-mobile-tabs"><button className={mobileTab === "categories" ? "active" : ""} onClick={() => setMobileTab("categories")}><List />{t("all")}</button><button className={mobileTab === "channels" ? "active" : ""} onClick={() => setMobileTab("channels")}><Tv />{t("channels")}</button><button className={mobileTab === "preview" ? "active" : ""} onClick={() => setMobileTab("preview")}><Play />{t("play")}</button></div>
    <div className="live-categories"><CategoryList kind="live" categories={catalog.categories} items={all} value={category} onChange={(value) => { setCategory(value); setMobileTab("channels"); }} /></div>
    <section className="channels-panel">
      <label className="catalog-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchChannels")} />{query && <button onClick={() => setQuery("")}><X /></button>}</label>
      <div className="channel-count"><span>{filtered.length} {t("channels")}</span>{selected && <i>{t("liveBadge")}</i>}</div>
      <div className="channels-scroll" onScroll={onListScroll}>{filtered.slice(0, limit).map((channel, index) => <ChannelRow key={channel.id} channel={channel} index={index} active={selected?.id === channel.id} favorite={!!favorites[channel.id]} onSelect={onSelect} onOpen={onOpen} />)}{!filtered.length && <EmptyState title={t("noItems")} />}{limit < filtered.length && <button className="load-more" onClick={() => setLimit((value) => value + 120)}>{t("more")} • {filtered.length - limit}</button>}</div>
    </section>
    <section className="live-preview-panel">
      {selected ? <><div className="live-preview-video"><InlinePlayer key={selected.id} item={selected} onExpand={() => openPlayer({ item: selected, queue: filtered })} /><button className="preview-expand-label" onClick={() => openPlayer({ item: selected, queue: filtered })}><Play fill="currentColor" />{t("openPlayer")}</button></div><div className="live-selected-info"><div className="live-selected-title"><ChannelLogo item={selected} /><div><span>{selected.categoryName} • #{selected.num ?? filtered.indexOf(selected) + 1}</span><h2>{selected.name}</h2></div><IconButton label={isFavorite(selected) ? t("removeFavorite") : t("addFavorite")} className={isFavorite(selected) ? "active" : ""} onClick={() => toggleFavorite(selected)}><Heart fill={isFavorite(selected) ? "currentColor" : "none"} /></IconButton></div><p>{selected.overview || selected.genre || t("noInfo")}</p><div className="live-info-actions"><button className="secondary-button" onClick={() => setEpgOpen(true)}><CalendarDays />{t("epg")}</button><button className="primary-button" onClick={() => openPlayer({ item: selected, queue: filtered })}><Play fill="currentColor" />{t("play")}</button></div></div></> : <EmptyState title={t("noItems")} text={t("libraryEmpty")} />}
    </section>
    {epgOpen && selected && <LiveEpg item={selected} onClose={() => setEpgOpen(false)} />}
  </div>;
}
