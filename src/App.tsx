import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { AppProvider, useApp } from "./store/AppContext";
import { useTvNavigation } from "./hooks/useTvNavigation";
import { AccountsScreen, AccountEditor } from "./components/AccountsScreen";
import { Intro } from "./components/Brand";
import { AppShell } from "./components/AppShell";
import { HomeScreen } from "./components/HomeScreen";
import { LiveScreen } from "./components/LiveScreen";
import { VodScreen } from "./components/VodScreen";
import { SearchScreen } from "./components/SearchScreen";
import { FavoritesScreen } from "./components/FavoritesScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { DetailsModal } from "./components/DetailsModal";
import { PlayerOverlay } from "./components/VideoPlayer";
import { Toasts } from "./components/UI";

function Screen() {
  const { view } = useApp();
  switch (view) {
    case "live": return <LiveScreen />;
    case "movies": return <VodScreen kind="movie" />;
    case "series": return <VodScreen kind="series" />;
    case "search": return <SearchScreen />;
    case "favorites": return <FavoritesScreen />;
    case "settings": return <SettingsScreen />;
    default: return <HomeScreen />;
  }
}

function AppRoot() {
  const { activeId, view, setView, settings, playRequest, closePlayer, detailsItem, closeDetails, editorOpen, closeAccountEditor, switchToAccounts, loading } = useApp();
  const [intro, setIntro] = useState(settings.showIntro);
  useTvNavigation();
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("view");
    if (requested === "accounts") switchToAccounts();
    else if (requested === "live" && activeId) setView("live");
  }, []);
  const finishIntro = useCallback(() => setIntro(false), []);
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    if (Capacitor.isNativePlatform()) {
      void SplashScreen.hide(); void StatusBar.setStyle({ style: Style.Dark }); void StatusBar.setBackgroundColor({ color: "#050A10" });
      const listener = NativeApp.addListener("backButton", () => {
        if (playRequest) closePlayer(); else if (detailsItem) closeDetails(); else if (editorOpen) closeAccountEditor(); else if (view !== "home") setView("home"); else switchToAccounts();
      });
      return () => { void listener.then((handle) => handle.remove()); };
    }
  }, [playRequest, detailsItem, editorOpen, view, closePlayer, closeDetails, closeAccountEditor, setView, switchToAccounts]);
  return <>
    <AnimatePresence>{intro && <Intro onDone={finishIntro} />}</AnimatePresence>
    {activeId ? <AppShell>{loading && <div className="global-loading-line"><i /></div>}<AnimatePresence mode="wait" initial={false}><motion.div className="screen-transition" key={view} initial={{ opacity: 0, y: 12, scale: .995 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: .997 }} transition={{ duration: .25, ease: [0.22, 1, 0.36, 1] }}><Screen /></motion.div></AnimatePresence></AppShell> : <AccountsScreen />}
    <AccountEditor />
    <AnimatePresence>{detailsItem && <DetailsModal />}</AnimatePresence>
    <AnimatePresence>{playRequest && <PlayerOverlay />}</AnimatePresence>
    <Toasts />
  </>;
}

export default function App() {
  return <AppProvider><AppRoot /></AppProvider>;
}
