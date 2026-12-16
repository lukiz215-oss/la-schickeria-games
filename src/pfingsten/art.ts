/**
 * Pixel-Grafik für „Gildehausen“, komplett im Code gezeichnet (keine fremden Assets).
 * Stadt: 16 Pixel je Kachel. Innenräume: 32 Pixel je Kachel, also doppelt so fein.
 */
import { BUILDINGS, type Building, type BuildingLook, doorDir, doorTiles, hash, type GameMap, type ItemKind, walkableChar } from './map';

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

const R = (ctx: Ctx, x: number, y: number, w: number, h: number, c: string) => {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
};

/** Farbe leicht aufhellen/abdunkeln (f > 0 heller). */
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const t = f < 0 ? 0 : 255;
  const p = Math.abs(f);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/* ================================================================== */
/* Stadt                                                                */
/* ================================================================== */

const ROOFS = ['#9c4a2f', '#b5583a', '#7d3b2a', '#8a5a44', '#5b4a4a', '#a0522d', '#6e3626', '#8f3f2a'];
const WALLS = ['#e8dcc4', '#a8503a', '#f1ebe0', '#c9b79a', '#b9634a', '#efe3cf'];

const parcel = (x: number, y: number) => {
  const px = Math.floor(x / 4);
  const py = Math.floor((y + (px % 2) * 2) / 3);
  return px * 1000 + py;
};

function groundBase(ctx: Ctx, c: string, x: number, y: number, X: number, Y: number) {
  const n = (s: number) => hash(x * 16 + s, y * 16 + s * 7, 3);
  switch (c) {
    case ',': {
      R(ctx, X, Y, 16, 16, '#b9b0a3');
      for (let r = 0; r < 4; r++) {
        R(ctx, X, Y + r * 4 + 3, 16, 1, '#a59b8e');
        const off = (r + y * 4) % 2 ? 4 : 0;
        for (let k = 0; k < 2; k++) R(ctx, X + ((off + k * 8) % 16), Y + r * 4, 1, 3, '#a59b8e');
      }
      for (let k = 0; k < 4; k++) R(ctx, X + Math.floor(n(k) * 15), Y + Math.floor(n(k + 9) * 15), 1, 1, n(k + 3) > 0.5 ? '#c7bfb3' : '#aaa093');
      break;
    }
    case '#':
    case 'D': {
      R(ctx, X, Y, 16, 16, '#6e6964');
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) {
          const v = n(r * 4 + k);
          R(ctx, X + k * 4 + (r % 2 ? 2 : 0) - (r % 2 && k === 3 ? 0 : 0), Y + r * 4, 3, 3, v > 0.66 ? '#86807a' : v > 0.33 ? '#7b756f' : '#726c66');
        }
      break;
    }
    case 'm': {
      const light = (x + y) % 2 === 0;
      R(ctx, X, Y, 16, 16, light ? '#cdc2ae' : '#bfb39d');
      R(ctx, X, Y, 16, 1, '#9e927d');
      R(ctx, X, Y, 1, 16, '#9e927d');
      for (let k = 0; k < 5; k++) R(ctx, X + 1 + Math.floor(n(k) * 14), Y + 1 + Math.floor(n(k + 5) * 14), 1, 1, light ? '#d9d0bf' : '#b2a68f');
      break;
    }
    case 'a':
    case 'K':
    case 'C':
    case 'Y': {
      R(ctx, X, Y, 16, 16, '#4a4c51');
      for (let k = 0; k < 7; k++) R(ctx, X + Math.floor(n(k) * 16), Y + Math.floor(n(k + 7) * 16), 1, 1, n(k + 2) > 0.5 ? '#55575d' : '#404247');
      break;
    }
    case 'W': {
      R(ctx, X, Y, 16, 16, '#2f6f9a');
      for (let k = 0; k < 3; k++) R(ctx, X + Math.floor(n(k) * 12), Y + 3 + k * 5, 4, 1, '#5fa3cf');
      break;
    }
    case 'g':
    default: {
      R(ctx, X, Y, 16, 16, '#5c9a44');
      for (let k = 0; k < 8; k++) R(ctx, X + Math.floor(n(k) * 16), Y + Math.floor(n(k + 8) * 15), 1, 2, n(k + 4) > 0.5 ? '#6fb052' : '#4d8638');
    }
  }
}

function roofTile(ctx: Ctx, t: string[][], x: number, y: number, X: number, Y: number) {
  const p = parcel(x, y);
  const base = ROOFS[Math.floor(hash(p, 7) * ROOFS.length)];
  R(ctx, X, Y, 16, 16, base);
  const dark = shade(base, -0.18);
  const light = shade(base, 0.12);
  for (let r = 0; r < 16; r += 3) R(ctx, X, Y + r, 16, 1, dark);
  for (let r = 0; r < 16; r += 3) for (let k = (r / 3) % 2 ? 2 : 0; k < 16; k += 4) R(ctx, X + k, Y + r + 1, 1, 2, shade(base, -0.08));
  // Firstlinie in der Mitte jeder Parzelle
  if (Math.floor((y + (Math.floor(x / 4) % 2) * 2)) % 3 === 1) R(ctx, X, Y + 7, 16, 2, light);
  const isRoof = (xx: number, yy: number) => t[yy]?.[xx] === 'H';
  if (!isRoof(x - 1, y) || parcel(x - 1, y) !== p) R(ctx, X, Y, 1, 16, shade(base, -0.35));
  if (!isRoof(x, y - 1) || parcel(x, y - 1) !== p) R(ctx, X, Y, 16, 1, shade(base, 0.25));
  if (hash(x, y, 11) < 0.05) {
    R(ctx, X + 9, Y + 3, 4, 6, '#7a3a2c');
    R(ctx, X + 9, Y + 3, 4, 1, '#3a2a26');
  }
}

function facadeTile(ctx: Ctx, x: number, y: number, X: number, Y: number) {
  const p = parcel(x, y);
  const wall = WALLS[Math.floor(hash(p, 9) * WALLS.length)];
  const fachwerk = hash(p, 13) < 0.25;
  R(ctx, X, Y, 16, 16, wall);
  R(ctx, X, Y, 16, 2, '#3a2622'); // Dachüberstand
  R(ctx, X, Y + 2, 16, 1, shade(wall, -0.3));
  R(ctx, X, Y + 14, 16, 2, shade(wall, -0.25));
  if (fachwerk) {
    R(ctx, X, Y + 3, 16, 1, '#4a3324');
    R(ctx, X, Y + 3, 1, 11, '#4a3324');
    R(ctx, X + 8, Y + 3, 1, 11, '#4a3324');
  }
  const v = hash(x, y, 17);
  if (v < 0.16) {
    // Haustür
    R(ctx, X + 5, Y + 6, 6, 8, '#5a3420');
    R(ctx, X + 5, Y + 6, 6, 1, '#2a1a12');
    R(ctx, X + 9, Y + 10, 1, 1, '#e9c46a');
  } else if (v < 0.3) {
    // Schaufenster mit Markise
    const aw = ['#c8102e', '#1d6f42', '#2b59c3', '#e9c46a'][Math.floor(hash(x, y, 19) * 4)];
    R(ctx, X + 1, Y + 7, 14, 7, '#2f4a5f');
    R(ctx, X + 2, Y + 8, 4, 2, '#6f93ad');
    for (let k = 0; k < 16; k += 4) {
      R(ctx, X + k, Y + 4, 2, 3, aw);
      R(ctx, X + k + 2, Y + 4, 2, 3, '#f4efe6');
    }
  } else {
    for (const wx of [2, 10]) {
      R(ctx, X + wx - 1, Y + 4, 6, 8, '#f4f0e8');
      R(ctx, X + wx, Y + 5, 4, 6, '#33506a');
      R(ctx, X + wx, Y + 5, 2, 2, '#7fa3bf');
      R(ctx, X + wx, Y + 8, 4, 1, '#f4f0e8');
    }
  }
}

