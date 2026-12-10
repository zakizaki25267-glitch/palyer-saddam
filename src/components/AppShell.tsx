import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clapperboard, Heart, Home, LogOut, MonitorPlay, RefreshCw, Search, Settings, ShieldCheck, Tv, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../store/AppContext";
import { localeFor } from "../lib/i18n";
import type { View } from "../types";
import { Logo } from "./Brand";
import { Modal } from "./UI";

const nav: { id: View; icon: typeof Home; key: string }[] = [
  { id: "search", icon: Search, key: "search" }, { id: "home", icon: Home, key: "home" },
  { id: "live", icon: Tv, key: "live" }, { id: "movies", icon: Clapperboard, key: "movies" },
  { id: "series", icon: MonitorPlay, key: "series" }, { id: "favorites", icon: Heart, key: "favorites" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { view, setView, refreshAccount, loading, settings, activeAccount, switchToAccounts, t } = useApp();
  const [now, setNow] = useState(new Date());
  const [logoutOpen, setLogoutOpen] = useState(false);
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 15000); return () => clearInterval(timer); }, []);
  const date = new Intl.DateTimeFormat(localeFor(settings.language), { weekday: "short", day: "2-digit", month: "short" }).format(now);
  const time = new Intl.DateTimeFormat(localeFor(settings.language), { hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0, left: 0 }); }, [view]);
  const goAccounts = () => { switchToAccounts(); };
  const logout = () => { setLogoutOpen(false); switchToAccounts(); };
  return (
    <div className={`app-shell view-${view}`}>
      <aside className="sidebar">
        <button className="sidebar-logo" onClick={() => setView("home")} aria-label="PLAYER SADDAM home"><Logo compact={false} /></button>
        <nav className="side-nav" aria-label="Main navigation">
          {nav.map((entry) => { const Icon = entry.icon; return <button key={entry.id} className={`nav-button ${view === entry.id ? "active" : ""}`} onClick={() => setView(entry.id)} aria-label={t(entry.key)} aria-current={view === entry.id ? "page" : undefined} title={t(entry.key)}><Icon strokeWidth={1.7} /><span>{t(entry.key)}</span>{view === entry.id && <motion.i layoutId="nav-active" />}</button>; })}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-button" onClick={() => void refreshAccount()} disabled={loading} aria-label={t("refresh")} title={t("refresh")}><RefreshCw className={loading ? "spin" : ""} /><span>{t("refresh")}</span></button>
          <button className="nav-button" onClick={goAccounts} aria-label={t("account")} title={t("account")}><Users /><span>{t("account")}</span></button>
          <button className={`nav-button ${view === "settings" ? "active" : ""}`} onClick={() => setView("settings")} aria-label={t("settings")} title={t("settings")}><Settings /><span>{t("settings")}</span></button>
          <button className="nav-button nav-logout" onClick={() => setLogoutOpen(true)} aria-label={t("logout")} title={t("logout")}><LogOut /><span>{t("logout")}</span></button>
        </div>
      </aside>
      <header className="app-topbar">
        <div className="topbar-title"><span className="topbar-kicker">PLAYER SADDAM</span><h1>{t(view === "account" ? "account" : view)}</h1></div>
        <div className="topbar-meta"><button className="active-account-chip" onClick={goAccounts}><span className={`status-dot ${activeAccount?.status === "error" ? "error" : ""}`} /><span>{activeAccount?.name}</span></button><div className="topbar-date"><span>{date}</span><strong dir="ltr">{time}</strong></div></div>
      </header>
      <main className="app-main" ref={mainRef}>{children}</main>
      <AnimatePresence>{logoutOpen && <Modal label={t("logout")} onClose={() => setLogoutOpen(false)} className="small-modal logout-modal"><div className="logout-dialog-icon"><LogOut /></div><span className="eyebrow">PLAYER SADDAM</span><h2>{t("logout")}</h2><strong className="logout-account-name">{activeAccount?.name}</strong><p>{t("logoutMessage")}</p><div className="logout-save-note"><ShieldCheck /><span>{t("credentialsSaved")}</span></div><button className="primary-button" onClick={logout}><LogOut />{t("logoutKeep")}</button><button className="secondary-button" onClick={() => setLogoutOpen(false)}>{t("cancel")}</button></Modal>}</AnimatePresence>
    </div>
  );
}
