import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Captions, Check, Expand, FastForward, Heart, List, LoaderCircle, Lock, LockOpen, Maximize, Music2, Pause, PictureInPicture2, Play, Radio, RefreshCw, Rewind, Settings2, SkipBack, SkipForward, SlidersHorizontal, Sun, Volume2, VolumeX, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../store/AppContext";
import { useVideoEngine } from "../hooks/useVideoEngine";
import type { Catalog, EpgProgram, MediaItem, Settings } from "../types";
import { isItemHidden, sortItems } from "../lib/catalog";
import { IconButton } from "./UI";

const timecode = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const value = Math.floor(seconds); const h = Math.floor(value / 3600); const m = Math.floor(value % 3600 / 60); const s = value % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

type Panel = "audio" | "subtitles" | "quality" | "speed" | "channels" | "epg" | null;

function PlayerMenu({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <motion.div className={`player-menu ${wide ? "player-menu-wide" : ""}`} initial={{ opacity: 0, x: 25, scale: .98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 18 }}><div className="player-menu-title"><strong>{title}</strong><IconButton label="Close" onClick={onClose}><X /></IconButton></div><div className="player-menu-body">{children}</div></motion.div>;
}

function ChannelBrowser({ catalog, settings, current, onPick, onClose, t }: { catalog: Catalog | null; settings: Settings; current: MediaItem; onPick: (channel: MediaItem, list: MediaItem[]) => void; onClose: () => void; t: (key: string) => string }) {
  const live = useMemo(() => catalog?.items.filter((entry) => entry.kind === "live" && !isItemHidden(entry, settings)) ?? [], [catalog, settings]);
  const groups = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    live.forEach((entry) => { const group = map.get(entry.categoryId); if (group) group.count += 1; else map.set(entry.categoryId, { id: entry.categoryId, name: entry.categoryName || "—", count: 1 }); });
    return [...map.values()];
  }, [live]);
  const [category, setCategory] = useState(current.categoryId);
  const [filter, setFilter] = useState("");
  const deferred = useDeferredValue(filter);
  const channels = useMemo(() => {
    const base = category === "*" ? live : live.filter((entry) => entry.categoryId === category);
    const query = deferred.trim().toLowerCase();
    return sortItems(query ? base.filter((entry) => entry.name.toLowerCase().includes(query)) : base, "live", settings);
  }, [live, category, deferred, settings]);
  const [limit, setLimit] = useState(60);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const index = channels.findIndex((entry) => entry.id === current.id);
    setLimit(Math.max(60, index + 30));
    requestAnimationFrame(() => {
      const el = list.current?.querySelector<HTMLElement>("button.selected");
      if (el && list.current && !deferred) list.current.scrollTop = Math.max(0, el.offsetTop - list.current.clientHeight / 2 + el.clientHeight / 2);
    });
  }, [category, deferred]); // eslint-disable-line react-hooks/exhaustive-deps
  return <motion.div className="player-browser" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="pb-cats">
      <button className={category === "*" ? "active" : ""} onClick={() => setCategory("*")}><span>{t("all")}</span><b>{live.length}</b></button>
      {groups.map((group) => <button key={group.id} className={category === group.id ? "active" : ""} onClick={() => setCategory(group.id)}><span>{group.name}</span><b>{group.count}</b></button>)}
    </aside>
    <section className="pb-channels">
      <header><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search…" /><button className="pb-close" onClick={onClose} aria-label={t("close")}><X size={18} /></button></header>
      <div ref={list} className="pb-list" onScroll={(event) => { const el = event.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) setLimit((value) => value < channels.length ? value + 60 : value); }}>
        {channels.slice(0, limit).map((channel, index) => <button key={channel.id} className={channel.id === current.id ? "selected" : ""} onClick={() => onPick(channel, channels)}><span className="pb-num">{channel.num ?? index + 1}</span>{channel.logo ? <img src={channel.logo} alt="" loading="lazy" decoding="async" /> : <Radio size={22} />}<strong>{channel.name}</strong>{channel.id === current.id && <Radio className="pb-playing" size={16} />}</button>)}
        {!channels.length && <p className="pb-empty">—</p>}
      </div>
    </section>
  </motion.div>;
}

