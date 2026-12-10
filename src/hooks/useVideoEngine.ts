import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import type { MediaItem } from "../types";
import { useApp } from "../store/AppContext";

export interface TrackOption { id: number; name: string }
export interface QualityOption extends TrackOption { height: number; bitrate: number }

export function useVideoEngine(item: MediaItem, startAt?: number, playKey?: string) {
  const { settings, updateSettings, saveProgress } = useApp();
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [status, setStatus] = useState<"loading" | "playing" | "paused" | "buffering" | "error">("loading");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [resolution, setResolution] = useState("");
  const [muted, setMuted] = useState(false);
  const [audioTracks, setAudioTracks] = useState<TrackOption[]>([]);
  const [subtitles, setSubtitles] = useState<TrackOption[]>([]);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [audioTrack, setAudioTrackState] = useState(-1);
  const [subtitleTrack, setSubtitleTrackState] = useState(-1);
  const [quality, setQualityState] = useState(-1);
  const [buffered, setBuffered] = useState(0);
  const [rate, setRateState] = useState(1);
  const lastSaved = useRef(0);
  const recoveredNetwork = useRef(false);
  const recoveredMedia = useRef(false);
  const key = playKey ?? item.id;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !item.streamUrl) { setError(true); setStatus("error"); return; }
    let disposed = false;
    let appliedStart = false;
    setStatus("loading"); setError(false); setCurrentTime(0); setDuration(0); setResolution(""); setBuffered(0);
    setAudioTracks([]); setSubtitles([]); setQualities([]); setSubtitleTrackState(-1); setQualityState(-1); setRateState(1);
    recoveredNetwork.current = false; recoveredMedia.current = false;
    video.pause(); video.removeAttribute("src"); video.load();
    video.playsInline = true; video.preload = "auto"; video.volume = settings.volume; video.muted = muted;
    const isHls = /\.m3u8(?:$|[?#])/i.test(item.streamUrl) || item.container === "m3u8";
    const attemptPlay = () => {
      if (!settings.autoplay && !startAt) { setStatus("paused"); return; }
      video.play().catch(() => { if (!disposed) setStatus("paused"); });
    };
    const onLoaded = () => {
      if (disposed) return;
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setResolution(video.videoWidth && video.videoHeight ? `${video.videoWidth}×${video.videoHeight}` : "");
      if (!appliedStart && item.kind !== "live" && startAt && startAt > 3 && (!Number.isFinite(video.duration) || startAt < video.duration - 8)) {
        video.currentTime = startAt; appliedStart = true;
      }
      attemptPlay();
    };
    const onTime = () => {
      setCurrentTime(video.currentTime || 0);
      if (video.buffered.length) {
        try { setBuffered(Math.max(0, video.buffered.end(video.buffered.length - 1) - video.currentTime)); } catch { setBuffered(0); }
      }
      if (item.kind !== "live" && Date.now() - lastSaved.current > 5000) {
        lastSaved.current = Date.now(); saveProgress(key, video.currentTime, Number.isFinite(video.duration) ? video.duration : 0);
      }
    };
    const onPlaying = () => { setStatus("playing"); setResolution(video.videoWidth && video.videoHeight ? `${video.videoWidth}×${video.videoHeight}` : ""); };
    const onWaiting = () => setStatus("buffering");
    const onPause = () => { if (!video.ended && !disposed) setStatus("paused"); };
    const onVideoError = () => { if (!hlsRef.current && !disposed) { setError(true); setStatus("error"); } };
    video.addEventListener("loadedmetadata", onLoaded); video.addEventListener("canplay", onLoaded);
    video.addEventListener("timeupdate", onTime); video.addEventListener("playing", onPlaying);
    video.addEventListener("waiting", onWaiting); video.addEventListener("pause", onPause); video.addEventListener("error", onVideoError);

    if (isHls && Hls.isSupported()) {
      const maxBufferLength = settings.buffer === "low" ? 12 : settings.buffer === "high" ? 60 : 30;
      const hls = new Hls({
        enableWorker: true, lowLatencyMode: item.kind === "live", maxBufferLength,
        backBufferLength: settings.buffer === "high" ? 90 : 30,
        liveSyncDurationCount: settings.buffer === "low" ? 2 : settings.buffer === "high" ? 5 : 3,
        manifestLoadingTimeOut: 20000, manifestLoadingMaxRetry: 2, fragLoadingMaxRetry: 4,
      });
      hlsRef.current = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (disposed) return;
        setQualities(hls.levels.map((level, id) => ({ id, name: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps`, height: level.height, bitrate: level.bitrate })));
        attemptPlay();
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => { if (hls.autoLevelEnabled) setQualityState(-1); else setQualityState(data.level); });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_event, data) => setAudioTracks(data.audioTracks.map((track, id) => ({ id, name: track.name || track.lang || `Audio ${id + 1}` }))));
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_event, data) => setAudioTrackState(data.id));
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => setSubtitles(data.subtitleTracks.map((track, id) => ({ id, name: track.name || track.lang || `Subtitle ${id + 1}` }))));
      hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, (_event, data) => setSubtitleTrackState(data.id));
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal || disposed) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !recoveredNetwork.current) {
          recoveredNetwork.current = true; setStatus("buffering"); window.setTimeout(() => hls.startLoad(), 900); return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMedia.current) {
          recoveredMedia.current = true; setStatus("buffering"); hls.recoverMediaError(); return;
        }
        setError(true); setStatus("error"); hls.destroy(); hlsRef.current = null;
      });
      hls.loadSource(item.streamUrl); hls.attachMedia(video);
    } else {
      video.src = item.streamUrl;
      video.load();
    }
    return () => {
      disposed = true;
      if (item.kind !== "live" && video.currentTime > 0) saveProgress(key, video.currentTime, Number.isFinite(video.duration) ? video.duration : 0);
      hlsRef.current?.destroy(); hlsRef.current = null;
      video.removeEventListener("loadedmetadata", onLoaded); video.removeEventListener("canplay", onLoaded);
      video.removeEventListener("timeupdate", onTime); video.removeEventListener("playing", onPlaying);
      video.removeEventListener("waiting", onWaiting); video.removeEventListener("pause", onPause); video.removeEventListener("error", onVideoError);
      video.pause(); video.removeAttribute("src"); video.load();
    };
    // The retry counter intentionally recreates the entire media pipeline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.streamUrl, retry]);

  useEffect(() => { if (videoRef.current) { videoRef.current.volume = settings.volume; videoRef.current.muted = muted; } }, [settings.volume, muted]);
  const togglePlay = useCallback(() => {
    const video = videoRef.current; if (!video) return;
    if (video.paused) video.play().catch(() => setError(true)); else video.pause();
  }, []);
  const seekBy = useCallback((seconds: number) => {
    const video = videoRef.current; if (!video || item.kind === "live") return;
    video.currentTime = Math.max(0, Math.min(Number.isFinite(video.duration) ? video.duration : video.currentTime + seconds, video.currentTime + seconds));
  }, [item.kind]);
  const seekTo = useCallback((seconds: number) => { if (videoRef.current && item.kind !== "live") videoRef.current.currentTime = seconds; }, [item.kind]);
  const toggleMute = useCallback(() => setMuted((value) => !value), []);
  const setVolume = useCallback((volume: number) => { const safe = Math.max(0, Math.min(1, volume)); setMuted(safe === 0); updateSettings({ volume: safe }); }, [updateSettings]);
  const setSubtitleTrack = useCallback((id: number) => { if (hlsRef.current) { hlsRef.current.subtitleTrack = id; hlsRef.current.subtitleDisplay = id >= 0; } setSubtitleTrackState(id); }, []);
  const setAudioTrack = useCallback((id: number) => { if (hlsRef.current) hlsRef.current.audioTrack = id; setAudioTrackState(id); }, []);
  const setQuality = useCallback((id: number) => { if (hlsRef.current) hlsRef.current.currentLevel = id; setQualityState(id); }, []);
  const setRate = useCallback((value: number) => { if (videoRef.current) videoRef.current.playbackRate = value; setRateState(value); }, []);
  const reload = useCallback(() => setRetry((value) => value + 1), []);

  return { videoRef, status, error, duration, currentTime, resolution, muted, buffered, rate, audioTracks, subtitles, qualities, audioTrack, subtitleTrack, quality, togglePlay, seekBy, seekTo, toggleMute, setVolume, setSubtitleTrack, setAudioTrack, setQuality, setRate, reload };
}
