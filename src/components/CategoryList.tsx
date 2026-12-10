import { useMemo, useState } from "react";
import { Clock3, Heart, Lock, Search, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useApp } from "../store/AppContext";
import { isItemHidden, isItemLocked } from "../lib/catalog";
import type { Category, MediaItem, MediaKind } from "../types";
import { IconButton, Modal } from "./UI";

export function CategoryList({ kind, categories, items, value, onChange }: { kind: MediaKind; categories: Category[]; items: MediaItem[]; value: string; onChange: (value: string) => void }) {
  const { settings, history, favorites, progress, t } = useApp();
  const [query, setQuery] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [pending, setPending] = useState("");
  const [wrong, setWrong] = useState(false);
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const visibleCategories = useMemo(() => categories.filter((category) => category.kind === kind && items.some((item) => item.categoryId === category.id && !isItemHidden(item, settings))).filter((category) => category.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [categories, items, kind, settings, query]);
  const counts = useMemo(() => {
    const map = new Map<string, number>(); items.forEach((item) => { if (!isItemHidden(item, settings)) map.set(item.categoryId, (map.get(item.categoryId) ?? 0) + 1); }); return map;
  }, [items, settings]);
  const base = items.filter((item) => !isItemHidden(item, settings));
  const recentKeys = new Set(history.filter((entry) => entry.accountId === items[0]?.accountId && (kind === "movie" || kind === "series" ? entry.kind !== "live" : entry.kind === kind)).map((entry) => entry.key));
  const recentCount = base.filter((item) => recentKeys.has(item.id) && (kind === "live" || (progress[item.id]?.position ?? 0) > 0 || kind === "series")).length;
  const favoriteCount = base.filter((item) => favorites[item.id]).length;
  const lockedCount = base.filter((item) => isItemLocked(item, settings)).length;
  const request = (next: string, locked = false) => {
    if (locked && settings.parentalPin && !unlocked.has(next)) { setPending(next); setPin(""); setWrong(false); setPinOpen(true); }
    else onChange(next);
  };
  const unlock = () => {
    if (pin === settings.parentalPin) { setUnlocked((current) => new Set(current).add(pending)); onChange(pending); setPinOpen(false); }
    else setWrong(true);
  };
  const pseudo = [
    { id: "recent", name: kind === "live" ? t("recent") : t("continueWatching"), count: recentCount, icon: <Clock3 /> },
    { id: "all", name: t("all"), count: base.length, icon: null },
    { id: "favorites", name: t("favorite"), count: favoriteCount, icon: <Heart /> },
    { id: "locked", name: t("locked"), count: lockedCount, icon: <Lock /> },
  ];
  return <>
    <div className="category-panel">
      <label className="catalog-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchCategory")} />{query && <button onClick={() => setQuery("")} aria-label={t("clear")}><X /></button>}</label>
      <div className="category-scroll">
        {pseudo.map((entry) => <button key={entry.id} className={`category-row pseudo ${value === entry.id ? "active" : ""}`} onClick={() => request(entry.id, entry.id === "locked" && lockedCount > 0)}>{entry.icon}<span>{entry.name}</span><strong>{entry.count}</strong></button>)}
        {visibleCategories.map((category) => {
          const sample = items.find((item) => item.kind === kind && item.categoryId === category.id);
          const locked = sample ? isItemLocked(sample, settings) : false;
          return <button key={`${category.kind}-${category.id}`} className={`category-row ${value === category.id ? "active" : ""}`} onClick={() => request(category.id, locked)}>{locked && <Lock className="category-lock" />}<span>{category.name}</span><strong>{counts.get(category.id) ?? 0}</strong></button>;
        })}
      </div>
    </div>
    <AnimatePresence>{pinOpen && <Modal label={t("parental")} onClose={() => setPinOpen(false)} className="pin-modal"><IconButton className="modal-close" label={t("close")} onClick={() => setPinOpen(false)}><X /></IconButton><div className="pin-icon"><Lock /></div><h2>{t("parental")}</h2><p>{t("enterPin")}</p><input className="pin-input" dir="ltr" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} value={pin} autoFocus onChange={(event) => { setPin(event.target.value.replace(/\D/g, "")); setWrong(false); }} onKeyDown={(event) => { if (event.key === "Enter") unlock(); }} placeholder="••••" />{wrong && <span className="form-error">{t("wrongPin")}</span>}<button className="primary-button" onClick={unlock}>{t("unlock")}</button></Modal>}</AnimatePresence>
  </>;
}