function treeTile(ctx: Ctx, X: number, Y: number, s: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(X + 9, Y + 13, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  R(ctx, X + 7, Y + 8, 3, 7, '#5a3a22');
  const blob = (cx: number, cy: number, r: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(X + cx, Y + cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  blob(8, 4, 8, '#2c6a2c');
  blob(5, 2, 5, '#3a8236');
  blob(11, 3, 4, '#3a8236');
  blob(6, 0, 2.5, '#59a64c');
  if (s > 0.5) blob(11, 1, 1.5, '#e8f0a8');
}

function carTile(ctx: Ctx, X: number, Y: number, s: number) {
  const col = ['#c62828', '#1565c0', '#eeeeee', '#2e7d32', '#212121', '#9e9e9e', '#f9a825'][Math.floor(s * 7)];
  R(ctx, X + 2, Y + 2, 12, 28, '#1b1b1b');
  R(ctx, X + 3, Y + 3, 10, 26, col);
  R(ctx, X + 4, Y + 7, 8, 5, '#26343f');
  R(ctx, X + 4, Y + 20, 8, 4, '#26343f');
  R(ctx, X + 4, Y + 12, 8, 8, shade(col, 0.15));
  R(ctx, X + 3, Y + 3, 2, 1, '#fff6c0');
  R(ctx, X + 11, Y + 3, 2, 1, '#fff6c0');
}

function dixi(ctx: Ctx, X: number, Y: number) {
  R(ctx, X + 2, Y + 1, 12, 15, '#163a8a');
  R(ctx, X + 2, Y + 1, 12, 4, '#e9eef7');
  R(ctx, X + 3, Y + 7, 10, 8, '#1f4fb4');
  R(ctx, X + 11, Y + 11, 1, 2, '#e9eef7');
  R(ctx, X + 5, Y + 9, 6, 2, '#7ad37a');
}

function parasol(ctx: Ctx, X: number, Y: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(X + 9, Y + 11, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1ea' : '#2563a8';
    ctx.beginPath();
    ctx.moveTo(X + 8, Y + 6);
    ctx.arc(X + 8, Y + 6, 7, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
    ctx.fill();
  }
  R(ctx, X + 7, Y + 5, 2, 2, '#ddd');
}

function fountain(ctx: Ctx, X: number, Y: number) {
  // alte Marktpumpe: Sandsteinsäule mit zwei Steintrögen
  for (const tx of [X + 1, X + 19]) {
    R(ctx, tx, Y + 14, 12, 14, '#a39a88');
    R(ctx, tx + 2, Y + 16, 8, 10, '#6f8a96');
    R(ctx, tx + 2, Y + 16, 8, 2, '#8fb0bd');
    R(ctx, tx, Y + 27, 12, 1, '#6e665a');
  }
  R(ctx, X + 12, Y + 4, 8, 24, '#c2b9a6');
  R(ctx, X + 12, Y + 4, 2, 24, '#d6cebb');
  R(ctx, X + 11, Y + 2, 10, 3, '#b0a794');
  R(ctx, X + 14, Y - 1, 4, 3, '#a39a88');
  R(ctx, X + 10, Y + 16, 3, 2, '#5a5048');
  R(ctx, X + 19, Y + 16, 3, 2, '#5a5048');
  R(ctx, X + 15, Y + 10, 2, 8, '#5a5048');
  R(ctx, X + 12, Y + 28, 8, 2, 'rgba(0,0,0,0.25)');
}

/** Gildebaum: geschmückter Maibaum mit Kranz und bunten Bändern */
function maypole(ctx: Ctx, X: number, Y: number) {
  R(ctx, X + 6, Y + 12, 6, 3, 'rgba(0,0,0,0.25)');
  R(ctx, X + 7, Y - 20, 3, 34, '#f4f1ea');
  for (let k = -20; k < 14; k += 6) R(ctx, X + 7, Y + k, 3, 2, '#2f7a34');
  ctx.fillStyle = '#2f5a2a';
  ctx.beginPath();
  ctx.ellipse(X + 8.5, Y - 22, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const cols = ['#e63946', '#ffd23f', '#4dabf7', '#f783ac', '#7ad37a', '#ffffff'];
  cols.forEach((c, i) => R(ctx, X + 2 + i * 2, Y - 20, 1, 9 + (i % 3) * 2, c));
}

/** Fahnenmast mit Fahne */
function flagpole(ctx: Ctx, X: number, Y: number, i: number) {
  R(ctx, X + 7, Y + 12, 4, 2, 'rgba(0,0,0,0.25)');
  R(ctx, X + 7, Y - 22, 2, 36, '#c9ced4');
  const c = ['#c8102e', '#1d4f8f', '#ffd23f'][i % 3];
  R(ctx, X + 9, Y - 21, 8, 5, c);
  R(ctx, X + 9, Y - 16, 8, 1, shade(c, -0.3));
}

/* ---------- Besondere Gebäude ---------- */

const pxCache = new Map<string, HTMLCanvasElement>();
/** Pixel-Fassade aus dem Editor in ein Canvas entpacken (gecacht). */
function facadeCanvas(px: NonNullable<BuildingLook['px']>) {
  const key = px.w + 'x' + px.h + px.pal.join('') + px.d.length + px.d.slice(0, 64) + px.d.slice(-64);
  let c = pxCache.get(key);
  if (c) return c;
  const [cv, cx] = canvas(px.w, px.h);
  const img = cx.createImageData(px.w, px.h);
  const pal = px.pal.map((h) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  });
  for (let i = 0; i < px.w * px.h; i++) {
    const p = pal[parseInt(px.d[i] ?? '0', 36)] ?? pal[0];
    img.data[i * 4] = p[0];
    img.data[i * 4 + 1] = p[1];
    img.data[i * 4 + 2] = p[2];
    img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  c = cv;
  pxCache.set(key, c);
  return c;
}

/** Gebäude mit eigenem Aussehen (aus dem Foto-Entwurf im Editor). */
function drawLook(ctx: Ctx, b: Building, L: BuildingLook, X: number, Y: number, W: number, H: number, door: { X: number; Y: number } | null) {
  const fh = Math.max(12, Math.min(L.fh || 32, H - (H >= 32 ? 8 : 0)));
  const rh = H - fh;
  // Dach von oben
  if (rh > 0) {
    R(ctx, X, Y, W, rh, L.roof);
    if (L.roofKind === 'ziegel') {
      for (let r = 0; r < rh; r += 3) R(ctx, X, Y + r, W, 1, shade(L.roof, -0.18));
      for (let r = 0; r < rh; r += 3) for (let k = (r / 3) % 2 ? 2 : 5; k < W; k += 6) R(ctx, X + k, Y + r + 1, 1, 2, shade(L.roof, -0.1));
    } else if (L.roofKind === 'schiefer') {
      for (let r = 0; r < rh; r += 4) for (let k = (r / 4) % 2 ? 0 : 4; k < W; k += 8) R(ctx, X + k, Y + r, 7, 3, shade(L.roof, ((k + r) % 3) * 0.06 - 0.06));
    } else {
      R(ctx, X + 3, Y + 3, W - 6, rh - 5, shade(L.roof, 0.08));
      R(ctx, X + W - 14, Y + 5, 8, 6, shade(L.roof, -0.25));
    }
    R(ctx, X, Y, W, 1, shade(L.roof, 0.3));
    R(ctx, X, Y, 1, rh, shade(L.roof, -0.35));
    R(ctx, X + W - 1, Y, 1, rh, shade(L.roof, -0.35));
    R(ctx, X, Y + rh - 2, W, 2, shade(L.roof, -0.4));
  }
  const fy = Y + rh;
  if (L.mode === 'foto' && L.px) {
    ctx.drawImage(facadeCanvas(L.px), X, fy, W, fh);
    R(ctx, X, fy, W, 1, shade(L.trim, -0.3));
  } else {
    R(ctx, X, fy, W, fh, L.wall);
    R(ctx, X, fy, W, 3, L.trim);
    R(ctx, X, fy + 3, W, 1, shade(L.wall, -0.2));
    R(ctx, X, fy + fh - 3, W, 3, shade(L.wall, -0.28));
    // Fensterachsen gleichmäßig, Platz für Schild oben
    const top = fy + (L.sign ? 10 : 6);
    const winH = Math.max(6, Math.min(16, fh - (top - fy) - 6));
    const rows = fh >= 44 ? 2 : 1;
    const step = W / L.cols;
    const winW = Math.max(5, Math.min(12, Math.floor(step * 0.6)));
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < L.cols; i++) {
        const wx = Math.round(X + step * (i + 0.5) - winW / 2);
        const wy = top + r * (winH + 5);
        if (r === rows - 1 && door && door.Y > fy - 16 && Math.abs(wx + winW / 2 - (door.X + 8)) < winW / 2 + 7) continue;
        R(ctx, wx - 1, wy - 1, winW + 2, winH + 2, L.trim);
        R(ctx, wx, wy, winW, winH, L.win);
        R(ctx, wx, wy, winW, 2, shade(L.win, 0.35));
        R(ctx, wx + 1, wy + 2, 2, 2, shade(L.win, 0.55));
        R(ctx, wx + Math.floor(winW / 2), wy, 1, winH, L.trim);
        R(ctx, wx - 1, wy + winH + 1, winW + 2, 1, shade(L.trim, -0.3));
      }
    if (L.sign) {
      const sw = Math.min(W - 8, Math.max(20, b.name.length * 4));
      R(ctx, X + (W - sw) / 2, fy + 4, sw, 5, '#1a1410');
      for (let k = 2; k < sw - 2; k += 3) R(ctx, X + (W - sw) / 2 + k, fy + 6, 2, 1, '#e9c46a');
    }
  }
  if (L.awning && door) {
    const ax = door.X - 6;
    for (let k = 0; k < 28; k += 4) R(ctx, ax + k, door.Y - 6, 4, 5, (k / 4) % 2 ? '#f4f1ea' : L.awning);
    R(ctx, ax, door.Y - 1, 28, 1, shade(L.awning, -0.35));
  }
  if (door) {
    R(ctx, door.X + 2, door.Y + 1, 12, 15, shade(L.door, -0.45));
    R(ctx, door.X + 3, door.Y + 2, 10, 14, L.door);
    R(ctx, door.X + 4, door.Y + 3, 8, 5, '#ffd98a');
    R(ctx, door.X + 11, door.Y + 10, 1, 2, '#e9c46a');
  }
}

/** Ein einzelnes Gebäude als Vorschaubild (für den Editor). */
export function buildingPreview(b: Building): HTMLCanvasElement {
  const [c, ctx] = canvas(b.w * 16 + 16, b.h * 16 + 16);
  R(ctx, 0, 0, c.width, c.height, '#b9b0a3');
  for (let y = 0; y < c.height; y += 8) for (let x = (y / 8) % 2 ? 0 : 4; x < c.width; x += 8) R(ctx, x, y, 1, 1, '#a39a8c');
  const local = { ...b, x: 0.5, y: 0.5, door: b.door ? { x: b.door.x - b.x + 0.5, y: b.door.y - b.y + 0.5 } : undefined };
  drawBuilding(ctx, local);
  return c;
}

/** Gebäude, dessen Eingang zur Seite (Osten/Westen) zeigt: Dach von oben, Fassade als Streifen an der Seite. */
function sideFacade(ctx: Ctx, b: (typeof BUILDINGS)[number], ox: number, X: number, Y: number, W: number, H: number, roof: (top: number, h: number, base: string) => void) {
  const zorbas = b.style === 'zorbas';
  const FW = 22;
  const fx = ox > 0 ? X + W - FW : X;
  // Dach mit First quer zur Fassade
  roof(0, H, zorbas ? '#9a9a96' : '#3d4652');
  const ridge = ox > 0 ? X + 4 : X + FW + 4;
  R(ctx, ridge, Y + H / 2 - 1, W - FW - 8, 2, zorbas ? '#b8b8b4' : '#59636f');
  if (!zorbas) for (let k = 10; k < H - 10; k += 22) R(ctx, ox > 0 ? X + 12 : X + W - 22, Y + k, 10, 8, '#2a3038'); // Gauben
  // Fassade
  R(ctx, fx, Y, FW, H, zorbas ? '#e3ecb5' : '#a5432e');
  R(ctx, ox > 0 ? fx : fx + FW - 2, Y, 2, H, zorbas ? '#b9c48a' : '#6e2a1e');
  if (!zorbas) for (let r = 2; r < H; r += 4) R(ctx, fx, Y + r, FW, 1, '#8e3826'); // Backstein
  const all = doorTiles(b);
  const isCorner = (d: { x: number; y: number }) => (d.x === b.x || d.x === b.x + b.w - 1) && (d.y === b.y || d.y === b.y + b.h - 1);
  const corners = all.filter(isCorner);
  const doors = all.filter((d) => !isCorner(d)).map((d) => d.y * 16);
  const sign = corners.length ? corners[0].y * 16 : doors[0] ?? Y + H / 2;
  const near = (y: number) => doors.some((dy) => y + 12 > dy - 4 && y < dy + 20);
  // Fenster
  for (let wy = Y + 6; wy < Y + H - 14; wy += 20) {
    if (near(wy)) continue;
    R(ctx, fx + 5, wy, 12, 14, '#f4f1ea');
    R(ctx, fx + 6, wy + 1, 10, 12, zorbas ? '#5a7a8a' : '#4a3a2a');
    R(ctx, fx + 6, wy + 1, 3, 4, zorbas ? '#9fc0d0' : '#ffcf6e');
  }
  // Markise bzw. Schild
  const ax = ox > 0 ? fx + FW : fx - 8;
  if (!zorbas) {
    R(ctx, ox > 0 ? fx + 2 : fx + FW - 6, Y + 4, 4, H - 8, '#1e4a39');
    R(ctx, ox > 0 ? fx + 2 : fx + FW - 6, Y + 4, 4, 2, '#d4a73a');
    R(ctx, ax, Y + 10, 8, H - 20, '#7a1e1e');
    for (let k = Y + 10; k < Y + H - 10; k += 6) R(ctx, ax, k, 8, 3, '#9a2a2a');
  } else {
    const sy = corners.length ? sign - 28 : sign - 22;
    R(ctx, ax, sy, 8, 16, '#ffffff');
    R(ctx, ax + 1, sy + 1, 6, 14, '#2563a8');
    R(ctx, ax + 3, sy + 3, 2, 10, '#ffffff');
  }
  // Eingänge
  for (const dy of doors) {
    R(ctx, fx + 3, dy, FW - 6, 16, zorbas ? '#1d4f8f' : '#3a2416');
    R(ctx, fx + 5, dy + 2, FW - 10, 12, zorbas ? '#2a2a2a' : '#ffcf6e');
    if (zorbas) for (let k = 0; k < 3; k++) R(ctx, ox > 0 ? fx + FW + k * 3 : fx - 3 - k * 3, dy - 2, 3, 20, shade('#b0aaa0', -k * 0.08)); // Stufen
  }
  // Eckeingang: Hausecke schräg abgeschnitten, Tür in der Schräge, Stufen davor
  for (const c of corners) {
    const cx = c.x === b.x ? X : X + W;
    const cy = c.y === b.y ? Y : Y + H;
    const sx = cx === X ? 1 : -1;
    const syy = cy === Y ? 1 : -1;
    const K = 24;
    const tri = (k: number, col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + sx * k, cy);
      ctx.lineTo(cx, cy + syy * k);
      ctx.fill();
    };
    tri(K, '#c2bcb0');
    tri(K - 6, '#b0aaa0');
    tri(K - 12, '#9e978b');
    // Schräge Fassade mit Tür
    ctx.strokeStyle = zorbas ? '#e3ecb5' : '#a5432e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx + sx * (K + 2), cy);
    ctx.lineTo(cx, cy + syy * (K + 2));
    ctx.stroke();
    ctx.strokeStyle = zorbas ? '#1d4f8f' : '#3a2416';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx + sx * (K - 6), cy + syy * 8);
    ctx.lineTo(cx + sx * 8, cy + syy * (K - 6));
    ctx.stroke();
    ctx.strokeStyle = '#2a2a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + sx * (K - 8), cy + syy * 9);
    ctx.lineTo(cx + sx * 9, cy + syy * (K - 8));
    ctx.stroke();
  }
}

function drawBuilding(ctx: Ctx, b: (typeof BUILDINGS)[number]) {
  const X = b.x * 16;
  const Y = b.y * 16;
  const W = b.w * 16;
  const H = b.h * 16;
  const door = b.door ? { X: b.door.x * 16, Y: b.door.y * 16 } : null;
  const roof = (top: number, h: number, base: string) => {
    R(ctx, X, Y + top, W, h, base);
    for (let r = top; r < top + h; r += 3) R(ctx, X, Y + r, W, 1, shade(base, -0.18));
    R(ctx, X, Y + top, W, 1, shade(base, 0.3));
    R(ctx, X, Y + top, 1, h, shade(base, -0.35));
    R(ctx, X + W - 1, Y + top, 1, h, shade(base, -0.35));
  };
  if (b.look) {
    drawLook(ctx, b, b.look, X, Y, W, H, door);
    return;
  }
  const dd = b.door ? doorDir(b, b.door) : null;
  if (dd && dd.ox !== 0 && (b.style === 'brasserie' || b.style === 'zorbas')) {
    sideFacade(ctx, b, dd.ox, X, Y, W, H, roof);
    return;
  }
  switch (b.style) {
    case 'brasserie': {
      roof(0, H - 32, '#3d4652');
      R(ctx, X + 8, Y + 8, W - 16, 2, '#59636f');
      const fy = Y + H - 32;
      R(ctx, X, fy, W, 32, '#1e4a39');
      R(ctx, X, fy, W, 3, '#2a1a14');
      R(ctx, X, fy + 3, W, 2, '#d4a73a');
      R(ctx, X, fy + 30, W, 2, '#14332a');
      for (let wx = X + 4; wx < X + W - 12; wx += 20) {
        if (door && Math.abs(wx + 6 - (door.X + 8)) < 14) continue;
        R(ctx, wx, fy + 9, 12, 18, '#d4a73a');
        R(ctx, wx + 1, fy + 10, 10, 16, '#ffd98a');
        R(ctx, wx + 1, fy + 10, 10, 3, '#ffeab8');
        R(ctx, wx + 6, fy + 10, 1, 16, '#8a6a2a');
        R(ctx, wx + 1, fy + 17, 10, 1, '#8a6a2a');
        R(ctx, wx, fy + 7, 12, 2, '#d4a73a');
      }
      if (door) {
        R(ctx, door.X + 2, door.Y + 1, 12, 15, '#2a1a12');
        R(ctx, door.X + 3, door.Y + 2, 10, 14, '#6b3a1e');
        R(ctx, door.X + 4, door.Y + 3, 8, 6, '#ffd98a');
        R(ctx, door.X + 11, door.Y + 10, 1, 2, '#d4a73a');
        // Markise über der Tür
        R(ctx, door.X - 4, door.Y - 12, 24, 5, '#1e4a39');
        R(ctx, door.X - 4, door.Y - 8, 24, 1, '#d4a73a');
      }
      break;
    }
    case 'zorbas': {
      roof(0, H - 30, '#b5583a');
      const fy = Y + H - 30;
      R(ctx, X, fy, W, 30, '#f4f1ea');
      R(ctx, X, fy, W, 2, '#3a2622');
      R(ctx, X, fy + 2, W, 3, '#2563a8');
      for (let k = 0; k < W; k += 4) R(ctx, X + k, fy + 4, 2, 1, '#f4f1ea'); // Mäanderband angedeutet
      R(ctx, X, fy + 28, W, 2, '#d8d2c4');
      for (let wx = X + 6; wx < X + W - 10; wx += 22) {
        if (door && Math.abs(wx + 5 - (door.X + 8)) < 14) continue;
        R(ctx, wx - 3, fy + 10, 3, 12, '#2563a8');
        R(ctx, wx + 10, fy + 10, 3, 12, '#2563a8');
        R(ctx, wx, fy + 10, 10, 12, '#33506a');
        R(ctx, wx + 1, fy + 11, 3, 3, '#7fa3bf');
        for (let k = 0; k < 16; k += 4) {
          R(ctx, wx - 3 + k, fy + 6, 2, 3, '#2563a8');
          R(ctx, wx - 1 + k, fy + 6, 2, 3, '#ffffff');
        }
      }
      if (door) {
        R(ctx, door.X + 3, door.Y + 2, 10, 14, '#1d4f8f');
        R(ctx, door.X + 4, door.Y + 3, 8, 5, '#7fa3bf');
        R(ctx, door.X + 10, door.Y + 10, 1, 2, '#e9c46a');
      }
      break;
    }
    case 'rathaus': {
      // Dach von oben, Treppengiebel aus Backstein zum Markt (Norden)
      roof(14, H - 14, '#7a2e22');
      R(ctx, X, Y + 14, W, 4, '#4a1d16');
      const midY = Y + 14 + (H - 14) / 2;
      R(ctx, X, midY - 1, W, 3, '#9a3e2e');
      R(ctx, X, midY + 2, W, 1, '#4a1d16');
      for (let k = X + 10; k < X + W - 10; k += 26) {
        R(ctx, k, midY + 8, 10, 9, '#e9e2d2');
        R(ctx, k + 2, midY + 10, 6, 7, '#33506a');
        R(ctx, k - 1, midY + 6, 12, 3, '#5a2218');
      }
      R(ctx, X + W / 2 - 5, midY - 14, 10, 12, '#3c6e5a');
      R(ctx, X + W / 2 - 2, midY - 22, 4, 9, '#4f8a72');
      R(ctx, X + W / 2 - 1, midY - 26, 2, 4, '#d4a73a');
      const brick = '#a1412d';
      // Giebel mit Stufen
      const steps = [0, 1, 2, 3, 4];
      R(ctx, X, Y + 6, W, 12, brick);
      steps.forEach((s) => {
        const inset = s * 8;
        if (inset * 2 < W) R(ctx, X + inset, Y + 6 - s * 3, W - inset * 2, 3, brick);
        R(ctx, X + inset, Y + 6 - s * 3, 3, 3, '#c8644a');
        R(ctx, X + W - inset - 3, Y + 6 - s * 3, 3, 3, '#c8644a');
      });
      for (let r = 0; r < 18; r += 3) for (let k = (r / 3) % 2 ? 0 : 3; k < W; k += 6) R(ctx, X + k, Y + r, 1, 1, '#7e2f21');
      // Gotische Fenster
      for (let wx = X + 6; wx < X + W - 6; wx += 14) {
        if (door && Math.abs(wx + 3 - (door.X + 8)) < 10) continue;
        R(ctx, wx, Y + 4, 6, 10, '#e9e2d2');
        R(ctx, wx + 1, Y + 6, 4, 7, '#33506a');
        R(ctx, wx + 2, Y + 4, 2, 2, '#33506a');
      }
      if (door) {
        R(ctx, door.X + 2, door.Y, 12, 16, '#e9e2d2');
        R(ctx, door.X + 3, door.Y + 3, 10, 13, '#4a2a18');
        R(ctx, door.X + 5, door.Y + 1, 6, 2, '#4a2a18');
        R(ctx, door.X + 7, door.Y + 4, 2, 12, '#2a1810');
      }
      break;
    }
    case 'zelt': {
      // Weißes Festzelt mit grauen Bahnen, Giebelspitze und Wimpelkette
      const RH = H - 20;
      for (let r = 0; r < RH; r++) {
        const d = Math.abs(r - RH / 2) / (RH / 2);
        R(ctx, X, Y + r, W, 1, shade('#f4f6f8', -0.16 * d));
      }
      for (let k = 0; k < W; k += 32) {
        R(ctx, X + k, Y, 2, RH, '#c3cad1');
        R(ctx, X + k + 2, Y, 1, RH, '#ffffff');
      }
      R(ctx, X, Y + RH / 2 - 2, W, 4, '#d0d6dc');
      for (let k = 16; k < W; k += 64) {
        R(ctx, X + k, Y + RH / 2 - 14, 2, 14, '#8a8f96');
        R(ctx, X + k + 2, Y + RH / 2 - 14, 9, 6, '#1d6f42');
        R(ctx, X + k + 2, Y + RH / 2 - 11, 9, 3, '#f4f1ea');
      }
      R(ctx, X, Y, W, 1, '#ffffff');
      for (let k = 0; k < W; k += 8) {
        ctx.fillStyle = (k / 8) % 2 ? '#1d6f42' : '#f4f1ea';
        ctx.beginPath();
        ctx.moveTo(X + k, Y + 2);
        ctx.lineTo(X + k + 8, Y + 2);
        ctx.lineTo(X + k + 4, Y + 8);
        ctx.fill();
      }
      const fy = Y + H - 20;
      R(ctx, X, fy, W, 20, '#f7f7f5');
      for (let k = 0; k < W; k += 12) {
        ctx.fillStyle = '#c8102e';
        ctx.beginPath();
        ctx.moveTo(X + k, fy);
        ctx.lineTo(X + k + 12, fy);
        ctx.lineTo(X + k + 6, fy + 6);
        ctx.fill();
      }
      for (let k = 6; k < W; k += 24) R(ctx, X + k, fy + 8, 1, 12, '#c9ced4');
      // breite Eingänge: zusammenhängende Türkacheln je Gruppe
      const tiles = doorTiles(b).sort((p, q) => p.y - q.y || p.x - q.x);
      const groups: { x: number; y: number; n: number }[] = [];
      for (const t of tiles) {
        const g = groups[groups.length - 1];
        if (g && g.y === t.y && g.x + g.n === t.x) g.n++;
        else groups.push({ x: t.x, y: t.y, n: 1 });
      }
      for (const g of groups) {
        const gx = g.x * 16;
        const gy = g.y * 16;
        const gw = g.n * 16;
        R(ctx, gx - 2, gy, gw + 4, 16, '#3a2a1a');
        R(ctx, gx, gy + (g.y === b.y ? 0 : 2), gw, 14, '#ffcf6e');
        R(ctx, gx, gy + (g.y === b.y ? 11 : 2), gw, 3, '#ffe7ad');
        R(ctx, gx - 4, gy, 3, 16, '#f7f7f5');
        R(ctx, gx + gw + 1, gy, 3, 16, '#f7f7f5');
      }
      break;
    }
    case 'lokal': {
      roof(0, H - 30, '#6e3626');
      const fy = Y + H - 30;
      R(ctx, X, fy, W, 30, '#7a2a20');
      R(ctx, X, fy, W, 2, '#2a1a12');
      for (let r = fy + 4; r < fy + 28; r += 4) R(ctx, X, r, W, 1, '#5e2018');
      R(ctx, X + 4, fy + 4, W - 8, 4, '#1a1410');
      R(ctx, X + 6, fy + 5, W - 12, 2, '#e9c46a');
      for (let wx = X + 4; wx < X + W - 10; wx += 18) {
        if (door && Math.abs(wx + 5 - (door.X + 8)) < 12) continue;
        R(ctx, wx, fy + 11, 11, 13, '#3a2416');
        R(ctx, wx + 1, fy + 12, 9, 11, '#ffd98a');
        R(ctx, wx + 5, fy + 12, 1, 11, '#8a6a2a');
      }
      if (door) {
        R(ctx, door.X + 3, door.Y + 2, 10, 14, '#3a2416');
        R(ctx, door.X + 4, door.Y + 3, 8, 5, '#ffd98a');
      }
      break;
    }
    case 'neuesrathaus': {
      // Stadthaus (Foto): dunkler Klinker, steiler Spitzgiebel zum Markt (Norden), Glas-Treppenhaus links
      const GW = W - 22; // Giebelhaus rechts, Treppenhaus links
      const GX = X + 22;
      // Satteldach von oben, First nord-süd
      const half = GW / 2;
      for (let k = 0; k < half; k++) {
        R(ctx, GX + k, Y + 10, 1, H - 10, shade('#5e3328', -0.12 + (k / half) * 0.12));
        R(ctx, GX + GW - 1 - k, Y + 10, 1, H - 10, shade('#6e3d30', 0.1 - (k / half) * 0.1));
      }
      for (let r = Y + 12; r < Y + H; r += 4) {
        R(ctx, GX, r, half - 1, 1, '#4e2a20');
        R(ctx, GX + half + 1, r, half - 1, 1, '#5e3328');
      }
      R(ctx, GX + half - 1, Y + 6, 2, H - 6, '#3a1e16');
      // Giebelfront zum Markt: Klinkerdreieck, Fensterband, Glaseingang
      R(ctx, GX, Y, GW, 14, '#6a342a');
      for (let r = Y; r < Y + 14; r += 3) R(ctx, GX, r, GW, 1, '#5a2c22');
      ctx.fillStyle = '#7a3e32';
      ctx.beginPath();
      ctx.moveTo(GX, Y + 14);
      ctx.lineTo(GX + half, Y);
      ctx.lineTo(GX + GW, Y + 14);
      ctx.fill();
      for (let k = 0; k < 4; k++) R(ctx, GX + 12 + k * ((GW - 30) / 3), Y + 6, 5, 6, '#2a3a44');
      R(ctx, GX + GW - 30, Y + 9, 22, 6, '#c9dde8');
      R(ctx, GX + GW - 20, Y + 9, 2, 6, '#2a2a2a');
      // Glas-Treppenhaus links
      R(ctx, X, Y, 22, H, '#6a3a30');
      R(ctx, X + 3, Y + 2, 16, 22, '#b8d4e4');
      for (let r = Y + 2; r < Y + 24; r += 5) R(ctx, X + 3, r, 16, 1, '#5a6a74');
      R(ctx, X + 10, Y + 2, 1, 22, '#5a6a74');
      R(ctx, X, Y + 24, 22, H - 24, '#5a3026');
      for (let r = Y + 26; r < Y + H; r += 4) R(ctx, X, r, 22, 1, '#4a241c');
      break;
    }
    case 'kino': {
      roof(0, H - 24, '#6a6a70');
      const fy = Y + H - 24;
      R(ctx, X, fy, W, 24, '#43275e');
      R(ctx, X, fy, W, 2, '#2a1a12');
      R(ctx, X + 8, fy + 4, W - 16, 7, '#1a1024');
      for (let k = X + 9; k < X + W - 9; k += 3) R(ctx, k, fy + 5, 1, 1, '#ffe28a');
      for (let k = X + 9; k < X + W - 9; k += 3) R(ctx, k, fy + 9, 1, 1, '#ffe28a');
      R(ctx, X + W / 2 - 8, fy + 13, 16, 11, '#1a1024');
      R(ctx, X + W / 2 - 7, fy + 14, 14, 10, '#6a4a8a');
      break;
    }
    case 'bank': {
      // V-Bank: heller Klinkerbau, Glasfront, blaues Schild
      if (b.door && b.door.x === b.x + b.w - 1) {
        // Eingang nach Osten: Fassade als Streifen rechts
        const FW = 24;
        const fx = X + W - FW;
        roof(0, H, '#5a5f66');
        R(ctx, X + 4, Y + H / 2 - 1, W - FW - 8, 2, '#73787f');
        R(ctx, fx, Y, FW, H, '#d8cbb3');
        for (let k = 0; k < FW; k += 4) R(ctx, fx + k, Y, 1, H, '#c4b69c');
        R(ctx, fx + FW - 10, Y + 4, 8, H - 8, '#1d3f8f');
        ctx.save();
        ctx.translate(fx + FW - 6, Y + H / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 7px -apple-system, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('V-BANK', 0, 0.5);
        ctx.restore();
        R(ctx, fx + FW - 9, Y + 6, 6, 10, '#f08a24');
        const dy = (b.door.y - b.y) * 16;
        for (let k = Y + 6; k < Y + H - 6; k += 14) if (Math.abs(k - (Y + dy)) > 14) R(ctx, fx + 3, k, 9, 10, '#9ec9e6');
        R(ctx, fx + 1, Y + dy + 1, 13, 14, '#6c8aa8');
        R(ctx, fx + 2, Y + dy + 2, 12, 12, '#b9dcf2');
        R(ctx, fx + 2, Y + dy + 8, 12, 1, '#6c8aa8');
        break;
      }
      roof(0, H - 26, '#5a5f66');
      const fy = Y + H - 26;
      R(ctx, X, fy, W, 26, '#d8cbb3');
      for (let k = 0; k < 26; k += 4) R(ctx, X, fy + k, W, 1, '#c4b69c');
      R(ctx, X + 4, fy + 3, W - 8, 8, '#1d3f8f');
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 7px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('V-BANK', X + W / 2, fy + 7.5);
      R(ctx, X + W - 22, fy + 4, 14, 6, '#f08a24');
      for (let k = X + 6; k < X + W - 6; k += 14) R(ctx, k, fy + 13, 10, 9, '#9ec9e6');
      const d = b.door ? (b.door.x - b.x) * 16 : W / 2 - 8;
      R(ctx, X + d + 1, fy + 12, 14, 14, '#6c8aa8');
      R(ctx, X + d + 2, fy + 13, 12, 13, '#b9dcf2');
      R(ctx, X + d + 7, fy + 13, 1, 13, '#6c8aa8');
      break;
    }
    case 'friseur': {
      // Friseur Buenos Haires: weiß verputztes Obergeschoss als Dach, Front zur Straße (Osten) aus rotbraunem Klinker
      // mit Rundbogen-Schaufenster, dunklem Schild mit goldener Schrift und rot-weiß-blauer Friseurstange
      const FW = 24;
      const fx = X + W - FW;
      roof(0, H, '#8a5a4a');
      R(ctx, X + 4, Y + H / 2 - 1, W - FW - 8, 2, '#a06e5c');
      R(ctx, fx, Y, FW, H, '#7a3f34');
      for (let k = 0; k < H; k += 4) {
        R(ctx, fx, Y + k + 3, FW, 1, '#5e2f27');
        R(ctx, fx + ((k / 4) % 2 ? 3 : 9), Y + k, 1, 3, '#5e2f27');
        R(ctx, fx + ((k / 4) % 2 ? 15 : 21), Y + k, 1, 3, '#5e2f27');
      }
      const dy = b.door ? (b.door.y - b.y) * 16 : H / 2 - 8;
      // Rundbogenfenster über und unter der Tür
      for (const wy of [Y + 6, Y + dy + 22]) {
        if (wy + 20 > Y + H - 2) continue;
        R(ctx, fx + 6, wy + 4, 14, 16, '#4a2a1e');
        R(ctx, fx + 8, wy + 6, 10, 13, '#cfe3ea');
        R(ctx, fx + 8, wy + 6, 10, 2, '#fff6d8');
        R(ctx, fx + 10, wy + 2, 6, 3, '#4a2a1e');
        R(ctx, fx + 11, wy + 14, 3, 4, '#3f8f4a');
      }
      // Holztür im Bogen
      R(ctx, fx + 8, Y + dy, 12, 16, '#3a1c12');
      R(ctx, fx + 9, Y + dy + 1, 10, 14, '#6b3a22');
      R(ctx, fx + 11, Y + dy + 3, 6, 6, '#bcd4dc');
      // Schild: dunkles Brett mit Goldrand und goldener Schere
      R(ctx, fx - 4, Y + dy - 12, 10, 10, '#2a1a12');
      R(ctx, fx - 4, Y + dy - 12, 10, 1, '#c9a23a');
      R(ctx, fx - 4, Y + dy - 3, 10, 1, '#c9a23a');
      R(ctx, fx - 2, Y + dy - 10, 2, 2, '#e0b84a');
      R(ctx, fx + 2, Y + dy - 10, 2, 2, '#e0b84a');
      R(ctx, fx, Y + dy - 8, 2, 4, '#e0b84a');
      // Friseurstange neben der Tür
      R(ctx, fx + FW - 3, Y + dy - 2, 3, 18, '#ffffff');
      for (let k = 0; k < 18; k += 6) {
        R(ctx, fx + FW - 3, Y + dy - 2 + k, 3, 2, '#c8102e');
        R(ctx, fx + FW - 3, Y + dy + k, 3, 2, '#1f3a8a');
      }
      break;
    }
    case 'eisdiele': {
      // Eisdiele, Eingang zur Straße (Osten): Pastellfront, gestreifte Markise, Waffel-Schild
      const FW = 24;
      const fx = X + W - FW;
      roof(0, H, '#8a6f78');
      R(ctx, X + 4, Y + H / 2 - 1, W - FW - 8, 2, '#9e8790');
      R(ctx, fx, Y, FW, H, '#f6d6e0');
      for (let k = 0; k < H; k += 8) R(ctx, fx, Y + k, 7, 4, '#7fd1c1');
      for (let k = 4; k < H; k += 8) R(ctx, fx, Y + k, 7, 4, '#ffffff');
      const dy = b.door ? (b.door.y - b.y) * 16 : H / 2 - 8;
      for (let k = Y + 6; k < Y + H - 6; k += 16) if (Math.abs(k - (Y + dy)) > 14) {
        R(ctx, fx + 10, k, 10, 10, '#bfe8f2');
        R(ctx, fx + 10, k + 8, 10, 2, '#e9a3b8');
      }
      R(ctx, fx + 9, Y + dy + 1, 13, 14, '#c77f95');
      R(ctx, fx + 10, Y + dy + 2, 11, 13, '#ffe9f0');
      // Waffel mit drei Kugeln als Schild
      const sx0 = fx - 10;
      const sy0 = Y + 4;
      ctx.fillStyle = '#d9a35a';
      ctx.beginPath();
      ctx.moveTo(sx0, sy0 + 10);
      ctx.lineTo(sx0 + 8, sy0 + 10);
      ctx.lineTo(sx0 + 4, sy0 + 20);
      ctx.fill();
      R(ctx, sx0, sy0 + 6, 8, 5, '#f28aa0');
      R(ctx, sx0 + 1, sy0 + 2, 6, 5, '#6b3e26');
      R(ctx, sx0 + 2, sy0 - 1, 4, 4, '#f6e7b4');
      break;
    }
    case 'fischbude': {
      R(ctx, X, Y, W, 16, '#f4f1ea');
      for (let k = 0; k < W; k += 6) R(ctx, X + k, Y, 3, 16, '#1f5fae');
      for (let k = 0; k < W; k += 6) {
        ctx.fillStyle = '#1f5fae';
        ctx.beginPath();
        ctx.moveTo(X + k, Y + 16);
        ctx.lineTo(X + k + 6, Y + 16);
        ctx.lineTo(X + k + 3, Y + 19);
        ctx.fill();
      }
      R(ctx, X, Y + 19, W, 13, '#8a5a32');
      R(ctx, X, Y + 19, W, 3, '#d9d4c8');
      for (let k = 4; k < W - 4; k += 8) {
        R(ctx, X + k, Y + 23, 6, 3, '#c0c8cc');
        R(ctx, X + k + 1, Y + 24, 4, 1, '#e7a35b');
      }
      break;
    }
    case 'bude': {
      // Jahrmarktsbude: gestreiftes Dach, Tresen, Dosen oder Scheiben dahinter. Tür oben: Bude schaut nach Norden
      const north = !!b.door && b.door.y === b.y;
      ctx.save();
      if (north) {
        ctx.translate(0, 2 * Y + H);
        ctx.scale(1, -1);
      }
      const dosen = b.game === 'dosen';
      const c1 = dosen ? '#c8102e' : '#1d6f42';
      R(ctx, X, Y, W, 16, '#f4f1ea');
      for (let k = 0; k < W; k += 8) R(ctx, X + k, Y, 4, 16, c1);
      for (let k = 0; k < W; k += 8) {
        ctx.fillStyle = (k / 8) % 2 ? '#f4f1ea' : c1;
        ctx.beginPath();
        ctx.moveTo(X + k, Y + 16);
        ctx.lineTo(X + k + 8, Y + 16);
        ctx.lineTo(X + k + 4, Y + 20);
        ctx.fill();
      }
      R(ctx, X, Y + 20, W, 12, '#3a2416');
      // Ware im Dunkeln der Bude
      if (dosen) {
        const cols = ['#c8102e', '#ffd23f', '#4dabf7'];
        for (let i = 0; i < 6; i++) {
          const row = i < 3 ? 0 : i < 5 ? 1 : 2;
          const idx = i < 3 ? i : i < 5 ? i - 3 : 0;
          R(ctx, X + W / 2 - 9 + idx * 6 + row * 3, Y + 25 - row * 4, 5, 4, cols[i % 3]);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const cx = X + 7 + i * ((W - 14) / 3);
          R(ctx, cx - 3, Y + 21, 6, 6, '#f4f1ea');
          R(ctx, cx - 2, Y + 22, 4, 4, '#c8102e');
          R(ctx, cx - 1, Y + 23, 2, 2, '#f4f1ea');
        }
      }
      R(ctx, X, Y + 28, W, 4, '#c99a5a');
      R(ctx, X, Y + 28, W, 1, '#e0b878');
      ctx.restore();
      break;
    }
    case 'pommesbude': {
      // Imbisswagen: rot-weiße Markise, gelbe Front, Pommestüten
      R(ctx, X, Y, W, 16, '#f4f1ea');
      for (let k = 0; k < W; k += 6) R(ctx, X + k, Y, 3, 16, '#c8102e');
      for (let k = 0; k < W; k += 6) {
        ctx.fillStyle = '#c8102e';
        ctx.beginPath();
        ctx.moveTo(X + k, Y + 16);
        ctx.lineTo(X + k + 6, Y + 16);
        ctx.lineTo(X + k + 3, Y + 19);
        ctx.fill();
      }
      R(ctx, X, Y + 19, W, 13, '#f2c14e');
      R(ctx, X, Y + 19, W, 3, '#d9d4c8');
      for (let k = 5; k < W - 6; k += 10) {
        R(ctx, X + k, Y + 23, 6, 6, '#c8102e');
        R(ctx, X + k + 1, Y + 21, 1, 3, '#ffe08a');
        R(ctx, X + k + 3, Y + 20, 1, 4, '#ffe08a');
        R(ctx, X + k + 1, Y + 25, 4, 1, '#ffffff');
      }
      break;
    }
    case 'buehne': {
      // kleine Bühne: Holzboden, Traverse hinten (Osten), Boxen an den Ecken; die Band zeichnet render.ts
      R(ctx, X, Y, W, H, '#3a2a1e');
      for (let k = 0; k < H; k += 6) R(ctx, X, Y + k, W, 1, '#2a1e14');
      R(ctx, X, Y, 3, H, '#1a120c');
      for (let k = 2; k < H; k += 10) R(ctx, X, Y + k, 3, 3, ['#ff5a5a', '#ffd23f', '#4dabf7', '#7ad37a'][(k / 10) % 4 | 0]);
      R(ctx, X + W - 6, Y, 6, H, '#9aa1a8');
      for (let k = 0; k < H; k += 6) R(ctx, X + W - 6, Y + k, 6, 1, '#5b636b');
      for (const yy of [Y + 1, Y + H - 9]) {
        R(ctx, X + W - 14, yy, 8, 8, '#111');
        R(ctx, X + W - 12, yy + 2, 4, 4, '#444');
      }
      break;
    }
  }
}

export function paintStadt(map: GameMap): HTMLCanvasElement {
  const T = 16;
  const [c, ctx] = canvas(map.w * T, map.h * T);
  const t = map.tiles;
  const isFacade = (x: number, y: number) => {
    const below = t[y + 1]?.[x];
    return t[y][x] === 'H' && below !== undefined && below !== 'H' && below !== 'S' && below !== 'F';
  };
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const ch = t[y][x];
      const X = x * T;
      const Y = y * T;
      if (ch === 'H') {
        if (isFacade(x, y)) facadeTile(ctx, x, y, X, Y);
        else roofTile(ctx, t, x, y, X, Y);
        continue;
      }
      // Untergrund: Bäume, Tische und Brunnen stehen auf dem Belag der Umgebung
      let ground = ch;
      if ('TXUMJ'.includes(ch)) {
        const around = [t[y][x - 1], t[y][x + 1], t[y - 1]?.[x], t[y + 1]?.[x]].find((v) => v && walkableChar(v) && v !== 'D');
        ground = around ?? 'g';
      }
      groundBase(ctx, ground, x, y, X, Y);
    }
  // Gebäude und Objekte über den Boden
  for (const b of BUILDINGS) drawBuilding(ctx, b);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const ch = t[y][x];
      const X = x * T;
      const Y = y * T;
      if (ch === 'T') treeTile(ctx, X, Y, hash(x, y, 5));
      else if (ch === 'X') parasol(ctx, X, Y);
      else if (ch === 'M') maypole(ctx, X, Y);
      else if (ch === 'J') flagpole(ctx, X, Y, x);
      else if (ch === 'K') dixi(ctx, X, Y);
      else if (ch === 'C') carTile(ctx, X, Y, hash(x, y, 23));
      else if (ch === 'U' && t[y - 1]?.[x] !== 'U' && t[y][x - 1] !== 'U') fountain(ctx, X, Y);
    }
  // Schatten an Hauswänden auf den Boden
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 1; y < map.h; y++)
    for (let x = 0; x < map.w; x++) if (walkableChar(t[y][x]) && (t[y - 1][x] === 'H' || t[y - 1][x] === 'S')) ctx.fillRect(x * T, y * T, T, 3);
  return c;
}

