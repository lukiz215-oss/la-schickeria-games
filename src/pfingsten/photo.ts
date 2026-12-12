/**
 * Gebäude-Entwurf aus Fotos: Das Fassadenfoto wird im Browser ausgewertet (nichts wird hochgeladen).
 * Heraus kommen die Hausfarben, die Zahl der Fensterachsen, eine mögliche Markise
 * und eine verkleinerte Pixel-Fassade mit wenigen Farben.
 */
import type { Building, BuildingLook } from './map';

type RGB = [number, number, number];

export interface Crop {
  top: number; // Anteil 0..1, oben abgeschnitten
  bottom: number; // Anteil 0..1, unten abgeschnitten
  left: number;
  right: number;
}

const hex = (c: RGB) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lum = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const sat = (c: RGB) => {
  const mx = Math.max(...c);
  const mn = Math.min(...c);
  return mx === 0 ? 0 : (mx - mn) / mx;
};
const dist = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function loadImage(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Bild konnte nicht gelesen werden'));
    img.src = url;
  });
}

/** Bild auf höchstens maxW Pixel Breite verkleinern und die Pixel holen. */
function sample(img: CanvasImageSource & { width: number; height: number }, maxW: number, sx = 0, sy = 0, sw = img.width, sh = img.height) {
  const w = Math.max(1, Math.min(maxW, Math.round(sw)));
  const h = Math.max(1, Math.round((sh / sw) * w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return { w, h, data: ctx.getImageData(0, 0, w, h).data };
}

function pixels(data: Uint8ClampedArray): RGB[] {
  const out: RGB[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) out.push([data[i], data[i + 1], data[i + 2]]);
  return out;
}

/** Einfache k-Means-Farbgruppen, nach Häufigkeit sortiert. */
export function kmeans(px: RGB[], k: number, iter = 10): { c: RGB; n: number }[] {
  if (!px.length) return [];
  // Startwerte gleichmäßig über die nach Helligkeit sortierten Pixel verteilt
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  let cent: RGB[] = Array.from({ length: k }, (_, i) => [...sorted[Math.floor(((i + 0.5) / k) * sorted.length)]] as RGB);
  let counts = new Array(k).fill(0);
  for (let it = 0; it < iter; it++) {
    const sum = cent.map(() => [0, 0, 0]);
    counts = new Array(k).fill(0);
    for (const p of px) {
      let bi = 0;
      let bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = dist(p, cent[j]);
        if (d < bd) {
          bd = d;
          bi = j;
        }
      }
      sum[bi][0] += p[0];
      sum[bi][1] += p[1];
      sum[bi][2] += p[2];
      counts[bi]++;
    }
    cent = cent.map((c, j) => (counts[j] ? [sum[j][0] / counts[j], sum[j][1] / counts[j], sum[j][2] / counts[j]] : c) as RGB);
  }
  return cent.map((c, j) => ({ c, n: counts[j] })).filter((g) => g.n > 0).sort((a, b) => b.n - a.n);
}

const isSky = (p: RGB) => (p[2] > p[0] + 12 && p[2] > 120 && lum(p) > 120) || (lum(p) > 215 && sat(p) < 0.12);

/** Schlägt einen Zuschnitt vor: Himmel oben und Boden unten weg. */
export function autoCrop(img: HTMLImageElement): Crop {
  const s = sample(img, 80);
  let top = 0;
  for (let y = 0; y < s.h * 0.6; y++) {
    let sky = 0;
    for (let x = 0; x < s.w; x++) {
      const i = (y * s.w + x) * 4;
      if (isSky([s.data[i], s.data[i + 1], s.data[i + 2]])) sky++;
    }
    if (sky / s.w > 0.45) top = y + 1;
    else break;
  }
  // Himmel links und rechts neben dem Haus (im Bereich unterhalb der oberen Kante)
  const skyCol = (x: number) => {
    let n = 0;
    let m = 0;
    for (let y = top; y < s.h * 0.9; y++) {
      const i = (y * s.w + x) * 4;
      m++;
      if (isSky([s.data[i], s.data[i + 1], s.data[i + 2]])) n++;
    }
    return m > 0 && n / m > 0.4;
  };
  let left = 0;
  while (left < s.w * 0.3 && skyCol(left)) left++;
  let right = 0;
  while (right < s.w * 0.3 && skyCol(s.w - 1 - right)) right++;
  return { top: Math.min(0.5, top / s.h), bottom: 0.04, left: left / s.w, right: right / s.w };
}

function cropRect(img: HTMLImageElement, c: Crop) {
  const sx = img.width * c.left;
  const sy = img.height * c.top;
  const sw = Math.max(8, img.width * (1 - c.left - c.right));
  const sh = Math.max(8, img.height * (1 - c.top - c.bottom));
  return [sx, sy, sw, sh] as const;
}

/** Dachfarbe aus einem Bildausschnitt (z. B. aus dem Satellitenbild unter dem Gebäude). */
export function dominantColor(src: CanvasImageSource & { width: number; height: number }, sx = 0, sy = 0, sw = src.width, sh = src.height): string | null {
  if (sw < 1 || sh < 1) return null;
  const s = sample(src, 40, sx, sy, sw, sh);
  const g = kmeans(pixels(s.data), 4);
  return g.length ? hex(g[0].c) : null;
}

export interface Analysis {
  look: BuildingLook;
  /** Farbgruppen der Fassade, zur Anzeige */
  palette: string[];
}

/**
 * Wertet ein Fassadenfoto aus. width = Gebäudebreite in Kacheln.
 * roof = Dachfarbe aus anderer Quelle (Dachfoto oder Satellitenbild), sonst geschätzt.
 */
export function analyzeFacade(img: HTMLImageElement, crop: Crop, b: Pick<Building, 'w' | 'h'>, roof: string | null): Analysis {
  const width = b.w;
  const [sx, sy, sw, sh] = cropRect(img, crop);
  const fh = facadeHeight(b, sw / sh);
  const s = sample(img, 120, sx, sy, sw, sh);
  const px = pixels(s.data);
  const groups = kmeans(px, 7);
  const total = px.length || 1;

  // Wand = häufigste nicht zu dunkle Farbe
  const wallG = groups.find((g) => lum(g.c) > 55 && g.n / total > 0.08) ?? groups[0];
  const wall = wallG.c;
  // Fenster = dunkle Gruppe, deutlich dunkler als die Wand
  const winG = [...groups].filter((g) => lum(g.c) < lum(wall) - 35 && g.n / total > 0.02).sort((a, b) => lum(a.c) - lum(b.c))[0];
  const win: RGB = winG?.c ?? [Math.max(0, wall[0] * 0.35), wall[1] * 0.4, wall[2] * 0.5];
  // Akzent = Farbe mit dem größten Abstand zur Wand, die keine Fensterfarbe ist
  const rest = groups.filter((g) => g !== wallG && g !== winG && g.n / total > 0.025);
  const trimG = rest.sort((a, b) => dist(b.c, wall) - dist(a.c, wall))[0];
  const trim: RGB = trimG?.c ?? (lum(wall) > 140 ? [wall[0] * 0.7, wall[1] * 0.7, wall[2] * 0.7] : [wall[0] * 1.3, wall[1] * 1.3, wall[2] * 1.3]);
  // Markise = kräftige, gesättigte Farbe in der unteren Hälfte
  const lower = pixels(s.data.slice(Math.floor(s.h * 0.45) * s.w * 4));
  const strong = kmeans(lower.filter((p) => sat(p) > 0.45 && lum(p) > 50), 2);
  const awning = strong[0] && strong[0].n / (lower.length || 1) > 0.06 ? hex(strong[0].c) : undefined;

  // Fensterachsen: Spalten mit vielen fensterfarbigen Pixeln im mittleren Band zählen
  const col = new Array(s.w).fill(0);
  const y0 = Math.floor(s.h * 0.15);
  const y1 = Math.floor(s.h * 0.8);
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < s.w; x++) {
      const i = (y * s.w + x) * 4;
      const p: RGB = [s.data[i], s.data[i + 1], s.data[i + 2]];
      if (dist(p, win) < dist(p, wall) && lum(p) < lum(wall) - 20) col[x]++;
    }
  const sm = col.map((_, x) => (col[x - 1] ?? col[x]) * 0.25 + col[x] * 0.5 + (col[x + 1] ?? col[x]) * 0.25);
  const mean = sm.reduce((a, b) => a + b, 0) / sm.length;
  const thr = Math.max(mean * 1.05, (y1 - y0) * 0.12);
  // Läufe über der Schwelle finden; kurze Lücken (z. B. Fensterkreuz) überbrücken, schmale Läufe ignorieren
  const on = sm.map((v) => v > thr);
  const gap = Math.max(2, Math.round(s.w * 0.04));
  const runsArr: [number, number][] = [];
  for (let x = 0; x < s.w; x++) {
    if (!on[x]) continue;
    const last = runsArr[runsArr.length - 1];
    if (last && x - last[1] <= gap) last[1] = x;
    else runsArr.push([x, x]);
  }
  const runs = runsArr.filter(([a, e]) => e - a + 1 >= Math.max(2, s.w * 0.03)).length;
  const maxCols = Math.max(1, Math.floor((width * 16) / 14));
  const cols = Math.max(1, Math.min(maxCols, runs || Math.round(width / 1.5)));

  const roofCol = roof ?? (lum(wall) > 150 ? '#8a3f2c' : '#4f4a4a');
  const look: BuildingLook = {
    mode: 'foto',
    roof: roofCol,
    roofKind: 'ziegel',
    wall: hex(wall),
    trim: hex(trim),
    win: hex(win),
    door: hex(lum(win) < 40 ? [win[0] + 40, win[1] + 25, win[2] + 15] : win),
    cols,
    awning,
    sign: true,
    fh,
    px: pixelFacade(img, crop, width, fh),
  };
  return { look, palette: groups.map((g) => hex(g.c)) };
}

