/**
 * Pixel-Grafik für „Pfingsten“, komplett im Code gezeichnet (keine fremden Assets).
 * Stadt: 16 Pixel je Kachel. Innenräume: 32 Pixel je Kachel, also doppelt so fein.
 */
import { BUILDINGS, DOORS, hash, type GameMap, type ItemKind, walkableChar } from './map';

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
  ctx.fillStyle = '#8f8a82';
  ctx.beginPath();
  ctx.arc(X + 16, Y + 16, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f8fc4';
  ctx.beginPath();
  ctx.arc(X + 16, Y + 16, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fb6e0';
  ctx.beginPath();
  ctx.arc(X + 13, Y + 13, 5, 0, Math.PI * 2);
  ctx.fill();
  R(ctx, X + 13, Y + 8, 6, 14, '#a6a097');
  R(ctx, X + 14, Y + 4, 4, 6, '#bdb7ad');
  R(ctx, X + 15, Y + 2, 2, 2, '#e6f6ff');
}

/* ---------- Besondere Gebäude ---------- */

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
      if (door) {
        R(ctx, door.X - 8, door.Y - 2, 32, 18, '#3a2a1a');
        R(ctx, door.X - 6, door.Y, 28, 16, '#ffcf6e');
        R(ctx, door.X - 6, door.Y, 28, 3, '#ffe7ad');
        R(ctx, door.X - 10, door.Y - 4, 4, 20, '#f7f7f5');
        R(ctx, door.X + 22, door.Y - 4, 4, 20, '#f7f7f5');
      }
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
      if ('TXU'.includes(ch)) {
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
      else if (ch === 'K') dixi(ctx, X, Y);
      else if (ch === 'C') carTile(ctx, X, Y, hash(x, y, 23));
      else if (ch === 'U' && t[y - 1]?.[x] !== 'U' && t[y][x - 1] !== 'U') fountain(ctx, X, Y);
    }
  // Schatten an Hauswänden auf den Boden
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 1; y < map.h; y++)
    for (let x = 0; x < map.w; x++) if (walkableChar(t[y][x]) && (t[y - 1][x] === 'H' || t[y - 1][x] === 'S')) ctx.fillRect(x * T, y * T, T, 3);
  void DOORS;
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
  zelt: { floor: '#b48a55', floor2: '#a47a47', wall: '#f7f7f5', wallTop: '#c9ced4', counter: '#8a5a32', counterTop: '#c99a5a', table: '#d9b77a' },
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

