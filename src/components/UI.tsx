import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, Check, ChevronLeft, ImageOff, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../store/AppContext";
import type { MediaItem } from "../types";

export function IconButton({ label, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} className={`icon-button ${className}`} {...props}>{children}</button>;
}

export function Modal({ children, onClose, className = "", label }: { children: ReactNode; onClose: () => void; className?: string; label: string }) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [onClose]);
  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section role="dialog" aria-modal="true" aria-label={label} className={`modal-panel ${className}`} initial={{ opacity: 0, y: 26, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: .98 }} transition={{ type: "spring", stiffness: 340, damping: 30 }}>
        {children}
      </motion.section>
    </motion.div>
  );
}

export function Poster({ item, className = "", showProgress = false }: { item: MediaItem; className?: string; showProgress?: boolean }) {
  const { progress } = useApp();
  const [failed, setFailed] = useState(false);
  const source = item.poster || item.logo || item.backdrop;
  const watched = progress[item.id];
  const percentage = watched?.duration ? Math.min(100, watched.position / watched.duration * 100) : 0;
  return (
    <div className={`poster ${className}`}>
      {source && !failed ? <img src={source} alt="" loading="lazy" onError={() => setFailed(true)} /> : <div className="poster-fallback"><span className="fallback-monogram">{item.name.trim().charAt(0) || "S"}</span><ImageOff size={22} /><small>PLAYER SADDAM</small></div>}
      <div className="poster-shade" />
      {showProgress && percentage > 0 && <div className="watch-progress"><i style={{ width: `${percentage}%` }} /></div>}
    </div>
  );
}

export function MediaCard({ item, onSelect, onPlay, showProgress = false, compact = false }: { item: MediaItem; onSelect: () => void; onPlay?: () => void; showProgress?: boolean; compact?: boolean }) {
  const { t } = useApp();
  return (
    <motion.button layout="position" className={`media-card ${compact ? "media-card-compact" : ""}`} onClick={onSelect} onDoubleClick={onPlay} whileFocus={{ scale: 1.045, zIndex: 3 }} whileHover={{ scale: 1.025, zIndex: 2 }} transition={{ duration: .18 }} aria-label={`${item.name} — ${t("details")}`}>
      <Poster item={item} showProgress={showProgress} />
      <div className="media-card-copy"><strong>{item.name}</strong><span>{item.kind === "live" ? item.categoryName : [item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : ""].filter(Boolean).join("  •  ") || item.categoryName}</span></div>
    </motion.button>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><Info size={30} /></div><h3>{title}</h3>{text && <p>{text}</p>}{action}</div>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked ? "is-on" : ""}`} onClick={() => onChange(!checked)}><i>{checked && <Check size={12} />}</i></button>;
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return <div className="toast-stack" aria-live="polite"><AnimatePresence>{toasts.map((toast) => <motion.button key={toast.id} className={`toast toast-${toast.tone ?? "info"}`} onClick={() => dismissToast(toast.id)} initial={{ opacity: 0, x: 35, scale: .95 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 20, scale: .96 }}><span>{toast.tone === "success" ? <Check size={18} /> : toast.tone === "error" ? <AlertCircle size={18} /> : <Info size={18} />}</span><p>{toast.text}</p><X size={15} /></motion.button>)}</AnimatePresence></div>;
}

export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <IconButton label={label} onClick={onClick}><ChevronLeft className="rtl-flip" size={25} /></IconButton>;
}