/** Fassadenhöhe in Pixeln: folgt dem Seitenverhältnis des Fotos, lässt aber oben Platz fürs Dach. */
export function facadeHeight(b: Pick<Building, 'w' | 'h'>, aspect: number) {
  // Vorschlag: Seitenverhältnis des Fotos, aber höchstens 60 % der Gebäudetiefe, damit das Dach sichtbar bleibt
  const max = Math.max(16, Math.min(64, Math.round(b.h * 16 * 0.6)));
  return Math.round(Math.max(Math.min(24, max), Math.min(max, (b.w * 16) / Math.max(0.3, aspect))));
}

/** Fassade als Pixelbild: Gebäudebreite (16 px je Kachel) × Fassadenhöhe, höchstens 12 Farben. */
export function pixelFacade(img: HTMLImageElement, crop: Crop, width: number, fh: number): NonNullable<BuildingLook['px']> {
  const W = Math.max(16, Math.min(640, width * 16));
  const H = fh;
  const [sx, sy, sw, sh] = cropRect(img, crop);
  // erst grob verkleinern (weiche Mittelung), dann exakt auf W×H
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const mid = document.createElement('canvas');
  mid.width = W * 4;
  mid.height = H * 4;
  const mctx = mid.getContext('2d')!;
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(img, sx, sy, sw, sh, 0, 0, mid.width, mid.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mid, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const px: RGB[] = [];
  for (let i = 0; i < d.length; i += 4) {
    // Kontrast und Sättigung leicht anheben, damit es nach Pixelkunst aussieht
    const p: RGB = [d[i], d[i + 1], d[i + 2]];
    const l = lum(p);
    px.push(p.map((v) => (l + (v - l) * 1.25 - 128) * 1.12 + 128) as unknown as RGB);
  }
  const pal = kmeans(px, 12, 12).map((g) => g.c);
  const ALPH = '0123456789abcdefghijklmnopqrstuvwxyz';
  let s = '';
  for (const p of px) {
    let bi = 0;
    let bd = Infinity;
    for (let j = 0; j < pal.length; j++) {
      const dd = dist(p, pal[j]);
      if (dd < bd) {
        bd = dd;
        bi = j;
      }
    }
    s += ALPH[bi];
  }
  return { w: W, h: H, pal: pal.map(hex), d: s };
}

/** Standard-Aussehen, wenn noch kein Foto da ist. */
export function defaultLook(b: Building): BuildingLook {
  return { mode: 'stil', roof: '#8a3f2c', roofKind: 'ziegel', wall: '#e8dcc4', trim: '#6b3a1e', win: '#33506a', door: '#5a3418', cols: Math.max(1, Math.round(b.w / 1.5)), sign: true, fh: facadeHeight(b, 1.6) };
}