/* ================================================================== */
/* Innenräume (32 px je Kachel)                                        */
/* ================================================================== */

interface Style {
  floor: string;
  floor2: string;
  wall: string;
  wallTop: string;
  counter: string;
  counterTop: string;
  table: string;
}

const STYLES: Record<string, Style> = {
  brasserie: { floor: '#7a4a28', floor2: '#6a3e20', wall: '#efe3c8', wallTop: '#3a2416', counter: '#9a5b2e', counterTop: '#c98a4b', table: '#5a3418' },
  zorbas: { floor: '#e9e4d8', floor2: '#d9d2c2', wall: '#f7f5ef', wallTop: '#1d4f8f', counter: '#f4f1ea', counterTop: '#2563a8', table: '#f4f1ea' },
  ratskeller: { floor: '#8e8174', floor2: '#7f7366', wall: '#a1412d', wallTop: '#4a1d16', counter: '#4a2a18', counterTop: '#7a4a28', table: '#5a3418' },
  saal: { floor: '#a8794a', floor2: '#946a40', wall: '#f2efe8', wallTop: '#3a2a1e', counter: '#5a3418', counterTop: '#8a5a32', table: '#ffffff' },
  friseur: { floor: '#7a4a2a', floor2: '#5e3820', wall: '#c9b6a0', wallTop: '#2e2018', counter: '#3a2416', counterTop: '#6b4026', table: '#3a2416' },
  kino: { floor: '#5a1a24', floor2: '#4a141d', wall: '#2a2a33', wallTop: '#121218', counter: '#2a2a33', counterTop: '#c9a23a', table: '#2a2a33' },
  zelt: { floor: '#8d8f91', floor2: '#818385', wall: '#f7f7f5', wallTop: '#c9ced4', counter: '#b3262d', counterTop: '#9a6a3a', table: '#f4f4f2' },
};

