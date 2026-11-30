// Every heading gets its own colour: headings are numbered in page order (data-hue), the palette lives in crystal.css.
const HEADS = '.main h1, .main h2, .main h3, .main h4, .main .cr-date, .main .idea-it b, .dialog h2, .dialog h3, .cr-sheet h2, .cr-sheet h3';
export const HUES = 7;

export function paintTitles(): void {
  let queued = false;
  const run = () => {
    queued = false;
    let i = 0;
    for (const el of document.querySelectorAll<HTMLElement>(HEADS)) {
      if (el.closest('.pf-root')) continue; // page-turn copies keep the colour they were copied with
      const hue = String(i++ % HUES);
      if (el.dataset.hue !== hue) el.dataset.hue = hue;
    }
  };
  // runs before the next paint, once per batch of changes (attribute writes do not retrigger a childList observer)
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true });
  run();
}
