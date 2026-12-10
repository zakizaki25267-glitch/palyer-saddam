import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDownWideNarrow, Check, ChevronLeft, Database, Download, EyeOff, FileDown, FileUp, Gauge, Globe2, History, Info, Languages, Lock, MonitorPlay, Palette, Play, Plus, Radio, RefreshCw, ShieldCheck, SlidersHorizontal, Smartphone, Trash2, Tv, UserRound, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useApp } from "../store/AppContext";
import { copyToClipboard, deviceIdentity } from "../lib/storage";
import type { MediaKind, Settings } from "../types";
import { IconButton, Modal, Toggle } from "./UI";

function SettingRow({ icon, title, description, children, onClick }: { icon: ReactNode; title: string; description?: string; children?: ReactNode; onClick?: () => void }) {
  const content = <><span className="setting-row-icon">{icon}</span><span className="setting-row-copy"><strong>{title}</strong>{description && <small>{description}</small>}</span>{children || (onClick && <ChevronLeft className="rtl-flip setting-chevron" />)}</>;
  return onClick ? <button className="setting-row" onClick={onClick}>{content}</button> : <div className="setting-row">{content}</div>;
}

function CategoryManager({ mode, onClose }: { mode: "hidden" | "locked"; onClose: () => void }) {
  const { catalog, settings, updateSettings, t } = useApp();
  const [kind, setKind] = useState<"all" | MediaKind>("all");
  const [query, setQuery] = useState("");
  const list = useMemo(() => catalog?.categories.filter((category) => (kind === "all" || category.kind === kind) && category.name.toLowerCase().includes(query.toLowerCase())) ?? [], [catalog, kind, query]);
  const key = mode === "hidden" ? "hiddenCategories" : "lockedCategories";
  const selected = settings[key];
  const toggle = (id: string) => updateSettings({ [key]: selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id] });
  return <Modal label={t(mode === "hidden" ? "hideCategories" : "lockCategories")} onClose={onClose} className="category-manager"><div className="manager-header"><div><span>{mode === "hidden" ? <EyeOff /> : <Lock />}</span><div><h2>{t(mode === "hidden" ? "hideCategories" : "lockCategories")}</h2><p>{selected.length} • PLAYER SADDAM</p></div></div><IconButton label={t("close")} onClick={onClose}><X /></IconButton></div><input className="manager-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchCategory")} /><div className="search-kind-tabs">{([{ id: "all", label: t("all") }, { id: "live", label: t("live") }, { id: "movie", label: t("movies") }, { id: "series", label: t("series") }] as const).map((entry) => <button key={entry.id} className={kind === entry.id ? "active" : ""} onClick={() => setKind(entry.id)}>{entry.label}</button>)}</div><div className="manager-list">{list.map((category) => { const id = `${category.kind}:${category.id}`; return <div className="manager-row" key={id}><span>{category.kind === "live" ? <Tv /> : <MonitorPlay />}</span><div><strong>{category.name}</strong><small>{t(category.kind === "movie" ? "movies" : category.kind)}</small></div><Toggle checked={selected.includes(id)} onChange={() => toggle(id)} label={category.name} /></div>; })}</div></Modal>;
}

