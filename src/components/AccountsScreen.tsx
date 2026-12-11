import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BadgeCheck, Check, ChevronRight, CirclePlus, Clapperboard, Copy, Download, FileUp, ListVideo, LoaderCircle, Pencil, Plus, QrCode, RefreshCw, Server, ShieldCheck, Smartphone, Trash2, Tv, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import qrcode from "qrcode-generator";
import { PAIR_SITE, createPairing, deriveSecret, downloadPayload, formatDeviceKey, getDeviceKey, listenForPairing, markSeen, onlyDigits, type PairPayload, type Target } from "../lib/pairing";
import { Capacitor } from "@capacitor/core";
import { useApp } from "../store/AppContext";
import { copyToClipboard, deviceIdentity } from "../lib/storage";
import type { AccountType } from "../types";
import { Logo } from "./Brand";
import { IconButton, Modal } from "./UI";

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

function qrSvg(text: string) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 3;
  let path = "";
  for (let row = 0; row < count; row += 1) for (let col = 0; col < count; col += 1) if (qr.isDark(row, col)) path += `M${col + quiet} ${row + quiet}h1v1h-1z`;
  const size = count + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

function ActivationModal({ onClose }: { onClose: () => void }) {
  const { saveAccount, notify, t } = useApp();
  const [tab, setTab] = useState<"key" | "pin">("key");
  const pairing = useMemo(() => createPairing(), []);
  const svg = useMemo(() => qrSvg(pairing.url), [pairing]);
  const deviceKey = useMemo(() => getDeviceKey(), []);
  const [deviceTarget, setDeviceTarget] = useState<Target | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const saveRef = useRef(saveAccount);
  saveRef.current = saveAccount;
  const accept = (payload: PairPayload, id: string) => {
    markSeen(id);
    onClose();
    void saveRef.current({ name: payload.name, type: payload.type, server: payload.server, username: payload.username, password: payload.password, m3uUrl: payload.m3uUrl });
  };
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => { let alive = true; void deriveSecret("dev", deviceKey).then((target) => { if (alive) setDeviceTarget(target); }); return () => { alive = false; }; }, [deviceKey]);
  useEffect(() => {
    if (!deviceTarget) return undefined;
    return listenForPairing([{ topic: pairing.topic, key: pairing.key }, deviceTarget], (payload, id) => acceptRef.current(payload, id));
  }, [pairing, deviceTarget]);

  const downloadNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let found: Awaited<ReturnType<typeof downloadPayload>> = null;
      if (tab === "pin") {
        const digits = onlyDigits(pin);
        if (digits.length !== 6) { notify(t("actPinInvalid"), "error"); return; }
        found = await downloadPayload(await deriveSecret("pin", digits), false);
        if (!found) { notify(t("actPinInvalid"), "error"); return; }
      } else {
        for (const target of [{ topic: pairing.topic, key: pairing.key }, deviceTarget ?? await deriveSecret("dev", deviceKey)]) {
          found = await downloadPayload(target, true);
          if (found) break;
        }
        if (!found) { notify(t("actNothing"), "info"); return; }
      }
      accept(found.payload, found.id);
    } catch { notify(t("connectionError"), "error"); } finally { setBusy(false); }
  };

  return <Modal label={t("qrActivate")} onClose={onClose} className="small-modal qr-modal">
    <IconButton className="modal-close" label={t("close")} onClick={onClose}><X /></IconButton>
    <div className="act-tabs"><button className={tab === "key" ? "on" : ""} onClick={() => setTab("key")}><QrCode size={16} />{t("actKey")}</button><button className={tab === "pin" ? "on" : ""} onClick={() => setTab("pin")}>{t("actPin")}</button></div>
    {tab === "key" ? <div className="qr-layout">
      <div className="qr-box" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="qr-info">
        <h2>{t("qrActivate")}</h2>
        <p>{t("qrScanHelp")}</p>
        <div className="act-key"><small>{t("actKeyLabel")}</small><strong dir="ltr">{formatDeviceKey(deviceKey)}</strong></div>
        <div className="act-site"><small>{t("actSite")}</small><span dir="ltr">{PAIR_SITE.replace(/^https:\/\//, "")}</span></div>
        <span className="qr-status"><LoaderCircle className="spin" size={18} />{t("qrWaiting")}</span>
        <button className="primary-button act-download" onClick={() => void downloadNow()} disabled={busy}><Download size={18} />{busy ? t("actChecking") : t("actDownload")}</button>
      </div>
    </div> : <div className="act-pin">
      <h2>{t("actPin")}</h2>
      <p>{t("actPinHelp")}</p>
      <input className="act-pin-input" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000-000" value={pin} onChange={(event) => { const d = onlyDigits(event.target.value).slice(0, 6); setPin(d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d); }} onKeyDown={(event) => { if (event.key === "Enter") void downloadNow(); }} />
      <button className="primary-button act-download" onClick={() => void downloadNow()} disabled={busy || onlyDigits(pin).length !== 6}><Download size={18} />{busy ? t("actChecking") : t("actDownload")}</button>
    </div>}
  </Modal>;
}

export function AccountsScreen() {
  const { accounts, activeId, selectAccount, openAccountEditor, refreshAccount, t, notify, loading } = useApp();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHelp, setInstallHelp] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const id = useRef(deviceIdentity()).current;
  useEffect(() => {
    const listener = (event: Event) => { event.preventDefault(); setInstallEvent(event as BeforeInstallPromptEvent); };
    window.addEventListener("beforeinstallprompt", listener);
    return () => window.removeEventListener("beforeinstallprompt", listener);
  }, []);
  const install = async () => {
    if (Capacitor.isNativePlatform() || window.matchMedia("(display-mode: standalone)").matches) { notify(t("installed"), "success"); return; }
    if (installEvent) { await installEvent.prompt(); const choice = await installEvent.userChoice; if (choice.outcome === "accepted") setInstallEvent(null); }
    else setInstallHelp(true);
  };
  return (
    <main className="accounts-screen">
      {loading && !activeId && <div className="accounts-loading-overlay" role="status"><LoaderCircle className="spin" /><strong>{t("syncing")}</strong></div>}
      <div className="accounts-noise" />
      <section className="accounts-main">
        <header className="accounts-header"><Logo /><div><span className="eyebrow">MULTI ACCOUNT PLAYER</span><h1>{t("playlists")}</h1></div></header>
        <div className="account-orbit">
          {accounts.map((account, index) => <motion.div className="account-node-wrap" key={account.id} initial={{ opacity: 0, scale: .75, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: .12 + index * .07, type: "spring", stiffness: 260, damping: 22 }}>
            <button className={`account-node ${activeId === account.id ? "active" : ""}`} onClick={() => void selectAccount(account.id)} aria-label={`${t("selectAccount")}: ${account.name}`}>
              <span className="account-node-icon">{account.status === "loading" || (loading && activeId === account.id) ? <LoaderCircle className="spin" /> : account.type === "xtream" ? <Server /> : account.type === "m3u" ? <ListVideo /> : <Clapperboard />}</span>
              {activeId === account.id && <span className="account-active"><Check size={16} /></span>}
              <span className="account-type">{account.type === "demo" ? "DEMO" : account.type.toUpperCase()}</span>
            </button>
            <strong title={account.name}>{account.name}</strong>
            {account.error && <small className="account-error">{t(account.error)}</small>}
            <IconButton className="account-edit" label={t("editAccount")} onClick={() => openAccountEditor(account)}><Pencil size={14} /></IconButton>
          </motion.div>)}
          <motion.div className="account-node-wrap" initial={{ opacity: 0, scale: .75 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: .2 + accounts.length * .07 }}>
            <button className="account-node account-add" onClick={() => openAccountEditor()} aria-label={t("addPlaylist")}><Plus /></button><strong>{t("addPlaylist")}</strong>
          </motion.div>
        </div>
        {!accounts.length && <p className="no-accounts">{t("noAccounts")}</p>}
        <div className="accounts-actions">
          {activeId && <button className="secondary-button" onClick={() => void refreshAccount()} disabled={loading}><RefreshCw size={18} className={loading ? "spin" : ""} />{t("reload")}</button>}
          <button className="secondary-button" onClick={install}><Download size={18} />{t("install")}</button>
        </div>
        <div className="accounts-legal"><h2>{t("noSale")}</h2><p>{t("legal")}</p><div className="protocol-row"><span>XTREAM API</span><span>M3U / M3U8</span><span>HLS</span><span>MP4</span></div></div>
      </section>
      <aside className="accounts-brand-panel">
        <div className="brand-panel-glow" />
        <motion.div className="brand-panel-content" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: .7, ease: [0.16, 1, 0.3, 1] }}>
          <span className="ready-label"><BadgeCheck size={20} />{t("ready")}</span>
          <Logo className="brand-panel-logo" />
          <p className="brand-panel-help">{t("directHelp")}</p>
          <button className="device-identity" onClick={() => void copyToClipboard(id).then((copied) => notify(t(copied ? "copied" : "connectionError"), copied ? "success" : "error"))}><span>{t("deviceId")}</span><strong dir="ltr">{id}</strong><Copy size={21} /></button>
          <div className="local-security"><ShieldCheck size={21} /><span>{t("credentialsSaved")}</span></div>
          <button className="secondary-button qr-open" onClick={() => setQrOpen(true)}><QrCode size={20} />{t("qrActivate")}</button>
          <button className="primary-button install-wide" onClick={install}><Smartphone size={20} />{t("install")}<ChevronRight className="rtl-flip" size={18} /></button>
          <div className="device-support"><span><Tv />ANDROID TV</span><span><Smartphone />PHONE</span><span><CirclePlus />TV BOX</span></div>
        </motion.div>
      </aside>
      <AnimatePresence>{qrOpen && <ActivationModal onClose={() => setQrOpen(false)} />}</AnimatePresence>
      <AnimatePresence>{installHelp && <Modal label={t("install")} onClose={() => setInstallHelp(false)} className="small-modal"><IconButton className="modal-close" label={t("close")} onClick={() => setInstallHelp(false)}><X /></IconButton><Download className="modal-feature-icon" /><h2>{t("aboutAndroid")}</h2><p>{t("installHelp")}</p><p className="muted-copy">{t("remoteHelp")}</p><button className="primary-button" onClick={() => setInstallHelp(false)}>{t("close")}</button></Modal>}</AnimatePresence>
    </main>
  );
}

