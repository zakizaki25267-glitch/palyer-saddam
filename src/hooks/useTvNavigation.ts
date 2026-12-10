import { useEffect } from "react";

const visible = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return rect.width > 2 && rect.height > 2 && style.visibility !== "hidden" && style.display !== "none" && rect.bottom > 0 && rect.top < innerHeight + 200;
};

export function useTvNavigation() {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) || event.defaultPrevented) return;
      const active = document.activeElement as HTMLElement | null;
      if (active?.matches("textarea") || active?.matches("input") && ["ArrowLeft", "ArrowRight"].includes(event.key) || active?.matches("select") && ["ArrowUp", "ArrowDown"].includes(event.key)) return;
      const player = document.querySelector<HTMLElement>(".player-overlay");
      const modals = document.querySelectorAll<HTMLElement>(".modal-backdrop");
      const scope = player ?? (modals.length ? modals[modals.length - 1] : document.body);
      const candidates = Array.from(scope.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input:not([type='hidden']), select, [tabindex='0']")).filter(visible);
      if (!candidates.length) return;
      if (!active || !candidates.includes(active)) {
        const preferred = candidates.find((element) => element.classList.contains("active")) ?? candidates[0];
        event.preventDefault(); preferred.focus({ preventScroll: true }); preferred.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); return;
      }
      const from = active.getBoundingClientRect();
      const x = from.left + from.width / 2; const y = from.top + from.height / 2;
      let best: HTMLElement | null = null; let bestScore = Number.POSITIVE_INFINITY;
      for (const candidate of candidates) {
        if (candidate === active) continue;
        const rect = candidate.getBoundingClientRect(); const cx = rect.left + rect.width / 2; const cy = rect.top + rect.height / 2;
        const dx = cx - x; const dy = cy - y;
        const valid = event.key === "ArrowLeft" ? dx < -6 : event.key === "ArrowRight" ? dx > 6 : event.key === "ArrowUp" ? dy < -6 : dy > 6;
        if (!valid) continue;
        const primary = event.key === "ArrowLeft" || event.key === "ArrowRight" ? Math.abs(dx) : Math.abs(dy);
        const cross = event.key === "ArrowLeft" || event.key === "ArrowRight" ? Math.abs(dy) : Math.abs(dx);
        const overlap = event.key === "ArrowLeft" || event.key === "ArrowRight" ? Math.min(from.bottom, rect.bottom) - Math.max(from.top, rect.top) : Math.min(from.right, rect.right) - Math.max(from.left, rect.left);
        const score = primary + cross * (overlap > 0 ? 1.25 : 3.4) + (overlap <= 0 ? 120 : 0);
        if (score < bestScore) { bestScore = score; best = candidate; }
      }
      if (best) {
        event.preventDefault(); best.focus({ preventScroll: true }); best.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}
