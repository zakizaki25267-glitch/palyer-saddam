import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, Clock3, Info, Play, Radio, Star, Tv } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useApp } from "../store/AppContext";
import type { MediaItem } from "../types";
import { isItemHidden, isItemLocked } from "../lib/catalog";
import { EmptyState, MediaCard } from "./UI";

function MediaRow({ title, items, icon, continueRow = false }: { title: string; items: MediaItem[]; icon?: React.ReactNode; continueRow?: boolean }) {
  const { openDetails, openPlayer, catalog } = useApp();
  const scroller = useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  const queue = catalog?.items ?? items;
  const scroll = (direction: number) => scroller.current?.scrollBy({ left: direction * Math.min(760, window.innerWidth * .7), behavior: "smooth" });
  return (
    <motion.section className="media-section" initial={{ opacity: 0, y: 45, clipPath: "inset(0 0 30% 0)" }} whileInView={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: .65, ease: [0.16, 1, 0.3, 1] }}>
      <div className="section-heading"><h2>{icon}{title}<span>{items.length}</span></h2><div className="row-arrows"><button onClick={() => scroll(1)} aria-label="Scroll left"><ArrowLeft /></button><button onClick={() => scroll(-1)} aria-label="Scroll right"><ArrowRight /></button></div></div>
      <div className="media-row" ref={scroller}>{items.map((item) => <MediaCard key={item.id} item={item} showProgress={continueRow} onSelect={() => item.kind === "live" ? openPlayer({ item, queue: queue.filter((entry) => entry.kind === "live") }) : openDetails(item)} onPlay={() => openPlayer({ item, queue: queue.filter((entry) => entry.kind === item.kind) })} />)}</div>
    </motion.section>
  );
}

