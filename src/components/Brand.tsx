import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useApp } from "../store/AppContext";

export function Logo({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""} ${className}`} dir="ltr" aria-label="PALYER SADDAM">
      <svg className="brand-mark" viewBox="0 0 84 84" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="ps-gradient" x1="9" y1="9" x2="76" y2="77" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FF4B9B" /><stop offset=".48" stopColor="#E91067" /><stop offset="1" stopColor="#8D2EFF" />
          </linearGradient>
          <linearGradient id="ps-shine" x1="25" y1="20" x2="61" y2="65" gradientUnits="userSpaceOnUse">
            <stop stopColor="white" /><stop offset="1" stopColor="#BFD4E4" />
          </linearGradient>
          <filter id="ps-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <path d="M12 13h24L23 27h16L15 51h19L12 72V55l12-15H9L32 22H12V13Z" fill="url(#ps-gradient)" filter="url(#ps-glow)" />
        <path d="M45 14h17c12 0 19 8 19 19v18c0 12-8 20-20 20H44l13-14h5c4 0 6-2 6-6V34c0-4-2-6-6-6H57L45 14Z" fill="url(#ps-shine)" />
        <path d="m44 34 18 9-18 10V34Z" fill="url(#ps-gradient)" />
        <path d="M45 14h17c12 0 19 8 19 19" stroke="white" strokeOpacity=".52" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {!compact && <div className="brand-type"><span className="brand-palyer">PALYER</span><span className="brand-saddam">SADDAM</span><span className="brand-tag">LIVE <i /> VOD <i /> SERIES</span></div>}
    </div>
  );
}

export function Intro({ onDone }: { onDone: () => void }) {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const duration = reduce ? 500 : 3100;
    const exit = window.setTimeout(() => setLeaving(true), duration - 450);
    const done = window.setTimeout(onDone, duration);
    return () => { clearTimeout(exit); clearTimeout(done); };
  }, [onDone, reduce]);
  const skip = () => { setLeaving(true); window.setTimeout(onDone, 260); };
  return (
    <motion.div className={`intro ${leaving ? "intro-leaving" : ""}`} initial={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="PALYER SADDAM introduction">
      <div className="intro-grid" /><div className="intro-beam" /><div className="intro-orb intro-orb-a" /><div className="intro-orb intro-orb-b" />
      <div className="intro-particles" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>
      <motion.div className="intro-logo-stage" initial={reduce ? false : { opacity: 0, scale: .62, rotateX: 32, filter: "blur(18px)" }} animate={{ opacity: 1, scale: 1, rotateX: 0, filter: "blur(0px)" }} transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}>
        <div className="intro-rings"><i /><i /><i /></div><Logo />
        <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .7, duration: .6 }}>YOUR SCREEN. YOUR RULES.</motion.p>
      </motion.div>
      <div className="intro-progress"><i /></div>
      <button className="intro-skip" onClick={skip}><span>{t("skipIntro")}</span><X size={15} /></button>
    </motion.div>
  );
}