function PinEditor({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings, notify, t } = useApp();
  const [oldPin, setOldPin] = useState(""); const [pin, setPin] = useState(""); const [confirm, setConfirm] = useState(""); const [error, setError] = useState("");
  const save = () => {
    if (settings.parentalPin && oldPin !== settings.parentalPin) { setError(t("wrongPin")); return; }
    if (pin.length < 4 || pin !== confirm) { setError("PIN ≥ 4 • MATCH"); return; }
    updateSettings({ parentalPin: pin }); notify(t("saved"), "success"); onClose();
  };
  const disable = () => { if (oldPin !== settings.parentalPin) { setError(t("wrongPin")); return; } updateSettings({ parentalPin: "", lockedCategories: [] }); notify(t("saved"), "success"); onClose(); };
  return <Modal label={t("parental")} onClose={onClose} className="pin-modal"><IconButton className="modal-close" label={t("close")} onClick={onClose}><X /></IconButton><div className="pin-icon"><ShieldCheck /></div><h2>{t("setPin")}</h2>{settings.parentalPin && <label>{t("pin")} • CURRENT<input className="pin-input" type="password" inputMode="numeric" value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" /></label>}<label>{t("pin")} • NEW<input className="pin-input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" /></label><label>PIN • CONFIRM<input className="pin-input" type="password" inputMode="numeric" value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))} placeholder="••••" /></label>{error && <span className="form-error">{error}</span>}<button className="primary-button" onClick={save}><Check />{t("saved")}</button>{settings.parentalPin && <button className="danger-button" onClick={disable}>{t("off")}</button>}</Modal>;
}

export function SettingsScreen() {
  const { settings, updateSettings, activeAccount, catalog, openAccountEditor, switchToAccounts, clearHistory, exportBackup, importBackup, exportFavorites, notify, t } = useApp();
  const [manager, setManager] = useState<"hidden" | "locked" | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [backupWarning, setBackupWarning] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = useRef(deviceIdentity()).current;
  const expiration = activeAccount?.expiration && Number(activeAccount.expiration) > 0 ? new Date(Number(activeAccount.expiration) * 1000).toLocaleDateString() : activeAccount?.expiration || t("noExpiry");
  const selectSort = (value: string, key: "liveSort" | "vodSort" | "seriesSort") => updateSettings({ [key]: value } as Partial<Settings>);
  return <div className="settings-screen page-padding">
    <section className="settings-account-card"><div className="settings-account-icon"><UserRound /></div><div><span>{t("activeAccount")}</span><h2>{activeAccount?.name}</h2><p>{activeAccount?.type.toUpperCase()} • {activeAccount?.status === "ready" ? t("connected") : activeAccount?.error ? t(activeAccount.error) : t("loading")}</p></div><div className="settings-account-stats"><span><strong>{catalog?.items.filter((item) => item.kind === "live").length.toLocaleString() ?? 0}</strong>{t("channels")}</span><span><strong>{catalog?.items.filter((item) => item.kind === "movie").length.toLocaleString() ?? 0}</strong>{t("moviesCount")}</span><span><strong>{catalog?.items.filter((item) => item.kind === "series").length.toLocaleString() ?? 0}</strong>{t("seriesCount")}</span></div></section>
    <div className="settings-section-title"><SlidersHorizontal /><h2>{t("general")}</h2></div>
    <div className="settings-grid">
      <SettingRow icon={<Languages />} title={t("language")}><select value={settings.language} onChange={(e) => updateSettings({ language: e.target.value as Settings["language"] })}><option value="ar">العربية</option><option value="fr">Français</option><option value="en">English</option></select></SettingRow>
      <SettingRow icon={<UserRound />} title={t("changePlaylist")} description={activeAccount?.name} onClick={switchToAccounts} />
      <SettingRow icon={<Plus />} title={t("addPlaylist")} description={t("localOnly")} onClick={() => openAccountEditor()} />
      <SettingRow icon={<MonitorPlay />} title={t("showIntro")}><Toggle checked={settings.showIntro} onChange={(showIntro) => updateSettings({ showIntro })} label={t("showIntro")} /></SettingRow>
      <SettingRow icon={<Palette />} title={t("appearance")}><div className="accent-options">{(["magenta", "cyan", "amber"] as const).map((accent) => <button key={accent} aria-label={accent} className={`${accent} ${settings.accent === accent ? "active" : ""}`} onClick={() => updateSettings({ accent })}>{settings.accent === accent && <Check />}</button>)}</div></SettingRow>
      <SettingRow icon={<ArrowDownWideNarrow />} title={t("sortLive")}><select value={settings.liveSort} onChange={(e) => selectSort(e.target.value, "liveSort")}><option value="default">{t("default")}</option><option value="name">{t("sortName")}</option><option value="number">{t("sortNumber")}</option></select></SettingRow>
      <SettingRow icon={<ArrowDownWideNarrow />} title={t("sortVod")}><select value={settings.vodSort} onChange={(e) => selectSort(e.target.value, "vodSort")}><option value="added">{t("sortAdded")}</option><option value="name">{t("sortName")}</option><option value="rating">{t("sortRating")}</option></select></SettingRow>
      <SettingRow icon={<ArrowDownWideNarrow />} title={t("sortSeries")}><select value={settings.seriesSort} onChange={(e) => selectSort(e.target.value, "seriesSort")}><option value="added">{t("sortAdded")}</option><option value="name">{t("sortName")}</option><option value="rating">{t("sortRating")}</option></select></SettingRow>
      <SettingRow icon={<RefreshCw />} title={t("accountInfo")} description={`${t("expires")}: ${expiration} • ${t("lastSync")}: ${activeAccount?.lastSync ? new Date(activeAccount.lastSync).toLocaleString() : "—"}`} onClick={() => openAccountEditor(activeAccount)} />
    </div>
    <div className="settings-section-title"><Play /><h2>{t("playback")}</h2></div>
    <div className="settings-grid">
      <SettingRow icon={<Radio />} title={t("liveFormat")} description="HLS / MPEG-TS"><div className="segmented-control"><button className={settings.liveFormat === "m3u8" ? "active" : ""} onClick={() => updateSettings({ liveFormat: "m3u8" })}>M3U8</button><button className={settings.liveFormat === "ts" ? "active" : ""} onClick={() => updateSettings({ liveFormat: "ts" })}>TS</button></div></SettingRow>
      <SettingRow icon={<Gauge />} title={t("buffering")}><select value={settings.buffer} onChange={(e) => updateSettings({ buffer: e.target.value as Settings["buffer"] })}><option value="low">LOW • 12s</option><option value="normal">NORMAL • 30s</option><option value="high">HIGH • 60s</option></select></SettingRow>
      <SettingRow icon={<Play />} title={t("autoplay")}><Toggle checked={settings.autoplay} onChange={(autoplay) => updateSettings({ autoplay })} label={t("autoplay")} /></SettingRow>
      <SettingRow icon={<History />} title={t("rememberProgress")}><Toggle checked={settings.resume} onChange={(resume) => updateSettings({ resume })} label={t("rememberProgress")} /></SettingRow>
      <SettingRow icon={<Globe2 />} title={t("optionalProxy")} description={t("proxyHint")}><input className="proxy-input" dir="ltr" value={settings.corsProxy} onChange={(e) => updateSettings({ corsProxy: e.target.value })} placeholder="https://proxy/{url}" /></SettingRow>
    </div>
    <div className="settings-section-title"><ShieldCheck /><h2>{t("parental")}</h2></div>
    <div className="settings-grid">
      <SettingRow icon={<Lock />} title={t("setPin")} description={settings.parentalPin ? "••••••" : t("off")} onClick={() => setPinOpen(true)} />
      <SettingRow icon={<EyeOff />} title={t("hideAdult")} description={t("lockNote")}><Toggle checked={settings.hideAdult} onChange={(hideAdult) => updateSettings({ hideAdult })} label={t("hideAdult")} /></SettingRow>
      <SettingRow icon={<EyeOff />} title={t("hideCategories")} description={`${settings.hiddenCategories.length}`} onClick={() => setManager("hidden")} />
      <SettingRow icon={<Lock />} title={t("lockCategories")} description={`${settings.lockedCategories.length}`} onClick={() => setManager("locked")} />
    </div>
    <div className="settings-section-title"><Database /><h2>{t("privacy")}</h2></div>
    <div className="settings-grid">
      <SettingRow icon={<History />} title={t("clearLiveHistory")} onClick={() => clearHistory("live")} />
      <SettingRow icon={<History />} title={t("clearVodHistory")} onClick={() => clearHistory("vod")} />
      <SettingRow icon={<Trash2 />} title={t("clearAllHistory")} onClick={() => clearHistory()} />
      <SettingRow icon={<FileDown />} title={t("exportM3u")} description="M3U • LIVE" onClick={exportFavorites} />
      <SettingRow icon={<Download />} title={t("exportBackup")} description="JSON • ACCOUNTS + SETTINGS" onClick={() => setBackupWarning(true)} />
      <SettingRow icon={<FileUp />} title={t("importBackup")} description="JSON" onClick={() => fileRef.current?.click()} />
      <input ref={fileRef} hidden type="file" accept=".json,application/json" onChange={async (event) => { const file = event.target.files?.[0]; if (file) importBackup(await file.text()); event.target.value = ""; }} />
    </div>
    <div className="settings-about"><div><Smartphone /><span><strong>{t("aboutAndroid")}</strong><small>{t("remoteHelp")}</small></span></div><div><Info /><span><strong>PLAYER SADDAM • {t("version")} 1.0.0</strong><small>{t("deviceId")}: <bdi>{id}</bdi></small></span></div><button className="secondary-button" onClick={() => { void copyToClipboard(id).then((copied) => notify(t(copied ? "copied" : "connectionError"), copied ? "success" : "error")); }}>{t("deviceId")}</button></div>
    <AnimatePresence>{manager && <CategoryManager mode={manager} onClose={() => setManager(null)} />}</AnimatePresence>
    <AnimatePresence>{pinOpen && <PinEditor onClose={() => setPinOpen(false)} />}</AnimatePresence>
    <AnimatePresence>{backupWarning && <Modal label={t("exportBackup")} onClose={() => setBackupWarning(false)} className="small-modal"><IconButton className="modal-close" label={t("close")} onClick={() => setBackupWarning(false)}><X /></IconButton><Database className="modal-feature-icon" /><h2>{t("exportBackup")}</h2><p>{t("backupWarning")}</p><div className="modal-button-row"><button className="secondary-button" onClick={() => setBackupWarning(false)}>{t("cancel")}</button><button className="primary-button" onClick={() => { exportBackup(); setBackupWarning(false); }}><Download />{t("exportBackup")}</button></div></Modal>}</AnimatePresence>
  </div>;
}