export function HomeScreen() {
  const { catalog, settings, openDetails, openPlayer, history, progress, loading, activeAccount, openAccountEditor, t } = useApp();
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const backgroundY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 150]);
  const backgroundScale = useTransform(scrollYProgress, [0, 1], [1.03, reduce ? 1.03 : 1.2]);
  const contentX = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -80]);
  const contentOpacity = useTransform(scrollYProgress, [0, .78], [1, 0]);
  const visibleItems = useMemo(() => catalog?.items.filter((item) => !isItemHidden(item, settings) && !(settings.parentalPin && isItemLocked(item, settings))) ?? [], [catalog, settings]);
  const movies = useMemo(() => visibleItems.filter((item) => item.kind === "movie").sort((a, b) => (b.added ?? 0) - (a.added ?? 0)), [visibleItems]);
  const series = useMemo(() => visibleItems.filter((item) => item.kind === "series"), [visibleItems]);
  const live = useMemo(() => visibleItems.filter((item) => item.kind === "live"), [visibleItems]);
  const [featuredId, setFeaturedId] = useState<string>();
  const featuredPool = movies.length ? movies : series.length ? series : live;
  const featured = featuredPool.find((item) => item.id === featuredId) ?? featuredPool[0];
  useEffect(() => { setFeaturedId(undefined); }, [catalog?.accountId]);
  useEffect(() => {
    if (reduce || featuredPool.length < 2) return;
    const timer = window.setInterval(() => setFeaturedId((current) => {
      const index = featuredPool.findIndex((item) => item.id === current);
      return featuredPool[(index + 1) % Math.min(featuredPool.length, 8)]?.id;
    }), 11000);
    return () => clearInterval(timer);
  }, [featuredPool, reduce]);
  const continueItems = useMemo(() => history.filter((entry) => entry.accountId === catalog?.accountId && entry.kind !== "live").map((entry) => catalog?.items.find((item) => item.id === entry.key)).filter((item): item is MediaItem => {
    if (!item || isItemHidden(item, settings) || (settings.parentalPin && isItemLocked(item, settings))) return false; const state = progress[item.id]; return !state || !state.duration || state.position / state.duration < .96;
  }).slice(0, 16), [history, catalog, progress, settings]);
  if (!catalog && loading) return <div className="screen-loader"><div className="loader-logo">S</div><h2>{t("syncing")}</h2><div className="skeleton-row"><i /><i /><i /><i /></div></div>;
  if (!catalog?.items.length) return <EmptyState title={t("libraryEmpty")} text={activeAccount?.error ? t(activeAccount.error) : t("webCors")} action={<button className="primary-button" onClick={() => openAccountEditor()}>{t("addPlaylist")}</button>} />;
  const playFeatured = () => { if (!featured) return; if (featured.kind === "series") openDetails(featured); else { const state = progress[featured.id]; openPlayer({ item: featured, queue: featuredPool, startAt: state?.position }); } };
  return (
    <div className="home-screen">
      {featured && <section className="home-hero" ref={heroRef}>
        <motion.div className="hero-background" style={{ y: backgroundY, scale: backgroundScale }}>
          <AnimatePresence mode="sync">{<motion.div key={featured.id} className="hero-backdrop" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1 }} style={{ backgroundImage: `url("${featured.backdrop || featured.poster || featured.logo || ""}")` }} />}</AnimatePresence>
          <div className="hero-vignette" /><div className="hero-grain" />
        </motion.div>
        <motion.div className="hero-content" style={{ x: contentX, opacity: contentOpacity }}>
          <AnimatePresence mode="wait"><motion.div key={featured.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: .48 }}>
            <motion.div className="hero-eyebrow" initial={{ opacity: 0, x: -25 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .12 }}><span>{featured.kind === "live" ? t("liveBadge") : featured.kind === "series" ? t("series") : t("movies")}</span><i />{featured.categoryName}</motion.div>
            <h2>{featured.name}</h2>
            <div className="hero-meta">{featured.year && <span>{featured.year.slice(0, 4)}</span>}{featured.duration && <span><Clock3 />{featured.duration}</span>}{featured.rating && <span className="rating-chip"><Star />{featured.rating.toFixed(1)}</span>}</div>
            {featured.overview && <p className="hero-overview">{featured.overview}</p>}
            {featured.genre && <p className="hero-genre">{featured.genre}</p>}
            {featured.cast && <p className="hero-cast">{featured.cast}</p>}
            {featured.director && <p className="hero-director">{t("director")}: {featured.director}</p>}
            <div className="hero-actions"><button className="hero-play" onClick={playFeatured}><Play fill="currentColor" />{progress[featured.id]?.position ? t("resume") : t("play")}</button>{featured.kind !== "live" && <button className="hero-info" onClick={() => openDetails(featured)}><Info />{t("details")}</button>}</div>
          </motion.div></AnimatePresence>
          {featuredPool.length > 1 && <div className="hero-dots">{featuredPool.slice(0, 8).map((item) => <button key={item.id} className={item.id === featured.id ? "active" : ""} onClick={() => setFeaturedId(item.id)} aria-label={item.name} />)}</div>}
        </motion.div>
        <div className="hero-scroll-hint"><ChevronLeft /><span>SCROLL TO EXPLORE</span></div>
      </section>}
      <div className="home-rows">
        <MediaRow title={t("continueWatching")} items={continueItems} icon={<Play />} continueRow />
        <MediaRow title={t("latestMovies")} items={movies.slice(0, 24)} icon={<ClapperboardIcon />} />
        {live.length > 0 && <motion.section className="media-section live-home-section" initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}><div className="section-heading"><h2><Radio />{t("liveNow")}<span>{live.length}</span></h2></div><div className="live-home-grid">{live.slice(0, 6).map((channel, index) => <motion.button key={channel.id} className="live-home-card" onClick={() => openPlayer({ item: channel, queue: live })} initial={{ opacity: 0, x: 35 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * .055 }} whileFocus={{ scale: 1.025 }}><div className="live-channel-logo">{channel.logo ? <img src={channel.logo} alt="" /> : <Tv />}<i /></div><div><small>{String(channel.num ?? index + 1).padStart(2, "0")} • {channel.categoryName}</small><strong>{channel.name}</strong><span>{t("liveBadge")} • {channel.container?.toUpperCase() || "STREAM"}</span></div><Play /></motion.button>)}</div></motion.section>}
        <MediaRow title={t("latestSeries")} items={series.slice(0, 20)} icon={<Tv />} />
      </div>
    </div>
  );
}

function ClapperboardIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 9h18v11H3zM3 9l2-5 16 3-1 4M8 5l3 4m3-3 3 4" /></svg>; }
