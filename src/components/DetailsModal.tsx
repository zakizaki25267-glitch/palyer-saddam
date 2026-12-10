import { useEffect, useState } from "react";
import { Calendar, Clock3, Heart, LoaderCircle, Play, Star, UserRound, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../store/AppContext";
import type { MediaItem, SeasonGroup, SeriesEpisode } from "../types";
import { isItemHidden, isItemLocked } from "../lib/catalog";
import { IconButton, Modal, Poster } from "./UI";

export function DetailsModal() {
  const { detailsItem, closeDetails, loadVodDetails, loadSeries, openPlayer, catalog, settings, progress, toggleFavorite, isFavorite, t } = useApp();
  const [item, setItem] = useState<MediaItem | null>(null);
  const [seasons, setSeasons] = useState<SeasonGroup[]>([]);
  const [season, setSeason] = useState(0);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!detailsItem) { setItem(null); setSeasons([]); return; }
    let active = true; setItem(detailsItem); setSeason(detailsItem ? 0 : 0); setSeasons([]);
    if (detailsItem.kind === "movie" && !detailsItem.overview) {
      setLoading(true); void loadVodDetails(detailsItem).then((merged) => { if (active) setItem(merged); }).catch(() => undefined).finally(() => { if (active) setLoading(false); });
    } else if (detailsItem.kind === "series") {
      setLoading(true); void loadSeries(detailsItem).then((result) => { if (active) { setItem(result.item); setSeasons(result.seasons); setSeason(0); } }).catch(() => undefined).finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  }, [detailsItem, loadVodDetails, loadSeries]);
  if (!detailsItem || !item) return null;
  const playMovie = () => {
    const queue = catalog?.items.filter((entry) => entry.kind === item.kind && !isItemHidden(entry, settings) && (!settings.parentalPin || !isItemLocked(entry, settings) || entry.categoryId === item.categoryId)) ?? [item];
    openPlayer({ item, queue, startAt: progress[item.id]?.position });
  };
  const playEpisode = (episode: SeriesEpisode) => {
    const playKey = `${item.id}:episode:${episode.id}`;
    const playable = { ...item, streamUrl: episode.streamUrl, poster: episode.poster || item.poster, overview: episode.overview || item.overview, durationSecs: episode.durationSecs };
    openPlayer({ item: playable, queue: [playable], episodeName: `S${episode.season} E${episode.episode} • ${episode.name}`, playKey, startAt: progress[playKey]?.position });
  };
  const currentSeason = seasons[season];
  return <Modal label={item.name} onClose={closeDetails} className="details-modal">
    <div className="details-hero" style={{ backgroundImage: `url("${item.backdrop || item.poster || ""}")` }}><div className="details-hero-shade" /><IconButton className="modal-close" label={t("close")} onClick={closeDetails}><X /></IconButton><div className="details-main"><Poster item={item} /><div className="details-copy"><span className="eyebrow">{item.categoryName}</span><h2>{item.name}</h2><div className="hero-meta">{item.year && <span><Calendar />{item.year.slice(0, 4)}</span>}{item.duration && <span><Clock3 />{item.duration}</span>}{item.rating && <span className="rating-chip"><Star />{item.rating.toFixed(1)}</span>}</div><p>{item.overview || t("noInfo")}</p><div className="details-actions">{item.kind === "movie" || !seasons.length && item.streamUrl ? <button className="hero-play" onClick={playMovie}><Play fill="currentColor" />{progress[item.id]?.position ? t("resume") : t("play")}</button> : null}<button className={`hero-info ${isFavorite(item) ? "active" : ""}`} onClick={() => toggleFavorite(item)}><Heart fill={isFavorite(item) ? "currentColor" : "none"} />{isFavorite(item) ? t("removeFavorite") : t("addFavorite")}</button></div></div></div></div>
    <div className="details-metadata">{item.genre && <div><span>{t("genre")}</span><strong>{item.genre}</strong></div>}{item.director && <div><span>{t("director")}</span><strong>{item.director}</strong></div>}{item.cast && <div><span>{t("cast")}</span><strong>{item.cast}</strong></div>}</div>
    {loading && <div className="details-loading"><LoaderCircle className="spin" />{t("loading")}</div>}
    {item.kind === "series" && seasons.length > 0 && <div className="series-browser"><div className="season-tabs">{seasons.map((entry, index) => <button key={entry.season} className={season === index ? "active" : ""} onClick={() => setSeason(index)}>{t("season")} {entry.season}<span>{entry.episodes.length}</span>{season === index && <motion.i layoutId="season-active" />}</button>)}</div><AnimatePresence mode="wait"><motion.div className="episode-list" key={currentSeason?.season} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -25 }}>{currentSeason?.episodes.map((episode) => { const playKey = `${item.id}:episode:${episode.id}`; const watched = progress[playKey]; const percent = watched?.duration ? Math.min(100, watched.position / watched.duration * 100) : 0; return <button className="episode-card" key={episode.id} onClick={() => playEpisode(episode)}><div className="episode-poster">{episode.poster || item.poster ? <img src={episode.poster || item.poster} alt="" /> : <UserRound />}<span><Play fill="currentColor" /></span>{percent > 0 && <div className="watch-progress"><i style={{ width: `${percent}%` }} /></div>}</div><div className="episode-copy"><small>{t("episode")} {episode.episode}{episode.durationSecs ? ` • ${Math.round(episode.durationSecs / 60)} min` : ""}</small><strong>{episode.name}</strong><p>{episode.overview || item.overview || t("noInfo")}</p></div><span className="episode-play"><Play /></span></button>; })}</motion.div></AnimatePresence></div>}
    {item.kind === "series" && !loading && !seasons.length && !item.streamUrl && <div className="details-loading">{t("noItems")}</div>}
  </Modal>;
}