function interiorTile(ctx: Ctx, map: GameMap, s: Style, ch: string, x: number, y: number) {
  const X = x * 32;
  const Y = y * 32;
  const n = (k: number) => hash(x * 32 + k, y * 32 + k * 3, 41);
  const floor = () => {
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
    case '#': {
      if (map.style === 'brasserie' && y === 0) stainedGlass(ctx, X, Y, x);
      else if (map.style === 'zelt') {
        R(ctx, X, Y, 32, 32, '#e7eaee');
        R(ctx, X, Y, 32, 3, '#ffffff');
        R(ctx, X + 15, Y, 2, 32, '#c9ced4');
      } else {
        R(ctx, X, Y, 32, 32, s.wallTop);
        R(ctx, X, Y, 32, 2, shade(s.wallTop, 0.2));
      }
      return;
    }
    case 'w':
    case 'R':
    case 'K':
    case 'G': {
      // Wandfläche
      if (map.style === 'ratskeller') {
        R(ctx, X, Y, 32, 32, s.wall);
        for (let r = 0; r < 32; r += 6) {
          R(ctx, X, Y + r + 5, 32, 1, '#7e2f21');
          for (let k = (r / 6) % 2 ? 0 : 6; k < 32; k += 12) R(ctx, X + k, Y + r, 1, 5, '#7e2f21');
        }
      } else if (map.style === 'zelt') {
        R(ctx, X, Y, 32, 32, '#f7f7f5');
        R(ctx, X + 15, Y, 2, 32, '#dfe3e7');
        for (let k = 0; k < 32; k += 8) {
          ctx.fillStyle = (x * 4 + k / 8) % 2 ? '#1d6f42' : '#f4f1ea';
          ctx.beginPath();
          ctx.moveTo(X + k, Y);
          ctx.lineTo(X + k + 8, Y);
          ctx.lineTo(X + k + 4, Y + 8);
          ctx.fill();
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
      R(ctx, X + 2, Y + 8, 28, 20, '#5a2a1a');
      R(ctx, X + 4, Y + 10, 24, 16, '#8a3a22');
      R(ctx, X, Y + 28, 32, 4, '#2a1a12');
      break;
    case 'B': {
      R(ctx, X, Y + 6, 32, 26, s.counter);
      R(ctx, X, Y, 32, 8, s.counterTop);
      R(ctx, X, Y + 1, 32, 1, shade(s.counterTop, 0.3));
      if (map.style === 'zelt') {
        // senkrechter Tresen im Zelt
        R(ctx, X, Y, 32, 32, s.counter);
        R(ctx, X + 2, Y, 22, 32, s.counterTop);
        R(ctx, X + 4, Y, 1, 32, shade(s.counterTop, 0.3));
        R(ctx, X + 26, Y, 2, 32, '#d4a73a');
        if (y % 2) {
          R(ctx, X + 20, Y + 8, 6, 3, '#c0c0c0');
          R(ctx, X + 22, Y + 4, 2, 6, '#e0e0e0');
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
    case 'c':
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
      if (below !== 'Q') {
        R(ctx, X, Y + 26, 32, 6, '#1a120c');
        R(ctx, X + 4, Y + 27, 4, 3, ['#ff5a5a', '#ffd23f', '#4dabf7', '#7ad37a'][x % 4]);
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
    case 'V':
      R(ctx, X + 4, Y + 4, 24, 28, '#8a3626');
      R(ctx, X + 4, Y + 4, 24, 3, '#b5583a');
      for (let r = 8; r < 32; r += 6) R(ctx, X + 4, Y + r, 24, 1, '#6e2a1e');
      break;
  }
}

export function paintInterior(map: GameMap): HTMLCanvasElement {
  const [c, ctx] = canvas(map.w * 32, map.h * 32);
  const s = STYLES[map.style];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) interiorTile(ctx, map, s, map.tiles[y][x], x, y);
  // Ausgang in der Wand unten
  const ey = map.h - 1;
  for (let x = 0; x < map.w; x++)
    if (map.tiles[ey - 1][x] === 'E') {
      R(ctx, x * 32, ey * 32, 32, 32, '#1a120c');
      R(ctx, x * 32 + 2, ey * 32, 28, 6, '#ffcf6e');
    }
  return c;
}

export function paintMap(map: GameMap) {
  return map.style === 'stadt' ? paintStadt(map) : paintInterior(map);
}

/* ================================================================== */
/* Figuren                                                              */
/* ================================================================== */

export interface Look {
  g: 'm' | 'w';
  flower: number;
  hair: number;
  skin: number;
}

export const SKINS = ['#f1c7a3', '#e0ac85', '#b97c55', '#7a4f35'];
export const HAIRS = ['#2a1c14', '#6b4423', '#d4b06a', '#8c8c8c', '#b0442a'];
export const FLOWERS = ['#e63946', '#ffd23f', '#4dabf7', '#ffffff', '#f783ac'];

interface Person {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'bun';
  hat: 'zylinder' | 'zylinderKlein' | 'kappe' | 'koch' | 'none';
  hatColor: string;
  flower?: string;
  coat: string;
  coatHi: string;
  tails: boolean;
  skirt: boolean;
  shirt: string;
  tie: string | null;
  legs: string;
  shoes: string;
  rifle: boolean;
  vest?: string;
  apron?: string;
  stripe?: string;
}

/** 18×30 Pixel. Füße unten mittig bei (9, 29). */
export const SPR_W = 18;
export const SPR_H = 30;

function drawPerson(p: Person, dir: number, frame: number, holding: boolean): HTMLCanvasElement {
  const [c, ctx] = canvas(SPR_W, SPR_H);
  const P = (x: number, y: number, w: number, h: number, col: string) => R(ctx, x + 1, y + 2, w, h, col);
  const side = dir === 1 || dir === 2;
  const back = dir === 3;
  const step = frame === 0 ? 0 : frame === 1 ? 1 : -1;

  // Holzgewehr (hinter dem Körper)
  if (p.rifle && !side) {
    P(13, 3, 1, 15, '#8a5a2b');
    P(12, 15, 2, 3, '#6b4423');
    P(12, 1, 3, 2, p.flower ?? '#e63946');
    P(13, 0, 1, 1, '#3f8f4a');
  }
  if (p.rifle && side) {
    P(10, 2, 1, 16, '#8a5a2b');
    P(9, 0, 3, 2, p.flower ?? '#e63946');
  }

  // Beine / Rock
  if (p.skirt) {
    P(5, 18, 6, 1, p.coat);
    P(4, 19, 8, 3, p.coat);
    P(4, 21, 8, 1, p.coatHi);
    const l = side ? [[6, 22], [8, 22]] : [[5, 22], [9, 22]];
    l.forEach(([lx, ly], i) => {
      const lift = (i === 0 ? step : -step) > 0 ? 1 : 0;
      const sx = side ? (i === 0 ? step : -step) : 0;
      P(lx + sx, ly, 2, 3 - lift, p.legs);
      P(lx + sx, ly + 3 - lift, 2, 1, p.shoes);
    });
  } else {
    const legs = side ? [6, 8] : [5, 8];
    legs.forEach((lx, i) => {
      const s = i === 0 ? step : -step;
      const lift = s > 0 ? 1 : 0;
      const sx = side ? s : 0;
      P(lx + sx, 20, 3, 4 - lift, p.legs);
      P(lx + sx, 24 - lift, 3, 1, p.shoes);
      if (side) P(lx + sx + (dir === 1 ? -1 : 0), 24 - lift, 1, 1, p.shoes);
    });
  }

  // Körper / Rock (Jacke)
  const bodyX = side ? 5 : 4;
  const bodyW = side ? 7 : 8;
  P(bodyX, 12, bodyW, p.skirt ? 7 : 8, p.coat);
  P(bodyX + bodyW - 2, 12, 1, p.skirt ? 7 : 8, p.coatHi);
  if (p.tails) {
    if (side) P(dir === 1 ? 10 : 4, 18, 2, 4, p.coat);
    else {
      P(4, 19, 2, 3, p.coat);
      P(10, 19, 2, 3, p.coat);
    }
  }
  if (p.vest) {
    P(bodyX, 13, bodyW, 4, p.vest);
    P(bodyX, 15, bodyW, 1, '#c0c0c0');
  }
  if (p.apron && !back) P(side ? 6 : 5, 16, side ? 5 : 6, 6, p.apron);
  if (p.stripe) for (let k = 0; k < bodyW; k += 2) P(bodyX + k, 12, 1, 8, p.stripe);
  if (!back && !side) {
    P(7, 12, 2, 5, p.shirt);
    if (p.tie) P(6, 12, 4, 1, p.tie);
    if (p.tie) P(7, 13, 2, 1, p.tie);
    if (p.skirt && p.flower) P(9, 14, 1, 1, p.flower);
  }
  if (side && !p.vest) P(dir === 1 ? 5 : 10, 12, 1, 3, p.shirt);

  // Arme
  if (side) {
    const ax = 8 + (dir === 1 ? -step : step);
    P(ax, 13, 2, 5, p.coat);
    P(ax, 18, 2, 1, p.skin);
  } else {
    const swing = step;
    P(3, 13 + Math.max(0, swing), 1, 6, p.coat);
    P(12, 13 + Math.max(0, -swing), 1, 6, p.coat);
    P(3, 19 + Math.max(0, swing), 1, 1, p.skin);
    P(12, 19 + Math.max(0, -swing), 1, 1, p.skin);
  }

  // Kopf
  P(5, 6, 6, 6, p.skin);
  P(6, 11, 4, 1, shade(p.skin, -0.12));
  if (back) {
    P(5, 6, 6, p.hairStyle === 'short' ? 4 : 6, p.hair);
    if (p.hairStyle === 'long') P(5, 12, 6, 4, p.hair);
    if (p.hairStyle === 'bun') P(7, 10, 2, 2, p.hair);
  } else if (side) {
    const f = dir === 1;
    P(f ? 8 : 5, 6, 3, 4, p.hair);
    P(5, 6, 6, 1, p.hair);
    if (p.hairStyle === 'long') P(f ? 9 : 5, 6, 2, 9, p.hair);
    P(f ? 6 : 9, 8, 1, 1, '#1a1a1a');
    P(f ? 4 : 11, 9, 1, 1, p.skin);
    P(f ? 6 : 9, 9, 1, 1, '#e88a7a');
  } else {
    P(5, 6, 6, 1, p.hair);
    P(5, 7, 1, 2, p.hair);
    P(10, 7, 1, 2, p.hair);
    if (p.hairStyle === 'long') {
      P(4, 7, 2, 8, p.hair);
      P(10, 7, 2, 8, p.hair);
    }
    P(6, 8, 1, 1, '#1a1a1a');
    P(9, 8, 1, 1, '#1a1a1a');
    P(6, 9, 1, 1, '#ee8f80');
    P(9, 9, 1, 1, '#ee8f80');
    P(7, 10, 2, 1, shade(p.skin, -0.3));
  }

  // Hut
  const hc = p.hatColor;
  const hi = shade(hc, 0.25);
  if (p.hat === 'zylinder') {
    P(5, 0, 6, 5, hc);
    P(side ? (dir === 1 ? 6 : 9) : 9, 0, 1, 5, hi);
    P(5, 4, 6, 1, '#5a1020');
    P(3, 5, 10, 1, hc);
    if (p.flower) {
      const fx = side ? (dir === 1 ? 8 : 5) : back ? 7 : 5;
      P(fx, 3, 2, 2, p.flower);
      P(fx + 2, 4, 1, 1, '#3f8f4a');
      P(fx + 1, 2, 1, 1, shade(p.flower, 0.4));
    }
  } else if (p.hat === 'zylinderKlein') {
    P(6, 1, 5, 4, hc);
    P(9, 1, 1, 4, hi);
    P(4, 5, 8, 1, hc);
    if (p.flower) {
      P(side && dir === 2 ? 5 : 9, 3, 3, 2, p.flower);
      P(side && dir === 2 ? 4 : 8, 4, 1, 1, '#3f8f4a');
      P(10, 2, 1, 1, shade(p.flower, 0.4));
    }
  } else if (p.hat === 'kappe') {
    P(5, 4, 6, 2, hc);
    if (!back) P(side ? (dir === 1 ? 3 : 9) : 5, 6, side ? 4 : 6, 1, shade(hc, -0.3));
    P(7, 4, 2, 1, '#e9c46a');
  } else if (p.hat === 'koch') {
    P(5, 1, 6, 5, '#ffffff');
    P(4, 1, 8, 2, '#ffffff');
    P(5, 5, 6, 1, '#d9d9d9');
  }

  // Bier in der Hand
  if (holding) {
    const hx = side ? (dir === 1 ? 4 : 11) : 12;
    P(hx, 8, 3, 4, '#f2c14e');
    P(hx, 7, 3, 1, '#fffaf0');
    P(hx + (dir === 1 ? -1 : 3), 9, 1, 2, '#f2c14e');
  }

  outline(ctx);
  if (dir === 2) {
    // rechts = gespiegelt gezeichnet? Nein: Seiten sind oben schon getrennt gezeichnet.
  }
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

export function lookPerson(l: Look): Person {
  const flower = FLOWERS[l.flower % FLOWERS.length];
  const base = { skin: SKINS[l.skin % SKINS.length], hair: HAIRS[l.hair % HAIRS.length], hatColor: '#121216', coat: '#17171d', coatHi: '#30303c', shirt: '#f4f4f4', shoes: '#050505', flower };
  return l.g === 'w'
    ? { ...base, hairStyle: 'long', hat: 'zylinderKlein', tails: false, skirt: true, tie: null, legs: '#26262c', rifle: false }
    : { ...base, hairStyle: 'short', hat: 'zylinder', tails: true, skirt: false, tie: '#050505', legs: '#121216', rifle: true };
}

export function avatarSprite(l: Look, dir: number, frame: number, holding: boolean) {
  return cached(`a${l.g}${l.flower}${l.hair}${l.skin}-${dir}-${frame}-${holding ? 1 : 0}`, () => drawPerson(lookPerson(l), dir, frame, holding));
}

export type NpcKind = 'ordnung' | 'wirt' | 'koch' | 'band';

const NPCS: Record<NpcKind, Person> = {
  ordnung: { skin: SKINS[0], hair: HAIRS[1], hairStyle: 'short', hat: 'kappe', hatColor: '#1f2d4d', coat: '#1f2d4d', coatHi: '#33476e', tails: false, skirt: false, shirt: '#9fb3d1', tie: null, legs: '#1a2540', shoes: '#050505', rifle: false, vest: '#d7f03a' },
  wirt: { skin: SKINS[1], hair: HAIRS[0], hairStyle: 'short', hat: 'none', hatColor: '#000', coat: '#f4f4f4', coatHi: '#ffffff', tails: false, skirt: false, shirt: '#f4f4f4', tie: '#050505', legs: '#121216', shoes: '#050505', rifle: false, apron: '#1a1a1a', vest: undefined },
  koch: { skin: SKINS[2], hair: HAIRS[0], hairStyle: 'short', hat: 'koch', hatColor: '#fff', coat: '#f4f4f4', coatHi: '#ffffff', tails: false, skirt: false, shirt: '#f4f4f4', tie: null, legs: '#3a3a3a', shoes: '#050505', rifle: false, apron: '#2563a8' },
  band: { skin: SKINS[0], hair: HAIRS[2], hairStyle: 'short', hat: 'kappe', hatColor: '#1a1a1a', coat: '#c8102e', coatHi: '#e6394f', tails: false, skirt: false, shirt: '#ffd23f', tie: null, legs: '#ffd23f', shoes: '#050505', rifle: false, stripe: '#ffd23f' },
};

export function npcSprite(kind: NpcKind, dir: number, frame: number) {
  return cached(`n${kind}-${dir}-${frame}`, () => drawPerson(NPCS[kind], dir, frame, false));
}

/* ================================================================== */
/* Gegenstände (16×16)                                                 */
/* ================================================================== */

function drawItem(kind: ItemKind): HTMLCanvasElement {
  const [c, ctx] = canvas(16, 16);
  const P = (x: number, y: number, w: number, h: number, col: string) => R(ctx, x, y, w, h, col);
  switch (kind) {
    case 'bier':
      P(4, 4, 7, 10, '#f2b632');
      P(5, 5, 2, 8, '#ffd76a');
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
