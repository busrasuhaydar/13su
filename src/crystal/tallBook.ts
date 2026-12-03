// Portrait windows (≥761px wide): the picture notebook grows downwards. Rings, corners and flowers keep
// their shape; only the plain glass between the rings is stretched.
/** screen px kept free above the notebook for the top buttons; notebook scale factor (a little narrower) */
export const BOOK_TOP = 46, BOOK_FIT = 0.97;
export const TALL_W = 1000; // design width of the upright notebook
const GAPS = [[0.2, 0.28], [0.39, 0.51], [0.61, 0.68], [0.8, 0.85]]; // parts of notebook.png that may stretch
export const isTall = () => innerWidth >= 761 && innerWidth / innerHeight < 1.3;
// phones: the same notebook without its left cover (the menu lives in the tabs and the bottom bar there)
export const isPhone = () => innerWidth <= 760;
/** free strip above the notebook (screen px) for the top buttons: upright crystal books already have 20px of room */
export const bookTop = () => (isPhone() ? 0 : isTall() && document.documentElement.classList.contains('crys') ? BOOK_TOP - 20 : BOOK_TOP);
const PHONE_S = 0.25, CUT_L = 378, CUT_R = 1500, END_R = 1642; // screen px per picture px; slices of notebook.png

// the four chrome rings in notebook.png (top..bottom); they are lifted out and repeated down the longer spine
const RING_Y = [128, 302, 467, 637], RING_H = 42, RING_X = 378, RING_W = 124, CLEAN_Y = 215, RING_STEP = 104, PHONE_STEP = 215;

// the glass binding between the pages: its smeared mirror images under the wires are replaced by one clean length of rod
const ROD_TOP = 96, ROD_END = 700, ROD_FADE = 26, CLEAN_ROWS = 24;
// outline of the chrome wire inside a ring cut-out
const WIRE = [[6, 23], [12, 15], [22, 8], [52, 3], [88, 8], [108, 18], [115, 30], [113, 37], [103, 43], [92, 36], [64, 27], [34, 34], [17, 42], [8, 36]];

function cleanRod(img: HTMLImageElement, g: CanvasRenderingContext2D) {
  const row = document.createElement('canvas'); row.width = RING_W; row.height = 1;
  const r = row.getContext('2d')!;
  for (let i = 0; i < CLEAN_ROWS; i++) { r.globalAlpha = 1 / (i + 1); r.drawImage(img, RING_X, CLEAN_Y + i, RING_W, 1, 0, 0, RING_W, 1); }
  const rod = document.createElement('canvas'); rod.width = RING_W; rod.height = ROD_END - ROD_TOP;
  const d = rod.getContext('2d')!; d.drawImage(row, 0, 0, RING_W, rod.height);
  d.globalCompositeOperation = 'destination-in';
  const f = d.createLinearGradient(0, 0, 0, rod.height), e = ROD_FADE / rod.height;
  f.addColorStop(0, 'transparent'); f.addColorStop(e, '#000'); f.addColorStop(1 - e, '#000'); f.addColorStop(1, 'transparent');
  d.fillStyle = f; d.fillRect(0, 0, RING_W, rod.height);
  // cross-fade: take the old pixels out by the same amount the clean rod comes in
  g.globalCompositeOperation = 'destination-out'; g.drawImage(rod, RING_X, ROD_TOP);
  g.fillStyle = f; g.save(); g.translate(RING_X, ROD_TOP); g.fillRect(0, ROD_FADE, RING_W, rod.height - 2 * ROD_FADE); g.restore();
  g.globalCompositeOperation = 'lighter'; g.drawImage(rod, RING_X, ROD_TOP);
  g.globalCompositeOperation = 'source-over';
}

/** the picture without its rings, plus the chrome wire of one ring cut out */
function splitRings(img: HTMLImageElement) {
  const base = document.createElement('canvas'); base.width = img.naturalWidth; base.height = img.naturalHeight;
  const b = base.getContext('2d')!; b.drawImage(img, 0, 0);
  cleanRod(img, b);
  const ring = document.createElement('canvas'); ring.width = RING_W; ring.height = RING_H + 4;
  const r = ring.getContext('2d')!;
  r.beginPath(); WIRE.forEach(([x, y], i) => (i ? r.lineTo(x, y) : r.moveTo(x, y))); r.closePath(); r.clip();
  r.drawImage(img, RING_X, RING_Y[0], RING_W, RING_H + 4, 0, 0, RING_W, RING_H + 4);
  return { base, ring };
}

