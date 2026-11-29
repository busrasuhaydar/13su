// Masonry packing for a CSS grid: every card spans exactly the rows its real height needs, so short cards are not left
// with empty space beside a tall neighbour. Grid rows are 2px; the gap is a bottom margin on each card.
import { useEffect } from 'react';

const ROW = 2, GAP = 14;
export function useMasonry(grid: HTMLElement | null, enabled = true) {
  useEffect(() => {
    if (!grid) return;
    if (!enabled) { grid.classList.remove('masonry'); grid.querySelectorAll<HTMLElement>(':scope > *').forEach((c) => c.style.removeProperty('--m-span')); return; }
    grid.classList.add('masonry');
    let raf = 0;
    const pack = () => {
      raf = 0;
      if (grid.closest('.fx-free') || window.innerWidth <= 760) { grid.querySelectorAll<HTMLElement>(':scope > *').forEach((c) => c.style.removeProperty('--m-span')); return; }
      grid.querySelectorAll<HTMLElement>(':scope > *').forEach((c) => {
        // measure every child (edit mode adds a tool row before the box), not only the first one
        let top = Infinity, bottom = -Infinity;
        for (const k of Array.from(c.children)) { const r = k.getBoundingClientRect(); if (!r.height) continue; top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); }
        const h = bottom > top ? bottom - top : c.getBoundingClientRect().height;
        c.style.setProperty('--m-span', `span ${Math.max(1, Math.ceil((h + GAP) / ROW))}`);
      });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(pack); };
    const ro = new ResizeObserver(schedule);
    const watch = () => grid.querySelectorAll<HTMLElement>(':scope > *').forEach((c) => { for (const k of Array.from(c.children)) ro.observe(k); });
    watch(); pack(); schedule();
    const mo = new MutationObserver(() => { watch(); schedule(); });
    mo.observe(grid, { childList: true });
    addEventListener('resize', schedule);
    return () => { ro.disconnect(); mo.disconnect(); removeEventListener('resize', schedule); if (raf) cancelAnimationFrame(raf); };
  }, [grid, enabled]);
}