function stainedGlass(ctx: Ctx, X: number, Y: number, x: number) {
  const cols = ['#e2a72e', '#d9482b', '#3f8f4a', '#f2d16b', '#c97a2a', '#7fb3a8'];
  R(ctx, X, Y, 32, 32, '#2b3a2a');
  for (let gy = 0; gy < 4; gy++)
    for (let gx = 0; gx < 4; gx++) {
      const c = cols[Math.floor(hash(x * 4 + gx, gy, 31) * cols.length)];
      R(ctx, X + gx * 8 + 1, Y + gy * 8 + 1, 7, 7, c);
      R(ctx, X + gx * 8 + 2, Y + gy * 8 + 2, 2, 2, shade(c, 0.35));
    }
  R(ctx, X, Y + 30, 32, 2, '#4a7a3a');
}

/** Friseur-Wand: oben heller Backstein, unten dunkle Holzvertäfelung, dazwischen eine Hängelampe. */
function friseurWall(ctx: Ctx, X: number, Y: number) {
  R(ctx, X, Y, 32, 12, '#c9b6a0');
  for (let r = 0; r < 12; r += 4) {
    R(ctx, X, Y + r + 3, 32, 1, '#a8927c');
    for (let k = (r / 4) % 2 ? 0 : 5; k < 32; k += 10) R(ctx, X + k, Y + r, 1, 3, '#a8927c');
  }
  R(ctx, X, Y + 12, 32, 20, '#5a3418');
  for (let k = 0; k < 32; k += 6) R(ctx, X + k, Y + 12, 1, 20, '#4a2a12');
  R(ctx, X, Y + 12, 32, 2, '#7a4a28');
  R(ctx, X + 15, Y, 2, 4, '#1a1a1a');
  R(ctx, X + 12, Y + 4, 8, 3, '#2a2a2a');
  R(ctx, X + 13, Y + 7, 6, 1, '#ffe9a8');
}