export function PlayerOverlay() {
  const { playRequest, closePlayer, openPlayer, toggleFavorite, isFavorite, settings, updateSettings, getEpg, catalog, t } = useApp();
  const item = playRequest?.item;
  const engine = useVideoEngine(item ?? { id: "none", accountId: "", streamId: "", kind: "movie", name: "", categoryId: "", categoryName: "", streamUrl: "" }, playRequest?.startAt, playRequest?.playKey);
  const [controls, setControls] = useState(true);
  const [locked, setLocked] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [fit, setFit] = useState<"contain" | "cover" | "fill">("contain");
  const [programs, setPrograms] = useState<EpgProgram[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const queue = useMemo(() => playRequest?.queue?.length ? playRequest.queue : item ? [item] : [], [playRequest, item]);
  const index = item ? queue.findIndex((entry) => entry.id === item.id) : -1;
  const favorite = item ? isFavorite(item) : false;

  const showControls = useCallback(() => {
    setControls(true); window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => { if (!locked) setControls(false); }, 4300);
  }, [locked]);
  useEffect(() => { showControls(); return () => window.clearTimeout(hideTimer.current); }, [item?.id, showControls]);
  useEffect(() => { if (engine.status !== "playing" || panel) { setControls(true); window.clearTimeout(hideTimer.current); } else showControls(); }, [engine.status, panel, showControls]);
  useEffect(() => {
    if (!item || item.kind !== "live") { setPrograms([]); return; }
    let active = true; setPrograms([]);
    void getEpg(item).then((result) => { if (active) setPrograms(result); }).catch(() => { if (active) setPrograms([]); });
    return () => { active = false; };
  }, [item, getEpg]);

  const move = useCallback((direction: number) => {
    if (!queue.length || index < 0) return;
    const next = queue[(index + direction + queue.length) % queue.length];
    openPlayer({ item: next, queue });
  }, [queue, index, openPlayer]);
  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen(); else void rootRef.current?.requestFullscreen?.();
  }, []);
  const pip = useCallback(async () => {
    const video = engine.videoRef.current; if (!video) return;
    try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await video.requestPictureInPicture(); } catch { /* device/browser may not permit PiP */ }
  }, [engine.videoRef]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!item) return;
      showControls();
      const target = event.target as HTMLElement;
      const interactive = /BUTTON|INPUT|SELECT|TEXTAREA/.test(target.tagName);
      if (event.key === "Escape" || event.key === "Backspace" && !interactive) { event.preventDefault(); event.stopPropagation(); if (panel) setPanel(null); else closePlayer(); return; }
      if (event.key.toLowerCase() === "m") { event.preventDefault(); engine.toggleMute(); }
      if (event.key.toLowerCase() === "f") { event.preventDefault(); fullscreen(); }
      if (event.key.toLowerCase() === "l") { event.preventDefault(); setLocked((value) => !value); }
      if (event.key === "PageUp" && item.kind === "live") { event.preventDefault(); move(-1); }
      if (event.key === "PageDown" && item.kind === "live") { event.preventDefault(); move(1); }
      if (interactive) return;
      if (event.key === " " || event.key === "Enter") { event.preventDefault(); engine.togglePlay(); }
      if (event.key === "ArrowLeft" && item.kind !== "live") { event.preventDefault(); engine.seekBy(-10); }
      if (event.key === "ArrowRight" && item.kind !== "live") { event.preventDefault(); engine.seekBy(10); }
      if (event.key === "ArrowUp" && item.kind === "live") { event.preventDefault(); move(-1); }
      if (event.key === "ArrowDown" && item.kind === "live") { event.preventDefault(); move(1); }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [item, panel, closePlayer, engine.toggleMute, engine.togglePlay, engine.seekBy, fullscreen, move, showControls]);

  if (!item || !playRequest) return null;
  const now = Date.now() / 1000;
  const currentProgram = programs.find((program) => program.start <= now && program.end >= now);
  const nextProgram = programs.find((program) => program.start > now);
  const programProgress = currentProgram ? Math.max(0, Math.min(100, (now - currentProgram.start) / (currentProgram.end - currentProgram.start) * 100)) : 100;
  const progress = item.kind !== "live" && engine.duration ? engine.currentTime / engine.duration * 100 : programProgress;
  const cycleFit = () => setFit((value) => value === "contain" ? "cover" : value === "cover" ? "fill" : "contain");

  return (
    <motion.div ref={rootRef} tabIndex={0} className={`player-overlay ${controls ? "controls-visible" : "controls-hidden"} ${locked ? "player-locked" : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseMove={showControls} onTouchStart={(event) => { showControls(); const touch = event.touches[0]; swipe.current = touch && !(event.target instanceof HTMLInputElement) ? { x: touch.clientX, y: touch.clientY } : null; }} onTouchEnd={(event) => { const start = swipe.current; swipe.current = null; const touch = event.changedTouches[0]; if (!start || !touch || !item || item.kind !== "live" || panel || locked) return; const dx = touch.clientX - start.x; const dy = touch.clientY - start.y; if (Math.abs(dy) > 70 && Math.abs(dx) < 55) move(dy < 0 ? 1 : -1); }} onKeyDown={showControls}>
      <video ref={engine.videoRef} className="player-video" poster="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" playsInline style={{ objectFit: fit, filter: `brightness(${settings.brightness})` }} onClick={() => { if (!locked) { engine.togglePlay(); showControls(); } }} />
      <div className="player-dim" />
      <AnimatePresence>{(engine.status === "loading" || engine.status === "buffering") && !engine.error && <motion.div className="player-buffering" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><LoaderCircle className="spin" /><span>{t("loadingVideo")}</span>{engine.buffered > 0 && <small>{t("buffered")}: {engine.buffered.toFixed(1)}s</small>}</motion.div>}</AnimatePresence>
      {engine.error && <div className="player-error"><div className="no-signal-mark"><i /><i /><i /><i /><i /></div><h2>{t("noSignal")}</h2><p>{t("playError")}</p><small>{t("mediaNotSupported")}</small><button className="primary-button" onClick={engine.reload}><RefreshCw />{t("retry")}</button></div>}
      {locked && <IconButton className="player-unlock-floating" label={t("unlockPlayer")} onClick={() => setLocked(false)}><LockOpen /></IconButton>}
      <AnimatePresence>{controls && !locked && <>
        <motion.div className="player-top-controls" initial={{ opacity: 0, y: -25 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <div className="player-title-group"><IconButton label={t("back")} onClick={closePlayer}><ArrowLeft className="rtl-flip" /></IconButton><div><span>{item.kind === "live" ? `${item.num ?? index + 1} • ${item.categoryName}` : item.categoryName}</span><h2>{item.name}{playRequest.episodeName && <small>{playRequest.episodeName}</small>}</h2></div></div>
          <div className="player-top-actions">
            {item.kind === "live" && queue.length > 1 && <IconButton label={t("channels")} className={panel === "channels" ? "active" : ""} onClick={() => setPanel(panel === "channels" ? null : "channels")}><List /></IconButton>}<IconButton label={t("audio")} className={panel === "audio" ? "active" : ""} onClick={() => setPanel(panel === "audio" ? null : "audio")}><Music2 /></IconButton>
            <IconButton label={t("subtitles")} className={panel === "subtitles" ? "active" : ""} onClick={() => setPanel(panel === "subtitles" ? null : "subtitles")}><Captions /></IconButton>
            <IconButton label={t("quality") ?? "Quality"} className={panel === "quality" ? "active" : ""} onClick={() => setPanel(panel === "quality" ? null : "quality")}><SlidersHorizontal /></IconButton>
            <IconButton label={favorite ? t("removeFavorite") : t("addFavorite")} className={favorite ? "active" : ""} onClick={() => toggleFavorite(item)}><Heart fill={favorite ? "currentColor" : "none"} /></IconButton>
            <IconButton label={t("lockPlayer")} onClick={() => setLocked(true)}><Lock /></IconButton>
            <IconButton label={t("aspect")} onClick={cycleFit}><Expand /></IconButton>
            <IconButton label={t("pip")} onClick={() => void pip()}><PictureInPicture2 /></IconButton>
          </div>
        </motion.div>
        <motion.div className="player-side player-side-left" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}><Sun /><input aria-label={t("brightness")} type="range" min="0.35" max="1.5" step="0.05" value={settings.brightness} onChange={(event) => updateSettings({ brightness: Number(event.target.value) })} /><span>{Math.round(settings.brightness * 100)}%</span></motion.div>
        <motion.div className="player-side player-side-right" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}><button onClick={engine.toggleMute} aria-label={t("mute")}>{engine.muted ? <VolumeX /> : <Volume2 />}</button><input aria-label={t("volume")} type="range" min="0" max="1" step="0.02" value={engine.muted ? 0 : settings.volume} onChange={(event) => engine.setVolume(Number(event.target.value))} /><span>{engine.muted ? 0 : Math.round(settings.volume * 100)}%</span></motion.div>
        <motion.div className="player-center-controls" initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .92 }}>
          <IconButton label={t("previous")} onClick={() => move(-1)} disabled={queue.length < 2}><SkipBack /></IconButton>
          {item.kind !== "live" && <IconButton label="-10s" onClick={() => engine.seekBy(-10)}><Rewind /></IconButton>}
          <button className="player-main-play" onClick={engine.togglePlay} aria-label={engine.status === "playing" ? "Pause" : t("play")}>{engine.status === "playing" ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button>
          {item.kind !== "live" && <IconButton label="+10s" onClick={() => engine.seekBy(10)}><FastForward /></IconButton>}
          <IconButton label={t("next")} onClick={() => move(1)} disabled={queue.length < 2}><SkipForward /></IconButton>
        </motion.div>
        <motion.div className="player-bottom-controls" initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}>
          <div className="player-program-row"><div className="player-program-logo">{item.logo || item.poster ? <img src={item.logo || item.poster} alt="" /> : <Radio />}</div><div className="player-program-copy"><span>{item.kind === "live" ? currentProgram?.title || t("noInfo") : `${timecode(engine.currentTime)} / ${timecode(engine.duration)}`}</span><strong>{item.kind === "live" ? nextProgram ? `${t("nextProgram")}: ${nextProgram.title}` : item.name : playRequest.episodeName || item.genre || item.categoryName}</strong></div><div className="player-bottom-actions">{item.kind === "live" && <><button className="player-text-button" onClick={() => setPanel(panel === "epg" ? null : "epg")}><List />{t("epg")}</button><button className="player-text-button" onClick={() => setPanel(panel === "channels" ? null : "channels")}><Radio />{t("channels")}</button></>}{item.kind !== "live" && <button className="player-text-button" onClick={() => setPanel(panel === "speed" ? null : "speed")}><Settings2 />{t("speed")} {engine.rate}×</button>}<IconButton label={t("fullscreen")} onClick={fullscreen}><Maximize /></IconButton></div></div>
          <div className="player-timeline">{item.kind !== "live" ? <input aria-label="Seek" type="range" min="0" max={engine.duration || 0} step="0.1" value={engine.currentTime} onChange={(event) => engine.seekTo(Number(event.target.value))} style={{ "--played": `${progress}%` } as React.CSSProperties} /> : <div className="live-timeline"><i style={{ width: `${progress}%` }} /></div>}</div>
          <div className="player-status-line"><span>{item.kind === "live" ? <><i className="live-pulse" />{t("direct")}</> : `${Math.round(progress)}%`}</span><span>{engine.resolution || item.container?.toUpperCase() || "AUTO"} {engine.buffered > 0 && `• ${engine.buffered.toFixed(0)}s`}</span></div>
        </motion.div>
      </>}</AnimatePresence>
      <AnimatePresence>{panel === "audio" && <PlayerMenu title={t("audio")} onClose={() => setPanel(null)}>{engine.audioTracks.length ? engine.audioTracks.map((track) => <button key={track.id} className={engine.audioTrack === track.id ? "selected" : ""} onClick={() => engine.setAudioTrack(track.id)}>{track.name}{engine.audioTrack === track.id && <Check />}</button>) : <p>{t("noInfo")}</p>}</PlayerMenu>}</AnimatePresence>
      <AnimatePresence>{panel === "subtitles" && <PlayerMenu title={t("subtitles")} onClose={() => setPanel(null)}><button className={engine.subtitleTrack === -1 ? "selected" : ""} onClick={() => engine.setSubtitleTrack(-1)}>{t("off")}{engine.subtitleTrack === -1 && <Check />}</button>{engine.subtitles.map((track) => <button key={track.id} className={engine.subtitleTrack === track.id ? "selected" : ""} onClick={() => engine.setSubtitleTrack(track.id)}>{track.name}{engine.subtitleTrack === track.id && <Check />}</button>)}{!engine.subtitles.length && <p>{t("noInfo")}</p>}</PlayerMenu>}</AnimatePresence>
      <AnimatePresence>{panel === "quality" && <PlayerMenu title="QUALITY" onClose={() => setPanel(null)}><button className={engine.quality === -1 ? "selected" : ""} onClick={() => engine.setQuality(-1)}>AUTO{engine.quality === -1 && <Check />}</button>{engine.qualities.map((track) => <button key={track.id} className={engine.quality === track.id ? "selected" : ""} onClick={() => engine.setQuality(track.id)}>{track.name}{engine.quality === track.id && <Check />}</button>)}{!engine.qualities.length && <p>{engine.resolution || t("noInfo")}</p>}</PlayerMenu>}</AnimatePresence>
      <AnimatePresence>{panel === "speed" && <PlayerMenu title={t("speed")} onClose={() => setPanel(null)}>{[.5, .75, 1, 1.25, 1.5, 2].map((value) => <button key={value} className={engine.rate === value ? "selected" : ""} onClick={() => engine.setRate(value)}>{value}×{engine.rate === value && <Check />}</button>)}</PlayerMenu>}</AnimatePresence>
      <AnimatePresence>{panel === "channels" && <ChannelBrowser catalog={catalog} settings={settings} current={item} t={t} onClose={() => setPanel(null)} onPick={(channel, list) => { if (channel.id !== item.id) openPlayer({ item: channel, queue: list }); }} />}</AnimatePresence>
      <AnimatePresence>{panel === "epg" && <PlayerMenu title={t("epg")} onClose={() => setPanel(null)} wide><div className="epg-list">{programs.length ? programs.map((program) => <article key={`${program.id}-${program.start}`} className={program.start <= now && program.end >= now ? "current" : ""}><time>{new Date(program.start * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time><div><strong>{program.title || t("noInfo")}</strong><p>{program.description || t("noDescription")}</p></div></article>) : <p>{t("noEpg")}</p>}</div></PlayerMenu>}</AnimatePresence>
    </motion.div>
  );
}

export function InlinePlayer({ item, onExpand }: { item: MediaItem; onExpand: () => void }) {
  const { t, settings, playRequest } = useApp();
  const engine = useVideoEngine(item);
  useEffect(() => { if (playRequest) engine.videoRef.current?.pause(); }, [playRequest, engine.videoRef]);
  return <div className="inline-player"><video ref={engine.videoRef} poster="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" style={{ filter: `brightness(${settings.brightness})` }} onClick={engine.togglePlay} playsInline />
    {engine.status !== "playing" && !engine.error && <button className="inline-main-play" onClick={engine.togglePlay}>{engine.status === "loading" || engine.status === "buffering" ? <LoaderCircle className="spin" /> : <Play fill="currentColor" />}</button>}
    {engine.error && <div className="inline-error"><Radio /><strong>{t("noSignal")}</strong><button onClick={engine.reload}><RefreshCw />{t("retry")}</button></div>}
    <div className="inline-gradient" /><div className="inline-controls"><IconButton label={engine.status === "playing" ? "Pause" : t("play")} onClick={engine.togglePlay}>{engine.status === "playing" ? <Pause /> : <Play />}</IconButton><IconButton label={t("mute")} onClick={engine.toggleMute}>{engine.muted ? <VolumeX /> : <Volume2 />}</IconButton><span>{engine.resolution || item.container?.toUpperCase() || "LIVE"}</span><IconButton label={t("openPlayer")} onClick={onExpand}><Maximize /></IconButton></div>
  </div>;
}