export function AccountEditor() {
  const { editorOpen, editingAccount, closeAccountEditor, saveAccount, deleteAccount, accounts, t } = useApp();
  const [type, setType] = useState<AccountType>("xtream");
  const [name, setName] = useState(""); const [server, setServer] = useState(""); const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [m3uUrl, setM3uUrl] = useState("");
  const [fileName, setFileName] = useState(""); const [sourceText, setSourceText] = useState<string | undefined>(); const [saving, setSaving] = useState(false); const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    if (!editorOpen) return;
    const account = editingAccount;
    setType(account?.type === "demo" ? "demo" : account?.type ?? "xtream"); setName(account?.name ?? `Playlist ${accounts.length + 1}`);
    setServer(account?.server ?? ""); setUsername(account?.username ?? ""); setPassword(account?.password ?? ""); setM3uUrl(account?.m3uUrl ?? ""); setFileName(account?.fileName ?? ""); setSourceText(undefined); setConfirmDelete(false);
  }, [editorOpen, editingAccount, accounts.length]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true);
    await saveAccount({ ...editingAccount, type, name, server, username, password, m3uUrl: m3uUrl || undefined, fileName: fileName || undefined }, sourceText);
    setSaving(false);
  };
  const chooseFile = async (file?: File) => {
    if (!file) return; setFileName(file.name); setM3uUrl(""); setSourceText(await file.text());
  };
  return <AnimatePresence>{editorOpen && <Modal label={t("addPlaylist")} onClose={closeAccountEditor} className="account-modal">
    <div className="account-modal-title"><span><Plus size={21} />{editingAccount ? t("editAccount") : t("addPlaylist")}</span><IconButton label={t("close")} onClick={closeAccountEditor}><X /></IconButton></div>
    {type !== "demo" && <div className="account-tabs" role="tablist"><button role="tab" aria-selected={type === "xtream"} className={type === "xtream" ? "active" : ""} onClick={() => setType("xtream")}>XTREAM-CODES-API</button><button role="tab" aria-selected={type === "m3u"} className={type === "m3u" ? "active" : ""} onClick={() => setType("m3u")}>{t("m3uUrl")}</button></div>}
    <form onSubmit={submit} className="account-form">
      <div className="local-form-note"><ShieldCheck size={18} /><span>{t("localOnly")}</span></div>
      <label>{t("playlistName")}<input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nameOptional")} required /></label>
      {type === "xtream" && <><label>{t("serverPort")}<input dir="ltr" value={server} onChange={(e) => setServer(e.target.value)} placeholder={t("serverExample")} inputMode="url" required /></label><div className="form-two"><label>{t("username")}<input dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" autoComplete="username" required /></label><label>{t("password")}<input dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" autoComplete="current-password" required /></label></div></>}
      {type === "m3u" && <><label>{t("urlInstead")}<input dir="ltr" value={m3uUrl} onChange={(e) => { setM3uUrl(e.target.value); if (e.target.value) { setSourceText(undefined); setFileName(""); } }} placeholder="https://example.com/playlist.m3u" inputMode="url" required={!fileName && !editingAccount?.fileName} /></label><div className="m3u-file"><FileUp size={24} /><div><strong>{fileName || t("fileM3u")}</strong><span>M3U, M3U8 • UTF-8</span></div><label className="file-button">{t("chooseFile")}<input type="file" onChange={(e) => void chooseFile(e.target.files?.[0])} /></label></div>{editingAccount?.fileName && !sourceText && <p className="field-hint">{t("refreshFile")}</p>}</>}
      {type === "demo" && <div className="demo-notice"><Clapperboard /><div><strong>{t("demo")}</strong><p>{t("demoDescription")}</p></div></div>}
      <div className="account-form-actions">{editingAccount && <button type="button" className="danger-button" onClick={() => setConfirmDelete(true)}><Trash2 size={18} />{t("deleteAccount")}</button>}<span className="form-spacer" /><button type="button" className="secondary-button" onClick={closeAccountEditor}>{t("cancel")}</button><button className="primary-button" disabled={saving}>{saving ? <LoaderCircle className="spin" /> : <Plus size={18} />}{editingAccount ? t("saved") : t("add")}</button></div>
    </form>
    <AnimatePresence>{confirmDelete && editingAccount && <motion.div className="confirm-strip" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><p>{t("confirmDelete")}</p><div><button className="secondary-button" onClick={() => setConfirmDelete(false)}>{t("cancel")}</button><button className="danger-button" onClick={() => { deleteAccount(editingAccount.id); closeAccountEditor(); }}>{t("yesDelete")}</button></div></motion.div>}</AnimatePresence>
  </Modal>}</AnimatePresence>;
}