function interiorTile(ctx: Ctx, map: GameMap, s: Style, ch: string, x: number, y: number) {
  const X = x * 32;
  const Y = y * 32;
  const n = (k: number) => hash(x * 32 + k, y * 32 + k * 3, 41);
  const floor = () => {
    if (map.style === 'kino') {
      // roter Kinoteppich mit Muster
      R(ctx, X, Y, 32, 32, s.floor);
      if ((x + y) % 2 === 0) R(ctx, X + 14, Y + 14, 4, 4, s.floor2);
      return;
    }
    if (map.style === 'zorbas') {
      R(ctx, X, Y, 32, 32, (x + y) % 2 ? s.floor : s.floor2);
      R(ctx, X, Y, 32, 1, '#c9c0ad');
      R(ctx, X, Y, 1, 32, '#c9c0ad');
      return;
    }
    if (map.style === 'ratskeller') {
      R(ctx, X, Y, 32, 32, s.floor);
      R(ctx, X + (y % 2) * 16, Y, 1, 32, s.floor2);
      R(ctx, X + 16 - (y % 2) * 16 + 15, Y, 1, 32, s.floor2);
      R(ctx, X, Y + 31, 32, 1, s.floor2);
      for (let k = 0; k < 6; k++) R(ctx, X + Math.floor(n(k) * 31), Y + Math.floor(n(k + 6) * 31), 2, 1, shade(s.floor, 0.1));
      return;
    }
    if (map.style === 'zelt') {
      // grauer Hallenboden aus Platten
      R(ctx, X, Y, 32, 32, s.floor);
      R(ctx, X, Y + 31, 32, 1, s.floor2);
      R(ctx, X + 31, Y, 1, 32, s.floor2);
      for (let k = 0; k < 5; k++) R(ctx, X + Math.floor(n(k) * 30), Y + Math.floor(n(k + 5) * 30), 2, 1, shade(s.floor, 0.08));
      return;
    }
    // Holzdielen
    R(ctx, X, Y, 32, 32, s.floor);
    for (let k = 0; k < 4; k++) {
      R(ctx, X, Y + k * 8 + 7, 32, 1, s.floor2);
      const off = Math.floor(hash(x, y * 4 + k, 43) * 32);
      R(ctx, X + off, Y + k * 8, 1, 7, s.floor2);
      R(ctx, X + ((off + 13) % 32), Y + k * 8 + 2, 3, 1, shade(s.floor, 0.08));
    }
  };
  switch (ch) {
    case ' ':
      // außerhalb des Gebäudes
      R(ctx, X, Y, 32, 32, '#0d0a08');
      return;
    case 'j': {
      // DJ-Pult, schräg gestellt, mit zwei Plattentellern
      floor();
      ctx.save();
      ctx.translate(X + 16, Y + 16);
      ctx.rotate(-Math.PI / 4);
      R(ctx, -14, -11, 28, 22, '#1b1b1f');
      R(ctx, -14, -11, 28, 3, '#3a3a42');
      for (const dx of [-7, 7]) {
        ctx.fillStyle = '#0a0a0a';
        ctx.beginPath();
        ctx.arc(dx, 1, 6, 0, Math.PI * 2);
        ctx.fill();
        R(ctx, dx - 1, 0, 2, 2, '#e64980');
      }
      R(ctx, -2, -6, 4, 12, '#4dabf7');
      ctx.restore();
      break;
    }
    case '#': {
      if (map.style === 'brasserie' && y === 0) stainedGlass(ctx, X, Y, x);
      else if (map.style === 'zelt') {
        R(ctx, X, Y, 32, 32, '#eef0f2');
        R(ctx, X, Y, 32, 3, '#ffffff');
        R(ctx, X + 15, Y, 2, 32, '#d3d8dd');
        R(ctx, X, Y + 30, 32, 2, '#c9ced4');
      } else {
        R(ctx, X, Y, 32, 32, s.wallTop);
        R(ctx, X, Y, 32, 2, shade(s.wallTop, 0.2));
      }
      return;
    }
    case 'M': {
      // Friseur: Holzwand mit großem runden Spiegel im Holzrahmen
      friseurWall(ctx, X, Y);
      ctx.fillStyle = '#5a3418';
      ctx.beginPath();
      ctx.ellipse(X + 16, Y + 17, 12, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8e6ec';
      ctx.beginPath();
      ctx.ellipse(X + 16, Y + 17, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      R(ctx, X + 11, Y + 10, 3, 8, '#f4fafc');
      return;
    }
    case 'N':
      // schwarzes Waschbecken auf Holzkonsole
      floor();
      R(ctx, X + 1, Y, 30, 20, '#4a2a16');
      R(ctx, X + 1, Y, 30, 3, '#6b4026');
      R(ctx, X + 7, Y + 4, 18, 11, '#111114');
      R(ctx, X + 9, Y + 6, 14, 6, '#2a2a30');
      R(ctx, X + 15, Y + 2, 2, 4, '#c9ced4');
      R(ctx, X + 3, Y + 4, 3, 7, '#f4f4f2');
      R(ctx, X + 26, Y + 5, 3, 6, '#e0b84a');
      return;
    case 'F':
      // Friseurstuhl aus braunem Leder auf Chromfuß
      floor();
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.ellipse(X + 16, Y + 27, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      R(ctx, X + 15, Y + 21, 2, 6, '#c9ced4');
      R(ctx, X + 7, Y + 10, 18, 12, '#5a2a18');
      R(ctx, X + 9, Y + 4, 14, 8, '#6b3420');
      R(ctx, X + 10, Y + 5, 12, 2, '#8a4a2a');
      R(ctx, X + 5, Y + 11, 3, 8, '#3a1a10');
      R(ctx, X + 24, Y + 11, 3, 8, '#3a1a10');
      for (let k = 0; k < 3; k++) R(ctx, X + 11 + k * 4, Y + 14, 1, 1, '#2a1008');
      return;
    case 'w':
    case 'R':
    case 'K':
    case 'G': {
      // Wandfläche
      if (map.style === 'friseur') {
        friseurWall(ctx, X, Y);
        if (ch === 'R') {
          // Regal mit Pflegeprodukten
          R(ctx, X + 2, Y + 6, 28, 24, '#4a2a16');
          for (const sy of [8, 16, 24]) {
            R(ctx, X + 2, Y + sy + 5, 28, 2, '#6b4026');
            for (let k = 0; k < 6; k++) R(ctx, X + 4 + k * 4, Y + sy, 3, 5, ['#2f8f4a', '#c8102e', '#2453c8', '#e0b84a', '#f4f4f2', '#7a5a3a'][(k + sy) % 6]);
          }
        }
        return;
      }
      if (map.style === 'ratskeller') {
        R(ctx, X, Y, 32, 32, s.wall);
        for (let r = 0; r < 32; r += 6) {
          R(ctx, X, Y + r + 5, 32, 1, '#7e2f21');
          for (let k = (r / 6) % 2 ? 0 : 6; k < 32; k += 12) R(ctx, X + k, Y + r, 1, 5, '#7e2f21');
        }
      } else if (map.style === 'zelt') {
        // weiße Zeltplane mit rot-weißen Stoffbögen und Lichterkette
        R(ctx, X, Y, 32, 32, '#f7f7f5');
        R(ctx, X + 15, Y, 2, 32, '#e3e6ea');
        for (const [col, dy] of [['#c8102e', 0], ['#ffffff', 5], ['#c8102e', 9]] as const) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(X, Y + 2 + dy);
          ctx.quadraticCurveTo(X + 16, Y + 22 + dy, X + 32, Y + 2 + dy);
          ctx.lineTo(X + 32, Y + 6 + dy);
          ctx.quadraticCurveTo(X + 16, Y + 26 + dy - 4, X, Y + 6 + dy);
          ctx.fill();
        }
        R(ctx, X, Y, 2, 10, '#c8102e');
        R(ctx, X + 30, Y, 2, 10, '#c8102e');
        for (let k = 3; k < 32; k += 7) {
          R(ctx, X + k, Y + 3 + Math.round(Math.sin(k / 5) * 2), 2, 2, '#ffe9a8');
        }
      } else if (map.style === 'saal') {
        // weiße Wand mit Rundbogenfenstern und Laternen
        R(ctx, X, Y, 32, 32, s.wall);
        R(ctx, X, Y, 32, 4, '#4a3426');
        if (x % 3 === 1) {
          R(ctx, X + 8, Y + 10, 16, 20, '#7a5a3a');
          ctx.fillStyle = '#7a5a3a';
          ctx.beginPath();
          ctx.arc(X + 16, Y + 10, 8, Math.PI, 0);
          ctx.fill();
          R(ctx, X + 10, Y + 10, 12, 18, '#cfe3ef');
          ctx.fillStyle = '#cfe3ef';
          ctx.beginPath();
          ctx.arc(X + 16, Y + 10, 6, Math.PI, 0);
          ctx.fill();
          R(ctx, X + 15, Y + 4, 2, 24, '#7a5a3a');
          R(ctx, X + 10, Y + 18, 12, 1, '#7a5a3a');
        } else if (x % 3 === 2) {
          R(ctx, X + 14, Y + 4, 4, 6, '#2a2a2a');
          R(ctx, X + 12, Y + 10, 8, 8, '#ffe8a8');
          R(ctx, X + 12, Y + 10, 8, 1, '#2a2a2a');
        }
      } else if (map.style === 'zorbas') {
        R(ctx, X, Y, 32, 32, s.wall);
        R(ctx, X, Y + 20, 32, 12, '#2563a8');
        for (let k = 0; k < 32; k += 8) {
          R(ctx, X + k, Y + 22, 6, 1, '#f7f5ef');
          R(ctx, X + k, Y + 22, 1, 4, '#f7f5ef');
          R(ctx, X + k + 5, Y + 22, 1, 6, '#f7f5ef');
        }
      } else {
        R(ctx, X, Y, 32, 32, s.wall);
        R(ctx, X, Y + 16, 32, 16, '#6b3a1e');
        R(ctx, X, Y + 16, 32, 2, '#d4a73a');
        for (let k = 2; k < 32; k += 10) R(ctx, X + k, Y + 20, 7, 9, '#5a3018');
      }
      R(ctx, X, Y + 30, 32, 2, 'rgba(0,0,0,0.25)');
      if (ch === 'R') {
        // Regal mit Flaschen
        R(ctx, X + 1, Y + 2, 30, 28, '#4a2a16');
        const bottle = ['#2f6b3a', '#7a2a1a', '#c9a24a', '#e8e8e8', '#3a5a8a', '#a65a2a', '#d4a73a'];
        for (const sy of [4, 16]) {
          R(ctx, X + 1, Y + sy + 10, 30, 2, '#d4a73a');
          for (let k = 0; k < 6; k++) {
            const bc = bottle[Math.floor(hash(x * 6 + k, sy, 47) * bottle.length)];
            R(ctx, X + 2 + k * 5, Y + sy + 3, 3, 7, bc);
            R(ctx, X + 3 + k * 5, Y + sy, 1, 3, bc);
            R(ctx, X + 2 + k * 5, Y + sy + 4, 1, 3, shade(bc, 0.4));
          }
        }
      } else if (ch === 'K') {
        R(ctx, X + 5, Y + 4, 22, 28, '#5a3a22');
        R(ctx, X + 7, Y + 6, 18, 26, '#8a5a32');
        R(ctx, X + 10, Y + 9, 12, 7, '#f4f1ea');
        R(ctx, X + 12, Y + 11, 2, 3, '#1d4f8f');
        R(ctx, X + 18, Y + 11, 2, 3, '#c8102e');
        R(ctx, X + 22, Y + 20, 2, 3, '#d4a73a');
      } else if (ch === 'G') {
        R(ctx, X + 4, Y + 4, 24, 28, '#9aa3a8');
        R(ctx, X + 6, Y + 6, 20, 24, '#3a3a3a');
        R(ctx, X + 8, Y + 8, 16, 20, '#e07b2a');
        R(ctx, X + 12, Y + 8, 8, 22, '#8a4a22');
        for (let k = 10; k < 28; k += 3) R(ctx, X + 11, Y + k, 10, 1, '#5a2a12');
        R(ctx, X + 15, Y + 2, 2, 30, '#ccc');
      }
      return;
    }
    default:
      floor();
  }
  switch (ch) {
    case '_':
      R(ctx, X, Y, 32, 32, 'rgba(0,0,0,0.18)');
      break;
    case 'E':
      if (map.style === 'zelt') {
        // offener Zelteingang: Tageslicht fällt herein
        R(ctx, X, Y, 32, 32, 'rgba(255,236,170,0.35)');
        R(ctx, X, y <= 1 ? Y : Y + 28, 32, 4, 'rgba(255,236,170,0.5)');
        break;
      }
      R(ctx, X + 2, Y + 8, 28, 20, '#5a2a1a');
      R(ctx, X + 4, Y + 10, 24, 16, '#8a3a22');
      R(ctx, X, Y + 28, 32, 4, '#2a1a12');
      break;
    case 'B': {
      R(ctx, X, Y + 6, 32, 26, s.counter);
      R(ctx, X, Y, 32, 8, s.counterTop);
      R(ctx, X, Y + 1, 32, 1, shade(s.counterTop, 0.3));
      if (map.style === 'brasserie') {
        // ovale Theke: polierte Holzplatte, Messingstange zur Gästeseite, runde Ecken
        floor();
        const open = (dx: number, dy: number) => walkableChar(map.tiles[y + dy]?.[x + dx]);
        const up = open(0, -1), dn = open(0, 1), lf = open(-1, 0), rt = open(1, 0);
        const rr = (a: boolean, b: boolean) => (a && b ? 14 : 0);
        ctx.fillStyle = '#5a2e16';
        ctx.beginPath();
        ctx.roundRect(X, Y, 32, 32, [rr(up, lf), rr(up, rt), rr(dn, rt), rr(dn, lf)]);
        ctx.fill();
        ctx.fillStyle = '#8a4a22';
        ctx.beginPath();
        ctx.roundRect(X + (lf ? 3 : 0), Y + (up ? 3 : 0), 32 - (lf ? 3 : 0) - (rt ? 3 : 0), 32 - (up ? 3 : 0) - (dn ? 3 : 0), [rr(up, lf), rr(up, rt), rr(dn, rt), rr(dn, lf)]);
        ctx.fill();
        R(ctx, X + 6, Y + 6, 10, 2, 'rgba(255,220,170,0.35)');
        ctx.strokeStyle = '#e9c46a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(X + 1, Y + 1, 30, 30, [rr(up, lf), rr(up, rt), rr(dn, rt), rr(dn, lf)]);
        ctx.stroke();
        // innen wieder Theke ohne Stange
        if (!up) R(ctx, X + 2, Y, 28, 3, '#8a4a22');
        if (!dn) R(ctx, X + 2, Y + 29, 28, 3, '#8a4a22');
        if (!lf) R(ctx, X, Y + 2, 3, 28, '#8a4a22');
        if (!rt) R(ctx, X + 29, Y + 2, 3, 28, '#8a4a22');
        if ((x + y) % 2 === 0) {
          R(ctx, X + 13, Y + 12, 6, 8, '#c0c4c8');
          R(ctx, X + 14, Y + 10, 4, 3, '#e6e8ea');
        }
        break;
      }
      if (map.style === 'zelt') {
        // Holztheke mit roter Front
        const row = map.tiles[y][x - 1] === 'B' || map.tiles[y][x + 1] === 'B';
        if (row) {
          const front = map.tiles[y + 1]?.[x] === '.' || map.tiles[y + 1]?.[x] === 'o';
          R(ctx, X, Y, 32, 32, s.counterTop);
          R(ctx, X, Y + 1, 32, 1, shade(s.counterTop, 0.3));
          R(ctx, X, front ? Y + 12 : Y, 32, 20, s.counter);
          R(ctx, X, front ? Y + 12 : Y, 32, 2, shade(s.counter, 0.25));
          for (let k = 3; k < 32; k += 8) R(ctx, X + k, (front ? Y + 16 : Y + 4), 5, 12, shade(s.counter, -0.18));
          if (x % 2) {
            R(ctx, X + 12, Y + (front ? 2 : 22), 6, 3, '#c0c4c8');
            R(ctx, X + 14, Y + (front ? 0 : 20), 2, 5, '#e6e8ea');
          }
        } else {
          const right = map.tiles[y][x + 1] === '.' || map.tiles[y][x + 1] === 'o';
          R(ctx, X, Y, 32, 32, s.counterTop);
          R(ctx, right ? X + 14 : X, Y, 18, 32, s.counter);
          R(ctx, right ? X + 14 : X + 16, Y, 2, 32, shade(s.counter, 0.25));
          for (let k = 3; k < 32; k += 8) R(ctx, right ? X + 20 : X + 4, Y + k, 8, 5, shade(s.counter, -0.18));
          if (y % 2) {
            R(ctx, right ? X + 4 : X + 22, Y + 12, 6, 3, '#c0c4c8');
            R(ctx, right ? X + 6 : X + 24, Y + 8, 2, 6, '#e6e8ea');
          }
        }
        break;
      }
      for (let k = 4; k < 32; k += 9) R(ctx, X + k, Y + 12, 6, 14, shade(s.counter, -0.15));
      if (map.style !== 'zorbas') R(ctx, X, Y + 27, 32, 2, '#d4a73a'); // Messingstange
      if (map.style === 'zorbas') for (let k = 0; k < 32; k += 8) R(ctx, X + k, Y + 14, 4, 4, '#2563a8');
      if ((x * 7) % 3 === 0 && map.style !== 'zorbas') {
        // Zapfhahn
        R(ctx, X + 12, Y - 8, 3, 10, '#d4a73a');
        R(ctx, X + 10, Y - 10, 7, 3, '#e9c46a');
      }
      break;
    }
    case 'T': {
      if (map.style === 'saal') {
        // lange Festtafel mit weißer Decke, Servietten und Blumen
        R(ctx, X, Y + 3, 32, 26, '#ffffff');
        R(ctx, X, Y + 27, 32, 2, '#d9dde2');
        R(ctx, X, Y + 3, 32, 1, '#e9ecef');
        R(ctx, X + 4, Y + 6, 6, 6, x % 2 ? '#c8102e' : '#1d4f8f');
        R(ctx, X + 20, Y + 18, 6, 6, x % 2 ? '#1d4f8f' : '#c8102e');
        R(ctx, X + 13, Y + 8, 3, 3, '#c0c4c8');
        R(ctx, X + 6, Y + 20, 3, 3, '#c0c4c8');
        if (x % 4 === 0) {
          R(ctx, X + 22, Y + 8, 6, 6, '#e63946');
          R(ctx, X + 24, Y + 6, 3, 3, '#ffd23f');
          R(ctx, X + 23, Y + 13, 4, 2, '#2f7a34');
        }
        break;
      }
      const tN = (dx: number, dy: number) => map.tiles[y + dy]?.[x + dx] === 'T';
      if (map.style === 'brasserie' && (tN(0, -1) || tN(0, 1) || tN(-1, 0) || tN(1, 0))) {
        // eckiger Holztisch (aus mehreren Feldern)
        floor();
        const up = map.tiles[y - 1]?.[x] === 'T', dn = map.tiles[y + 1]?.[x] === 'T';
        const lf = map.tiles[y][x - 1] === 'T', rt = map.tiles[y][x + 1] === 'T';
        const x0 = lf ? 0 : 4, x1 = rt ? 32 : 28, y0 = up ? 0 : 4, y1 = dn ? 32 : 28;
        R(ctx, X + x0 + 2, Y + y0 + 3, x1 - x0, y1 - y0, 'rgba(0,0,0,0.25)');
        R(ctx, X + x0, Y + y0, x1 - x0, y1 - y0, '#3a2010');
        const i0 = lf ? 0 : 2, i1 = rt ? 0 : 2, j0 = up ? 0 : 2, j1 = dn ? 0 : 2;
        R(ctx, X + x0 + i0, Y + y0 + j0, x1 - x0 - i0 - i1, y1 - y0 - j0 - j1, '#a0683a');
        R(ctx, X + x0 + i0, Y + y0 + j0, x1 - x0 - i0 - i1, 1, '#c08850');
        if (hash(x, y, 71) > 0.45) {
          R(ctx, X + 12, Y + 10, 7, 10, '#f2c14e');
          R(ctx, X + 12, Y + 9, 7, 3, '#fffaf0');
        }
        break;
      }
      if (map.style === 'zelt' || map.style === 'ratskeller') {
        // lange Biertische
        R(ctx, X, Y + 4, 32, 24, s.table);
        R(ctx, X, Y + 4, 32, 2, shade(s.table, 0.25));
        R(ctx, X, Y + 26, 32, 2, shade(s.table, -0.3));
        if (hash(x, y, 53) > 0.55) {
          R(ctx, X + 10, Y + 9, 7, 10, '#f2c14e');
          R(ctx, X + 10, Y + 8, 7, 3, '#fffaf0');
          R(ctx, X + 17, Y + 11, 2, 5, '#f2c14e');
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(X + 17, Y + 20, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = map.style === 'zorbas' ? '#2563a8' : s.table;
        ctx.beginPath();
        ctx.arc(X + 16, Y + 15, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = map.style === 'zorbas' ? '#f4f1ea' : shade(s.table, 0.2);
        ctx.beginPath();
        ctx.arc(X + 16, Y + 15, map.style === 'zorbas' ? 9 : 11, 0, Math.PI * 2);
        ctx.fill();
        R(ctx, X + 14, Y + 10, 4, 6, '#f2c14e');
        R(ctx, X + 14, Y + 9, 4, 2, '#fffaf0');
      }
      break;
    }
    case 'b':
      R(ctx, X, Y + 10, 32, 10, '#c99a5a');
      R(ctx, X, Y + 10, 32, 2, '#e0b878');
      R(ctx, X, Y + 19, 32, 2, '#7a5a32');
      break;
    case 'Z':
      // Leinwand
      R(ctx, X, Y, 32, 32, '#121218');
      R(ctx, X, Y + 4, 32, 22, '#dfe6ee');
      R(ctx, X, Y + 26, 32, 3, '#8a1a24');
      break;
    case 'c':
      if (map.style === 'kino') {
        // roter Kinosessel
        floor();
        R(ctx, X + 4, Y + 6, 24, 20, '#2a0d12');
        R(ctx, X + 6, Y + 10, 20, 14, '#b3262d');
        R(ctx, X + 6, Y + 6, 20, 5, '#8a1a24');
        break;
      }
      R(ctx, X + 9, Y + 8, 14, 14, '#4a2a16');
      R(ctx, X + 10, Y + 9, 12, 10, map.style === 'zorbas' ? '#2563a8' : '#7a3a1e');
      R(ctx, X + 9, Y + 4, 14, 5, '#3a2010');
      break;
    case 'P':
      R(ctx, X + 9, Y + 18, 14, 12, '#a65a2a');
      R(ctx, X + 9, Y + 18, 14, 2, '#c97a4a');
      for (const [px, py, r] of [[16, 12, 9], [10, 9, 6], [22, 8, 6], [16, 4, 5]]) {
        ctx.fillStyle = '#2f7a34';
        ctx.beginPath();
        ctx.arc(X + px, Y + py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      R(ctx, X + 12, Y + 6, 3, 3, '#5fb35a');
      break;
    case 'Q': {
      R(ctx, X, Y, 32, 32, '#3a2a1e');
      for (let k = 0; k < 32; k += 8) R(ctx, X, Y + k, 32, 1, '#2a1e14');
      const below = map.tiles[y + 1]?.[x];
      const above = map.tiles[y - 1]?.[x];
      const lamp = ['#ff5a5a', '#ffd23f', '#4dabf7', '#7ad37a'][x % 4];
      if (above && above !== '#' && walkableChar(above)) {
        // Bühne unten: Vorderkante oben
        R(ctx, X, Y, 32, 6, '#1a120c');
        R(ctx, X + 4, Y + 2, 4, 3, lamp);
        R(ctx, X + 20, Y + 2, 4, 3, lamp);
      } else if (below && below !== '#' && walkableChar(below)) {
        R(ctx, X, Y + 26, 32, 6, '#1a120c');
        R(ctx, X + 4, Y + 27, 4, 3, lamp);
      }
      break;
    }
    case 'S': {
      // LED-Wand hinten auf der Bühne
      R(ctx, X, Y, 32, 32, '#111418');
      R(ctx, X + 1, Y + 4, 30, 24, '#1d2a4a');
      const hue = ['#4dabf7', '#7048e8', '#e64980', '#fab005'];
      for (let gy = 0; gy < 3; gy++)
        for (let gx = 0; gx < 4; gx++) R(ctx, X + 3 + gx * 7, Y + 6 + gy * 7, 6, 6, shade(hue[(x + gy) % 4], -0.2 + 0.4 * hash(x * 4 + gx, gy, 61)));
      R(ctx, X, Y + 28, 32, 4, '#2a2e34');
      break;
    }
    case 'A': {
      // Glascontainer der Wurfecke: grüne Tonne mit Einwurfloch, Scherben davor
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(X + 16, Y + 27, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      R(ctx, X + 3, Y + 6, 26, 21, '#2f6b3a');
      R(ctx, X + 3, Y + 6, 26, 3, '#4c9a58');
      R(ctx, X + 9, Y + 10, 14, 5, '#10251a');
      R(ctx, X + 5, Y + 19, 22, 2, '#245530');
      for (let k = 0; k < 4; k++) R(ctx, X + 4 + hash(x, k, 71) * 22, Y + 28 + hash(k, y, 72) * 3, 2, 1, k % 2 ? '#bfe6c9' : '#e8f4ff');
      break;
    }
    case 'o': {
      // Stehtisch mit weißer Husse
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(X + 17, Y + 20, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e9ecef';
      ctx.beginPath();
      ctx.arc(X + 16, Y + 15, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(X + 16, Y + 14, 8, 0, Math.PI * 2);
      ctx.fill();
      R(ctx, X + 15, Y + 12, 2, 2, '#ced4da');
      if (hash(x, y, 59) > 0.4) {
        R(ctx, X + 11, Y + 8, 5, 7, '#f2c14e');
        R(ctx, X + 11, Y + 7, 5, 2, '#fffaf0');
      }
      break;
    }
    case 'k':
      ctx.fillStyle = '#6b3a1e';
      ctx.beginPath();
      ctx.arc(X + 16, Y + 16, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X + 16, Y + 16, 8, 0, Math.PI * 2);
      ctx.stroke();
      R(ctx, X + 15, Y + 15, 3, 3, '#c0c0c0');
      break;
    case 'L': {
      // Treppe: Stufen mit Pfeil
      R(ctx, X, Y, 32, 32, '#6b5a4a');
      for (let k = 0; k < 32; k += 6) {
        R(ctx, X, Y + k, 32, 4, '#8a7864');
        R(ctx, X, Y + k + 4, 32, 2, '#3a2e24');
      }
      R(ctx, X, Y, 2, 32, '#3a2e24');
      R(ctx, X + 30, Y, 2, 32, '#3a2e24');
      if (map.tiles[y][x + 1] !== 'L') {
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        const up = map.id === 'ratskeller';
        ctx.moveTo(X + 16, Y + (up ? 6 : 26));
        ctx.lineTo(X + 8, Y + 16);
        ctx.lineTo(X + 24, Y + 16);
        ctx.fill();
        R(ctx, X + 13, Y + (up ? 16 : 8), 6, 8, '#ffd23f');
      }
      break;
    }
    case 'u': {
      // Aufgang zur Erhöhung: drei Stufen, nach rechts hin tiefer
      for (let k = 0; k < 3; k++) {
        R(ctx, X + k * 11, Y, 11, 32, shade(s.floor, -0.12 + k * 0.06));
        R(ctx, X + k * 11 + 9, Y, 2, 32, '#3a2010');
      }
      R(ctx, X, Y, 2, 32, '#d4a73a');
      break;
    }
    case 'p': {
      // Podest: etwas erhöht, dunkleres Holz mit Stufenkante
      R(ctx, X, Y, 32, 32, shade(s.floor, -0.12));
      for (let k = 0; k < 4; k++) R(ctx, X, Y + k * 8 + 7, 32, 1, shade(s.floor2, -0.15));
      const lo = (dx: number, dy: number) => {
        const c = map.tiles[y + dy]?.[x + dx];
        return c !== undefined && c !== 'p' && c !== 'u' && c !== '#' && c !== 'w' && c !== 'c' && c !== 'T' && c !== 'P';
      };
      if (lo(0, 1)) R(ctx, X, Y + 27, 32, 5, '#3a2010');
      if (lo(1, 0)) R(ctx, X + 27, Y, 5, 32, '#3a2010');
      if (lo(0, -1)) R(ctx, X, Y, 32, 2, '#d4a73a');
      if (lo(-1, 0)) R(ctx, X, Y, 2, 32, '#d4a73a');
      break;
    }
    case 'V':
      if (map.style === 'brasserie') {
        // Zapfsäule mit runder Gläserablage unter der Glaskuppel
        R(ctx, X, Y, 32, 32, 'rgba(0,0,0,0.18)');
        ctx.fillStyle = '#d4a73a';
        ctx.beginPath();
        ctx.arc(x % 2 ? X + 32 : X, Y + 16, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c0c4c8';
        ctx.beginPath();
        ctx.arc(x % 2 ? X + 32 : X, Y + 16, 10, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 4; k++) R(ctx, X + 6 + k * 6, Y + 6 + (k % 2) * 16, 3, 4, '#e8f4ff');
        break;
      }
      if (map.style === 'zelt') {
        // Alu-Traversenturm mit Scheinwerfern
        R(ctx, X + 8, Y + 8, 16, 16, '#9aa1a8');
        R(ctx, X + 10, Y + 10, 12, 12, '#5b636b');
        ctx.strokeStyle = '#d0d5da';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(X + 10, Y + 10);
        ctx.lineTo(X + 22, Y + 22);
        ctx.moveTo(X + 22, Y + 10);
        ctx.lineTo(X + 10, Y + 22);
        ctx.stroke();
        for (const [lx, ly] of [[8, 8], [21, 8], [8, 21], [21, 21]]) {
          R(ctx, X + lx, Y + ly, 3, 3, '#e6e8ea');
        }
        R(ctx, X + 4, Y + 4, 5, 5, '#2a2e34');
        R(ctx, X + 5, Y + 5, 3, 3, '#ffe066');
        R(ctx, X + 23, Y + 23, 5, 5, '#2a2e34');
        R(ctx, X + 24, Y + 24, 3, 3, '#a5d8ff');
        break;
      }
      R(ctx, X + 4, Y + 4, 24, 28, '#8a3626');
      R(ctx, X + 4, Y + 4, 24, 3, '#b5583a');
      for (let r = 8; r < 32; r += 6) R(ctx, X + 4, Y + r, 24, 1, '#6e2a1e');
      break;
  }
}

export function paintInterior(map: GameMap): HTMLCanvasElement {
  const [c, ctx] = canvas(map.w * 32, map.h * 32);
  const s = { ...STYLES[map.style], ...map.colors };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) interiorTile(ctx, map, s, map.tiles[y][x], x, y);
  // Ausgänge: Öffnung in der angrenzenden Außenwand
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      if (map.tiles[y][x] !== 'E') continue;
      if (y === map.h - 2 || map.tiles[y + 1]?.[x] === '#') {
        R(ctx, x * 32, (y + 1) * 32, 32, 32, '#1a120c');
        R(ctx, x * 32 + 2, (y + 1) * 32, 32 - 4, 6, '#ffcf6e');
      } else if (y === 1 || map.tiles[y - 1]?.[x] === '#') {
        R(ctx, x * 32, (y - 1) * 32, 32, 32, '#1a120c');
        R(ctx, x * 32 + 2, y * 32 - 6, 32 - 4, 6, '#ffcf6e');
      }
    }
  return c;
}

export function paintMap(map: GameMap) {
  return map.style === 'stadt' ? paintStadt(map) : paintInterior(map);
}

/* ================================================================== */
/* Figuren (36×60 Pixel, doppelt so fein wie die Stadt)                 */
/* ================================================================== */

export interface Look {
  /** m = Gildebruder, w = Festdame, o = Offizier, s = Spielmann */
  g: 'm' | 'w' | 'o' | 's';
  flower: number;
  hair: number;
  skin: number;
}

export const SKINS = ['#f1c7a3', '#e0ac85', '#b97c55', '#7a4f35'];
export const HAIRS = ['#2a1c14', '#6b4423', '#d4b06a', '#8c8c8c', '#b0442a'];
export const FLOWERS = ['#e63946', '#ffd23f', '#4dabf7', '#ffffff', '#f783ac'];

type Top = 'frack' | 'kostuem' | 'uniform' | 'hemd' | 'jacke' | 'landsknecht' | 'spielmann' | 'robe';
type Hat = 'zylinder' | 'zylinderKlein' | 'schirm' | 'kappe' | 'koch' | 'barett' | 'none';

interface Person {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long';
  hat: Hat;
  hatColor: string;
  flower?: string;
  top: Top;
  coat: string;
  shirt: string;
  legs: string;
  shoes: string;
  rifle?: boolean;
  sabre?: boolean;
  vest?: string;
  apron?: string;
  stripe?: string;
  gloves?: boolean;
  /** Orden auf der Brust (Gilderichter) */
  medals?: number;
  /** Band am Barett */
  hatBand?: string;
  /** Vollbart */
  beard?: string;
}

const SM_RED = '#c8102e';
const SM_BLUE = '#1f3a8a';
const SM_YEL = '#ffcc1f';
const ROBE_GREEN = '#1fae4a';

/** Sprite-Größe in Pixeln; 2 Sprite-Pixel = 1 Stadt-Pixel. Füße bei (18, FOOT_Y). */
export const SPR_W = 36;
export const SPR_H = 60;
export const SPR_FOOT = 57;
export const SPR_DENSITY = 2;

const GOLD = '#e0b84a';
const GOLD_D = '#a8832a';

function drawFlower(P: (x: number, y: number, w: number, h: number, c: string) => void, x: number, y: number, col: string) {
  P(x + 1, y, 1, 1, col);
  P(x, y + 1, 3, 1, col);
  P(x + 1, y + 2, 1, 1, col);
  P(x + 1, y + 1, 1, 1, col === '#ffd23f' ? '#ff9f1c' : '#ffe066');
}

function drawPerson(p: Person, dir: number, frame: number, holding: boolean): HTMLCanvasElement {
  const [c, ctx] = canvas(SPR_W, SPR_H);
  const P = (x: number, y: number, w: number, h: number, col: string) => R(ctx, x, y, w, h, col);
  const side = dir === 1 || dir === 2;
  const back = dir === 3;
  const step = frame === 0 ? 0 : frame === 1 ? 1 : -1;
  const coatHi = shade(p.coat, 0.18);
  const coatLo = shade(p.coat, -0.35);
  const skinLo = shade(p.skin, -0.15);
  const hairHi = shade(p.hair, 0.25);
  const skirt = p.top === 'kostuem';
  const tails = p.top === 'frack';
  const robe = p.top === 'robe';
  const sm = p.top === 'spielmann';

  // ---------- Gegenstände hinter dem Körper ----------
  if (p.rifle) {
    const rx = side ? 23 : back ? 7 : 28;
    P(rx, 7, 2, 36, '#8a5a2b');
    P(rx, 7, 1, 36, '#a8743c');
    P(rx - 1, 36, 4, 9, '#6b4423');
    P(rx, 4, 2, 3, '#555');
    const f = p.flower ?? '#e63946';
    drawFlower(P, rx - 3, 0, f);
    drawFlower(P, rx + 1, 1, f);
    drawFlower(P, rx - 1, 3, '#ffffff');
    P(rx - 2, 4, 1, 2, '#3f8f4a');
    P(rx + 3, 4, 1, 2, '#3f8f4a');
  }
  if (p.sabre && (back || side)) {
    P(side ? 22 : 26, 40, 2, 15, '#c9ced4');
    P(side ? 21 : 25, 38, 4, 3, GOLD);
  }
  // Fracktaschen hinten
  if (tails && side) {
    P(22, 41, 4, 12, p.coat);
    P(25, 43, 1, 10, coatLo);
  }
  if (tails && back) {
    P(11, 44, 6, 10, p.coat);
    P(19, 44, 6, 10, p.coat);
    P(17, 44, 2, 6, coatLo);
  }

  // ---------- Beine ----------
  const legTop = skirt ? 50 : robe ? 51 : 45;
  const legs = side ? [13, 18] : [12, 18];
  legs.forEach((lx, i) => {
    const s = i === 0 ? step : -step;
    const lift = s > 0 ? 2 : 0;
    const sx = side ? s * 2 : 0;
    const w = skirt ? 4 : 6;
    const x = skirt ? lx + 2 : lx;
    P(x + sx, legTop, w, 55 - legTop - lift, p.legs);
    if (!skirt) P(x + sx + (side ? 1 : i === 0 ? 4 : 1), legTop + 1, 1, 9 - lift, shade(p.legs, 0.15));
    if (p.top === 'uniform' && !side) P(x + sx + (i === 0 ? 0 : 5), legTop, 1, 10 - lift, '#2f5a3a');
    if (sm) P(x + sx + (side ? 2 : i === 0 ? 0 : 5), legTop, 1, 7 - lift, SM_YEL);
    const shoeX = side ? x + sx + (dir === 1 ? -2 : 0) : x - (skirt ? 0 : 1) + (i === 0 ? 0 : 1);
    const shoeW = side ? w + 2 : skirt ? 4 : 7;
    P(shoeX, 55 - lift, shoeW, 2, p.shoes);
    P(shoeX + 1, 55 - lift, 2, 1, shade(p.shoes, 0.4));
  });

  // ---------- Rock (Festdame) ----------
  if (skirt) {
    for (let y = 40; y < 51; y++) {
      const spread = Math.floor((y - 40) / 3);
      const x0 = (side ? 12 : 11) - spread;
      const x1 = (side ? 23 : 24) + spread;
      P(x0, y, x1 - x0 + 1, 1, p.coat);
      P(x1 - 2, y, 2, 1, coatHi);
    }
    P(8, 50, 20, 1, coatLo);
    if (!side) for (let k = 0; k < 4; k++) P(13 + k * 3, 43 + (k % 2) * 3, 1, 6, coatLo);
  }

  // ---------- Oberkörper ----------
  const bx = side ? 11 : 9;
  const bw = side ? 14 : 18;
  const bodyBottom = p.top === 'uniform' ? 48 : robe ? 53 : sm ? 47 : skirt ? 42 : p.top === 'frack' ? 45 : 46;
  P(bx + 2, 31, bw - 4, 1, p.coat);
  P(bx, 32, bw, bodyBottom - 32, p.coat);
  P(bx + bw - 3, 32, 2, bodyBottom - 32, coatHi);
  P(bx, bodyBottom - 1, bw, 1, coatLo);
  if (skirt) {
    // tailliert
    ctx.clearRect(bx, 37, 2, 5);
    ctx.clearRect(bx + bw - 2, 37, 2, 5);
  }
  if (p.stripe) for (let k = 1; k < bw; k += 3) P(bx + k, 32, 1, bodyBottom - 32, p.stripe);
  if (robe) {
    // Robe fällt weit nach unten
    P(bx - 1, 44, bw + 2, 9, p.coat);
    P(bx + bw - 2, 44, 2, 9, coatHi);
    P(bx - 1, 52, bw + 2, 1, coatLo);
  }
  if (sm) {
    // gelbe Borte unten und rote Puffschultern
    P(bx, bodyBottom - 2, bw, 1, SM_YEL);
    if (!side) {
      P(6, 31, 5, 4, SM_RED);
      P(25, 31, 5, 4, SM_RED);
      P(6, 31, 5, 1, shade(SM_RED, 0.25));
      P(25, 31, 5, 1, shade(SM_RED, 0.25));
    } else P(15, 31, 6, 4, SM_RED);
  }

  if (!side && !back) {
    if (p.top === 'frack') {
      // Hemdbrust, Revers, Fliege, Knöpfe
      for (let y = 31; y < 41; y++) {
        const half = Math.max(1, 4 - Math.floor((y - 31) / 2.5));
        P(18 - half, y, half * 2, 1, p.shirt);
      }
      for (let y = 32; y < 41; y++) {
        const half = Math.max(1, 4 - Math.floor((y - 31) / 2.5));
        P(18 - half - 2, y, 2, 1, '#3a3a48');
        P(18 + half, y, 2, 1, '#3a3a48');
      }
      P(14, 32, 3, 3, '#050505');
      P(19, 32, 3, 3, '#050505');
      P(17, 33, 2, 1, '#050505');
      P(17, 36, 2, 1, '#bbb');
      P(17, 38, 1, 1, '#bbb');
      P(12, 41, 1, 1, '#555');
      P(23, 41, 1, 1, '#555');
      if (p.flower) drawFlower(P, 22, 33, p.flower);
      // Schöße an den Seiten
      P(9, 44, 3, 9, p.coat);
      P(24, 44, 3, 9, p.coat);
      P(26, 45, 1, 8, coatHi);
    } else if (p.top === 'kostuem') {
      P(15, 31, 6, 2, p.shirt);
      P(16, 33, 4, 3, p.shirt);
      P(17, 36, 2, 2, p.shirt);
      P(14, 31, 1, 3, '#ddd');
      P(21, 31, 1, 3, '#ddd');
      P(17, 39, 1, 1, '#666');
      P(17, 41, 1, 1, '#666');
      if (p.flower) drawFlower(P, 20, 34, p.flower);
    } else if (p.top === 'uniform') {
      P(15, 30, 6, 3, p.coat);
      P(15, 30, 6, 1, GOLD);
      for (let y = 34; y < 47; y += 3) P(17, y, 2, 2, GOLD);
      P(9, 42, 18, 2, '#3a2416');
      P(16, 42, 4, 2, GOLD);
      // Brustschnur
      for (let k = 0; k < 6; k++) P(20 + k, 33 + k, 1, 1, GOLD);
    } else if (p.top === 'hemd' || p.top === 'jacke') {
      P(16, 31, 4, 3, p.shirt);
      P(17, 32, 2, 1, '#050505');
    } else if (sm) {
      // weißer Kragen, rotes Bruststück mit gelben Borten und Knöpfen
      P(12, 30, 12, 3, '#f4f4f2');
      P(13, 33, 10, 1, '#d8d8d4');
      P(16, 33, 4, 13, SM_RED);
      P(15, 33, 1, 13, SM_YEL);
      P(20, 33, 1, 13, SM_YEL);
      for (let y = 35; y < 45; y += 3) P(17, y, 2, 1, '#f6dfa0');
    } else if (robe) {
      // weißes Hemd im V-Ausschnitt mit weißer Fliege
      for (let y = 31; y < 43; y++) {
        const half = Math.max(1, 4 - Math.floor((y - 31) / 3));
        P(18 - half, y, half * 2, 1, p.shirt);
      }
      P(13, 32, 4, 3, '#ffffff');
      P(19, 32, 4, 3, '#ffffff');
      P(17, 33, 2, 1, '#e6e6e6');
      // Orden: Band rot-blau, darunter Silber oder Gold
      const n = p.medals ?? 0;
      const spots = [
        [21, 36],
        [24, 37],
        [22, 40],
        [11, 37],
        [25, 41],
        [13, 41],
      ];
      for (let k = 0; k < Math.min(n, spots.length); k++) {
        const [mx, my] = spots[k];
        P(mx, my, 1, 2, '#c8102e');
        P(mx + 1, my, 1, 2, '#2453c8');
        P(mx, my + 2, 2, 2, k % 2 ? '#e0b84a' : '#d9dde2');
      }
    }
  }
  if (side && !back) {
    const fx = dir === 1 ? bx : bx + bw - 2;
    if (p.top === 'frack' || p.top === 'kostuem') P(fx, 31, 2, 8, p.shirt);
    if (p.top === 'frack') P(fx - (dir === 1 ? 1 : -1), 32, 2, 2, '#050505');
    if (p.top === 'uniform') for (let y = 34; y < 47; y += 3) P(fx, y, 1, 2, GOLD);
    if (p.top === 'uniform') P(bx, 42, bw, 2, '#3a2416');
    if (sm) {
      P(fx, 30, 2, 3, '#f4f4f2');
      P(fx, 33, 2, 13, SM_RED);
    }
    if (robe) {
      P(fx, 31, 2, 8, p.shirt);
      P(fx - (dir === 1 ? 1 : -1), 32, 2, 2, '#ffffff');
    }
  }
  if (p.top === 'uniform' && !side) {
    // Epauletten
    P(8, 31, 5, 3, GOLD);
    P(23, 31, 5, 3, GOLD);
    for (let k = 0; k < 5; k += 2) {
      P(8 + k, 34, 1, 2, GOLD_D);
      P(23 + k, 34, 1, 2, GOLD_D);
    }
  }
  if (p.vest) {
    P(bx, 33, bw, 9, p.vest);
    P(bx, 37, bw, 2, '#d0d4d8');
    if (back) {
      P(bx + 3, 34, bw - 6, 2, '#1f2d4d');
    }
  }
  if (p.apron && !back) {
    P(side ? 12 : 12, 38, side ? 11 : 12, 14, p.apron);
    P(side ? 12 : 12, 38, side ? 11 : 12, 1, shade(p.apron, 0.3));
  }

  // ---------- Arme ----------
  const hand = p.gloves ? '#f4f4f4' : p.skin;
  if (side) {
    const ax = 16 + (dir === 1 ? -step * 2 : step * 2);
    P(ax, 33, 4, 12, p.coat);
    P(ax + 2, 33, 1, 12, coatHi);
    P(ax, 45, 4, 3, hand);
    if (sm) {
      P(ax + 1, 33, 1, 10, SM_YEL);
      P(ax, 43, 4, 2, '#f4f4f2');
    }
    if (robe) P(ax - 1, 41, 6, 4, ROBE_GREEN);
  } else {
    const l = Math.max(0, step) * 2;
    const r = Math.max(0, -step) * 2;
    P(6, 33 + l, 3, 12, p.coat);
    P(27, 33 + r, 3, 12, p.coat);
    P(28, 33 + r, 1, 12, coatHi);
    P(6, 45 + l, 3, 3, hand);
    P(27, 45 + r, 3, 3, hand);
    if (p.top === 'uniform') {
      P(6, 43 + l, 3, 1, GOLD);
      P(27, 43 + r, 3, 1, GOLD);
    }
    if (sm) {
      P(7, 34 + l, 1, 9, SM_YEL);
      P(28, 34 + r, 1, 9, SM_YEL);
      P(6, 43 + l, 3, 2, '#f4f4f2');
      P(27, 43 + r, 3, 2, '#f4f4f2');
    }
    if (robe) {
      // weite Ärmel mit grünen Aufschlägen
      P(5, 33 + l, 4, 12, p.coat);
      P(27, 33 + r, 4, 12, p.coat);
      P(5, 41 + l, 4, 4, ROBE_GREEN);
      P(27, 41 + r, 4, 4, ROBE_GREEN);
    }
  }
  if (p.sabre && !back && !side) {
    P(5, 41, 2, 15, '#c9ced4');
    P(4, 39, 4, 3, GOLD);
  }

  // ---------- Kopf ----------
  const head = (x0: number) => {
    P(x0 + 1, 16, 10, 1, p.skin);
    P(x0, 17, 12, 11, p.skin);
    P(x0 + 1, 28, 10, 1, p.skin);
    P(x0 + 2, 29, 8, 1, skinLo);
  };
  P(15, 29, 6, 3, skinLo); // Hals
  if (side) {
    const f = dir === 1;
    head(12);
    // Nase und Ohr
    P(f ? 11 : 24, 22, 1, 3, p.skin);
    P(f ? 20 : 15, 21, 2, 4, skinLo);
    // Haare
    P(12, 16, 12, 3, p.hair);
    P(f ? 18 : 12, 16, 6, 9, p.hair);
    P(f ? 19 : 13, 17, 2, 2, hairHi);
    if (p.hairStyle === 'long') P(f ? 19 : 12, 20, 5, 17, p.hair);
    // Gesicht
    P(f ? 14 : 20, 21, 3, 1, shade(p.hair, -0.2));
    P(f ? 14 : 21, 22, 2, 2, '#ffffff');
    P(f ? 14 : 22, 22, 1, 2, '#1a1a1a');
    P(f ? 13 : 21, 26, 3, 1, p.hairStyle === 'long' ? '#c0392b' : shade(p.skin, -0.35));
    P(f ? 15 : 19, 24, 2, 2, '#f0a090');
  } else if (back) {
    head(12);
    P(12, 16, 12, p.hairStyle === 'long' ? 14 : 11, p.hair);
    P(14, 17, 3, 2, hairHi);
    if (p.hairStyle === 'long') {
      P(11, 20, 14, 18, p.hair);
      P(13, 22, 2, 12, hairHi);
    }
    P(11, 21, 1, 3, p.skin);
    P(24, 21, 1, 3, p.skin);
  } else {
    head(12);
    P(11, 21, 1, 3, skinLo);
    P(24, 21, 1, 3, skinLo);
    // Haare
    P(12, 16, 12, 2, p.hair);
    P(12, 18, 2, 4, p.hair);
    P(22, 18, 2, 4, p.hair);
    P(15, 16, 4, 1, hairHi);
    if (p.hairStyle === 'long') {
      P(10, 18, 3, 19, p.hair);
      P(23, 18, 3, 19, p.hair);
      P(11, 20, 1, 14, hairHi);
      P(14, 18, 4, 1, p.hair);
      P(11, 24, 1, 1, GOLD);
      P(24, 24, 1, 1, GOLD);
    }
    // Augenbrauen, Augen, Nase, Wangen, Mund
    const brow = shade(p.hair, -0.25);
    P(14, 20, 3, 1, brow);
    P(19, 20, 3, 1, brow);
    P(14, 22, 2, 2, '#ffffff');
    P(20, 22, 2, 2, '#ffffff');
    P(15, 22, 1, 2, '#1a1a1a');
    P(20, 22, 1, 2, '#1a1a1a');
    if (p.hairStyle === 'long') {
      P(13, 21, 4, 1, '#1a1a1a');
      P(19, 21, 4, 1, '#1a1a1a');
    }
    P(17, 24, 2, 2, skinLo);
    P(13, 25, 2, 1, '#f0a090');
    P(21, 25, 2, 1, '#f0a090');
    P(16, 27, 4, 1, p.hairStyle === 'long' ? '#c0392b' : shade(p.skin, -0.4));
    P(15, 26, 1, 1, shade(p.skin, -0.25));
    P(20, 26, 1, 1, shade(p.skin, -0.25));
  }

  // ---------- Bart ----------
  if (p.beard && !back) {
    if (side) {
      const f = dir === 1;
      P(f ? 12 : 17, 24, 7, 5, p.beard);
      P(f ? 13 : 16, 29, 7, 1, p.beard);
      P(f ? 13 : 21, 26, 3, 1, shade(p.skin, -0.4));
    } else {
      P(12, 23, 2, 5, p.beard);
      P(22, 23, 2, 5, p.beard);
      P(13, 26, 10, 4, p.beard);
      P(15, 25, 6, 1, p.beard);
      P(16, 27, 4, 1, shade(p.skin, -0.4));
    }
  }

  // ---------- Hut ----------
  const hc = p.hatColor;
  const hi = shade(hc, 0.22);
  const lo = shade(hc, -0.4);
  if (p.hat === 'zylinder') {
    P(10, 1, 16, 1, hc);
    P(11, 2, 14, 10, hc);
    P(side ? 13 : 21, 2, 2, 10, hi);
    P(side ? 13 : 12, 3, 1, 6, shade(hc, 0.4));
    P(11, 10, 14, 3, '#5a1020');
    P(11, 10, 14, 1, '#7a2030');
    P(7, 13, 22, 1, hc);
    P(6, 14, 24, 2, lo);
    P(7, 14, 22, 1, hi);
    if (p.flower) {
      const fx = side ? (dir === 1 ? 16 : 13) : back ? 15 : 10;
      drawFlower(P, fx, 8, p.flower);
      drawFlower(P, fx + 3, 9, '#ffffff');
      drawFlower(P, fx + 1, 10, p.flower);
      P(fx + 6, 10, 2, 2, '#3f8f4a');
      P(fx - 1, 11, 2, 1, '#3f8f4a');
    }
  } else if (p.hat === 'zylinderKlein') {
    P(15, 5, 10, 1, hc);
    P(16, 6, 8, 7, hc);
    P(22, 6, 1, 7, hi);
    P(16, 11, 8, 2, '#5a1020');
    P(11, 13, 17, 2, hc);
    P(12, 13, 15, 1, hi);
    if (p.flower) {
      const fx = side && dir === 2 ? 12 : 21;
      drawFlower(P, fx, 9, p.flower);
      drawFlower(P, fx + 2, 11, p.flower);
      drawFlower(P, fx - 2, 11, '#ffffff');
      P(fx + 4, 12, 2, 1, '#3f8f4a');
      // Schleier-Band
      P(side && dir === 2 ? 26 : 10, 14, 2, 3, '#5a1020');
    }
  } else if (p.hat === 'schirm') {
    P(10, 7, 16, 2, hc);
    P(9, 9, 18, 4, hc);
    P(10, 7, 16, 1, hi);
    P(9, 12, 18, 2, GOLD);
    if (!back) P(side ? (dir === 1 ? 7 : 19) : 11, 14, side ? 10 : 14, 2, '#111');
    if (!back && !side) {
      P(16, 9, 4, 3, GOLD);
      P(17, 10, 2, 1, '#c8102e');
    }
    if (p.flower) drawFlower(P, side ? (dir === 1 ? 20 : 13) : 22, 8, p.flower);
  } else if (p.hat === 'kappe') {
    P(12, 11, 12, 5, hc);
    P(12, 11, 12, 1, hi);
    P(16, 12, 4, 2, GOLD);
    if (!back) P(side ? (dir === 1 ? 8 : 20) : 12, 16, side ? 8 : 12, 2, lo);
  } else if (p.hat === 'barett') {
    // flache, weite Mütze, leicht schräg
    P(10, 9, 16, 2, hc);
    P(8, 11, 21, 4, hc);
    P(9, 10, 12, 1, hi);
    P(8, 14, 21, 1, lo);
    if (p.hatBand) {
      P(10, 13, 17, 2, p.hatBand);
      P(10, 13, 17, 1, shade(p.hatBand, 0.25));
    }
  } else if (p.hat === 'koch') {
    P(11, 2, 14, 6, '#ffffff');
    P(12, 1, 12, 1, '#ffffff');
    P(13, 8, 10, 6, '#ffffff');
    P(12, 13, 12, 3, '#e6e6e6');
    P(15, 3, 2, 4, '#f0f0f0');
  }

  // ---------- Bier in der Hand ----------
  if (holding) {
    const hx = side ? (dir === 1 ? 7 : 23) : 2;
    P(hx, 23, 6, 9, '#f2b632');
    P(hx + 1, 24, 2, 7, '#ffd76a');
    P(hx, 21, 6, 3, '#fffaf0');
    P(hx + (side && dir === 2 ? 6 : -2), 25, 2, 4, '#e0e0e0');
  }

  outline(ctx);
  return c;
}

/** Dunkler 1-Pixel-Umriss um alles Gezeichnete. */
function outline(ctx: Ctx) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const out = ctx.createImageData(w, h);
  const o = out.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (solid(x, y)) {
        o[i] = d[i];
        o[i + 1] = d[i + 1];
        o[i + 2] = d[i + 2];
        o[i + 3] = 255;
      } else if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        o[i] = 12;
        o[i + 1] = 10;
        o[i + 2] = 14;
        o[i + 3] = 235;
      }
    }
  ctx.putImageData(out, 0, 0);
}

const spriteCache = new Map<string, HTMLCanvasElement>();
function cached(key: string, make: () => HTMLCanvasElement) {
  let c = spriteCache.get(key);
  if (!c) {
    c = make();
    spriteCache.set(key, c);
  }
  return c;
}

/** Rechts = links gespiegelt. */
function person(p: Person, dir: number, frame: number, holding: boolean) {
  if (dir !== 2) return drawPerson(p, dir, frame, holding);
  const src = drawPerson(p, 1, frame, holding);
  const [c, ctx] = canvas(SPR_W, SPR_H);
  ctx.translate(SPR_W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

export function lookPerson(l: Look): Person {
  const flower = FLOWERS[l.flower % FLOWERS.length];
  const base = { skin: SKINS[l.skin % SKINS.length], hair: HAIRS[l.hair % HAIRS.length], shirt: '#f4f4f4', shoes: '#0a0a0a', flower };
  if (l.g === 'w') return { ...base, hairStyle: 'long', hat: 'zylinderKlein', hatColor: '#141418', top: 'kostuem', coat: '#18181e', legs: '#2a2a32' };
  if (l.g === 's') return { ...base, flower: undefined, hairStyle: 'short', hat: 'barett', hatColor: SM_RED, hatBand: SM_BLUE, top: 'spielmann', coat: SM_BLUE, legs: SM_RED };
  if (l.g === 'o') return { ...base, hairStyle: 'short', hat: 'schirm', hatColor: '#2f5a3a', top: 'uniform', coat: '#2f5a3a', legs: '#15151a', sabre: true, gloves: true };
  return { ...base, hairStyle: 'short', hat: 'zylinder', hatColor: '#141418', top: 'frack', coat: '#18181e', legs: '#141418', rifle: true };
}

export function avatarSprite(l: Look, dir: number, frame: number, holding: boolean) {
  return cached(`a${l.g}${l.flower}${l.hair}${l.skin}-${dir}-${frame}-${holding ? 1 : 0}`, () => person(lookPerson(l), dir, frame, holding));
}

export type NpcKind = 'ordnung' | 'wirt' | 'koch' | 'band' | 'spielmann' | 'richter' | 'beisitzer' | 'rasho';

const NPCS: Record<NpcKind, Person> = {
  ordnung: { skin: SKINS[0], hair: HAIRS[1], hairStyle: 'short', hat: 'kappe', hatColor: '#1f2d4d', top: 'jacke', coat: '#1f2d4d', shirt: '#9fb3d1', legs: '#1a2540', shoes: '#0a0a0a', vest: '#d7f03a' },
  wirt: { skin: SKINS[1], hair: HAIRS[0], hairStyle: 'short', hat: 'none', hatColor: '#000', top: 'hemd', coat: '#f4f4f4', shirt: '#f4f4f4', legs: '#141418', shoes: '#0a0a0a', apron: '#1a1a1a' },
  koch: { skin: SKINS[2], hair: HAIRS[0], hairStyle: 'short', hat: 'koch', hatColor: '#fff', top: 'hemd', coat: '#f4f4f4', shirt: '#f4f4f4', legs: '#3a3a3a', shoes: '#0a0a0a', apron: '#2563a8' },
  band: { skin: SKINS[0], hair: HAIRS[2], hairStyle: 'short', hat: 'kappe', hatColor: '#1a1a1a', top: 'landsknecht', coat: '#c8102e', shirt: '#ffd23f', legs: '#ffd23f', shoes: '#0a0a0a', stripe: '#ffd23f' },
  spielmann: { skin: SKINS[1], hair: HAIRS[1], hairStyle: 'short', hat: 'barett', hatColor: SM_RED, hatBand: SM_BLUE, top: 'spielmann', coat: SM_BLUE, shirt: '#f4f4f2', legs: SM_RED, shoes: '#0a0a0a' },
  // Gilderichter: schwarze Robe, grüne Aufschläge, weiße Fliege, Barett, viele Orden
  richter: { skin: SKINS[0], hair: HAIRS[3], hairStyle: 'short', hat: 'barett', hatColor: '#7a1428', top: 'robe', coat: '#141418', shirt: '#ffffff', legs: '#141418', shoes: '#0a0a0a', medals: 6 },
  // Friseur Rasho: dunkles Haar, Vollbart, dunkelblaues Sakko über dunkelgrünem Hemd
  rasho: { skin: SKINS[1], hair: '#1a120c', hairStyle: 'short', hat: 'none', hatColor: '#000', top: 'jacke', coat: '#1f2540', shirt: '#1f3a2e', legs: '#1a1f33', shoes: '#0a0a0a', beard: '#1a120c' },
  beisitzer: { skin: SKINS[1], hair: HAIRS[0], hairStyle: 'short', hat: 'barett', hatColor: '#15151c', top: 'robe', coat: '#141418', shirt: '#ffffff', legs: '#141418', shoes: '#0a0a0a', medals: 2 },
};

export function npcSprite(kind: NpcKind, dir: number, frame: number) {
  return cached(`n${kind}-${dir}-${frame}`, () => person(NPCS[kind], dir, frame, false));
}

/* ================================================================== */
/* Gegenstände (16×16)                                                 */
/* ================================================================== */

function drawItem(kind: ItemKind): HTMLCanvasElement {
  const [c, ctx] = canvas(16, 16);
  const P = (x: number, y: number, w: number, h: number, col: string) => R(ctx, x, y, w, h, col);
  switch (kind) {
    case 'bier':
    case 'alster':
      // Alster sieht fast aus wie Bier, nur heller
      P(4, 4, 7, 10, kind === 'alster' ? '#f4d46a' : '#f2b632');
      P(5, 5, 2, 8, kind === 'alster' ? '#fff0a8' : '#ffd76a');
      P(4, 2, 7, 3, '#fffaf0');
      P(3, 3, 2, 2, '#fffaf0');
      P(11, 6, 2, 1, '#e0e0e0');
      P(12, 6, 1, 5, '#e0e0e0');
      P(11, 10, 2, 1, '#e0e0e0');
      P(4, 13, 7, 1, '#c98a20');
      break;
    case 'kurzer':
      P(5, 6, 6, 8, '#e8f4ff');
      P(6, 9, 4, 4, '#9b5a1a');
      P(6, 9, 1, 2, '#c88a3a');
      P(5, 13, 6, 1, '#b0c4d4');
      break;
    case 'fisch':
      P(2, 8, 12, 5, '#d9a35b');
      P(2, 8, 12, 1, '#f0c37a');
      P(1, 6, 13, 3, '#c0c8cc');
      P(13, 5, 2, 5, '#a0a8ac');
      P(3, 7, 1, 1, '#1a1a1a');
      P(4, 9, 9, 1, '#5fb35a');
      P(6, 6, 1, 1, '#e74c3c');
      break;
    case 'gyros':
      P(1, 7, 14, 7, '#f4f1ea');
      P(2, 6, 12, 2, '#2563a8');
      P(3, 8, 10, 4, '#e8c06a');
      P(4, 8, 2, 2, '#8a4a22');
      P(8, 9, 2, 2, '#8a4a22');
      P(10, 8, 2, 1, '#8a4a22');
      P(6, 10, 2, 1, '#f5e6a8');
      P(11, 10, 1, 1, '#5fb35a');
      break;
    case 'charly':
      P(5, 2, 6, 12, '#f0f8ff');
      P(6, 5, 4, 8, '#5a1a6a');
      P(6, 5, 1, 4, '#9a4ab0');
      P(9, 1, 1, 5, '#ffd23f');
      P(4, 4, 1, 1, '#ffffff');
      P(12, 3, 1, 1, '#ffffff');
      P(12, 9, 1, 1, '#ffd23f');
      break;
    case 'mett':
      P(2, 7, 12, 6, '#d9a35b');
      P(2, 7, 12, 1, '#f0c37a');
      P(3, 5, 10, 3, '#e86a6a');
      P(4, 5, 2, 1, '#ffd0d0');
      P(8, 6, 1, 1, '#ffffff');
      P(11, 5, 1, 1, '#ffffff');
      P(6, 4, 1, 1, '#ffffff');
      break;
    case 'wasser':
    case 'cola':
    case 'fanta': {
      const col = kind === 'wasser' ? '#cfe9f7' : kind === 'cola' ? '#3a1a10' : '#ff8a1c';
      P(4, 3, 8, 11, '#eef7fb');
      P(5, 5, 6, 8, col);
      P(5, 5, 6, 1, kind === 'cola' ? '#c9a27a' : shade(col, 0.4));
      P(6, 7, 1, 1, '#ffffff');
      P(9, 9, 1, 1, '#ffffff');
      P(7, 11, 1, 1, '#ffffff');
      P(9, 1, 1, 6, kind === 'wasser' ? '#7fd0ff' : '#e63946');
      P(4, 13, 8, 1, '#b0c4d4');
      break;
    }
    case 'pommes':
      P(4, 7, 8, 8, '#c8102e');
      P(5, 8, 6, 1, '#ffffff');
      for (const [x, h] of [[4, 5], [6, 6], [8, 5], [10, 6]]) P(x, 7 - h + 2, 2, h, '#ffd76a');
      P(7, 3, 3, 2, '#ffffff');
      break;
    case 'vape':
      // Einweg-Vape mit Dampfwölkchen
      P(6, 5, 4, 10, '#7048e8');
      P(6, 5, 4, 2, '#e64980');
      P(7, 3, 2, 2, '#2a2a2a');
      P(7, 9, 2, 1, '#a5d8ff');
      P(3, 0, 3, 2, '#e9ecef');
      P(9, 0, 3, 2, '#e9ecef');
      P(5, 1, 5, 2, '#f8f9fa');
      break;
    case 'runde':
      P(1, 11, 14, 3, '#c0c0c0');
      for (const x of [2, 6, 10]) {
        P(x, 5, 4, 6, '#f2b632');
        P(x, 4, 4, 2, '#fffaf0');
      }
      P(7, 0, 2, 3, '#ffd23f');
      break;
  }
  outline(ctx);
  return c;
}

export function itemSprite(kind: ItemKind) {
  return cached('i' + kind, () => drawItem(kind));
}