let ring3d: Promise<HTMLCanvasElement | null> | null = null;
let src: Promise<HTMLImageElement> | null = null, shown = '', timer = 0, lastH = 0;
let waiting: (() => void)[] = [];
const load = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
const painted = () => { waiting.forEach((f) => f()); waiting = []; };
/** resolves once the notebook on screen has been redrawn (or after a moment, so nothing can hang) */
export const bookPainted = () => new Promise<void>((ok) => { waiting.push(ok); setTimeout(ok, 900); repaintBook(); });
/** the picture has just appeared on the page (e.g. right after signing in): draw it for this screen */
export const repaintBook = () => paintTallBook(lastH);
export function paintTallBook(designH: number) {
  lastH = designH;
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const art = document.querySelector<HTMLImageElement>('.cb-art');
    const phone = isPhone(), on = phone || isTall();
    // on a phone the picture's size comes from the stylesheet (it ends above the bottom bar)
    // not on the page yet (sign-in screen): its onLoad calls repaintBook
    if (!art || (phone && !art.clientHeight)) return painted();
    const crys = document.documentElement.classList.contains('crys');
    const plain = `${import.meta.env.BASE_URL}crystal/notebook.png`;
    src ??= load(plain);
    const img = await src, W = img.naturalWidth, H = img.naturalHeight;
    const outH = !on ? H : phone ? Math.max(H, Math.round(art.clientHeight / PHONE_S)) : Math.max(H, Math.round((H * designH) / ((TALL_W * H) / W)));
    const outW = phone ? Math.round(art.clientWidth / PHONE_S) : W;
    const key = `${outW}x${outH}${crys ? 'c' : ''}`;
    if (key === shown && art.src.startsWith('blob:')) return painted();
    // rendered once; if WebGL is not available the photographed ring is used instead
    if (crys) ring3d ??= import('./rings3d').then((m) => m.renderRing()).catch(() => null);
    let c = lengthen(img, outH, !on ? (RING_Y[3] - RING_Y[0]) / 3 : phone ? PHONE_STEP : RING_STEP, crys, crys ? await ring3d : null);
    if (phone) c = narrow(c, outW);
    c.toBlob((blob) => { if (!blob) return painted(); const old = art.src; art.src = URL.createObjectURL(blob); art.dataset.kind = crys ? 'c' : 'p'; shown = key; if (old.startsWith('blob:')) URL.revokeObjectURL(old); art.decode().catch(() => {}).then(painted); });
  }, 120);
}

/** the picture grown downwards to `outH`, rings repeated every `step` */
function lengthen(img: HTMLImageElement, outH: number, step: number, ringsOnly = false, ring3d: HTMLCanvasElement | null = null) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = outH;
  const g = c.getContext('2d')!, total = GAPS.reduce((n, [a, b]) => n + b - a, 0);
  let from = 0, to = 0;
  const { base, ring } = splitRings(img);
  const band = (end: number, extra: number) => { const sh = end * H - from, dh = sh + extra; g.drawImage(base, 0, from, W, sh, 0, to, W, dh + 0.5); from += sh; to += dh; };
  for (const [a, b] of GAPS) { band(a, 0); band(b, ((outH - H) * (b - a)) / total); }
  band(1, 0);
  // crystal notebook: its glass is drawn live, only the chrome rings come from the picture
  if (ringsOnly) g.clearRect(0, 0, W, outH);
  const first = RING_Y[0], last = RING_Y[3] + outH - H, n = Math.max(4, Math.round((last - first) / step) + 1);
  // crystal notebook: real 3D chrome loops (three.js), centred on the spine; larger on phones, where the
  // picture is shown at a quarter of its size (and never past the cut left edge there)
  if (ringsOnly && ring3d) {
    const w = isPhone() ? 176 : 154, h = (w * ring3d.height) / ring3d.width;
    const x = isPhone() ? CUT_L + 1 : RING_X + RING_W / 2 - w / 2 - 3;
    for (let i = 0; i < n; i++) g.drawImage(ring3d, x, Math.round(first + (ring.height - h) / 2 + ((last - first) * i) / (n - 1)), w, h);
  } else for (let i = 0; i < n; i++) g.drawImage(ring, RING_X, Math.round(first + ((last - first) * i) / (n - 1)));
  return c;
}

/** spine + right page only, the plain middle of the page squeezed to the phone's width */
function narrow(tall: HTMLCanvasElement, outW: number) {
  const H = tall.height, left = CUT_R - 560, right = END_R - CUT_R, spine = 560 - CUT_L;
  const c = document.createElement('canvas'); c.width = outW; c.height = H;
  const g = c.getContext('2d')!;
  g.drawImage(tall, CUT_L, 0, spine, H, 0, 0, spine, H);
  g.drawImage(tall, 560, 0, left, H, spine, 0, outW - spine - right + 0.5, H);
  g.drawImage(tall, CUT_R, 0, right, H, outW - right, 0, right, H);
  // where the left cover was cut away, its top and bottom edges fade out instead of ending sharply
  g.globalCompositeOperation = 'destination-out';
  const f = g.createLinearGradient(0, 0, 44, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'transparent');
  g.fillStyle = f; g.fillRect(0, 0, 44, 112); g.fillRect(0, H - 220, 44, 220);
  g.globalCompositeOperation = 'source-over';
  return c;
}
