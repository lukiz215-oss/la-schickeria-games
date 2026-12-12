/**
 * Karten für „Gildehausen“: die Wildeshauser Innenstadt (grob nach Lukas' Skizze auf dem Satellitenbild)
 * und die Innenräume. Alles ist Daten, damit die genauere Skizze später nur Zahlen ändert.
 *
 * Koordinaten: Kacheln, x nach rechts, y nach unten. Eine Kachel ≈ 11 m in der Skizze.
 */

import defaultStadt from './stadt.json';

export type MapId = 'stadt' | 'brasserie' | 'zorbas' | 'ratskeller' | 'zelt';

export type ItemKind = 'bier' | 'kurzer' | 'fisch' | 'gyros' | 'charly' | 'mett' | 'runde' | 'wasser' | 'cola' | 'fanta';

/** Nieten sehen aus wie ein Getränk, kosten Zeit und zählen nicht. */
export const NIETEN: ItemKind[] = ['wasser', 'cola', 'fanta'];

export interface Slot {
  id: string;
  map: MapId;
  /** Mittelpunkt in Kacheln */
  x: number;
  y: number;
  kind: ItemKind;
  /** Zeit bis zum Nachfüllen nach dem Einsammeln (ms) */
  respawn: number;
  /** Walkable Kachel, von der aus man es greift (für Bots) */
  stand: { x: number; y: number };
}

export interface Door {
  /** Tür-Kachel auf der Stadtkarte */
  x: number;
  y: number;
  to: MapId;
  /** Richtung, in die man die Stadt beim Verlassen betritt (1 = nach unten/Süden, -1 = nach oben/Norden) */
  out: 1 | -1;
}

export interface Building {
  id: string;
  name: string;
  style: 'brasserie' | 'zorbas' | 'rathaus' | 'zelt' | 'kino' | 'fischbude' | 'lokal';
  x: number;
  y: number;
  w: number;
  h: number;
  door?: { x: number; y: number };
  /** Innenraum hinter der Tür */
  interior?: Exclude<MapId, 'stadt'>;
  /** Eigenes Aussehen, im Editor aus Fotos entworfen; ersetzt dann die Stilvorlage */
  look?: BuildingLook;
}

export interface BuildingLook {
  /** foto = Pixel-Fassade aus dem Foto, stil = gezeichnet aus den Farben */
  mode: 'foto' | 'stil';
  roof: string;
  roofKind: 'ziegel' | 'flach' | 'schiefer';
  wall: string;
  trim: string;
  win: string;
  door: string;
  /** Fensterachsen */
  cols: number;
  /** Markisenfarbe */
  awning?: string;
  sign?: boolean;
  /** Fassadenhöhe in Pixeln (Stadt: 16 px je Kachel) */
  fh: number;
  /** Pixel-Fassade: Farbtabelle + ein Zeichen (0-9a-z) je Pixel */
  px?: { w: number; h: number; pal: string[]; d: string };
}

export interface GameMap {
  id: MapId;
  name: string;
  w: number;
  h: number;
  tiles: string[][];
  /** Innenräume: wo man beim Betreten steht */
  spawn: { x: number; y: number };
  /** Innenräume werden näher herangezoomt */
  zoom: number;
  style: 'stadt' | 'brasserie' | 'zorbas' | 'ratskeller' | 'zelt';
  /** Toiletten: Stellen, an denen man die Pinkelpause macht */
  wc: { x: number; y: number }[];
}

/* ------------------------------------------------------------------ */
/* Kachel-Eigenschaften                                                 */
/* ------------------------------------------------------------------ */

/** Begehbare Kacheln (Stadt + Innen). Alles andere blockiert. */
const WALK = new Set([',', '#', 'm', 'a', 'g', 'D', '.', 'b', 'c', 'E']);
export const walkableChar = (c: string | undefined) => !!c && WALK.has(c);

/* ------------------------------------------------------------------ */
/* Zufall mit festem Startwert: alle Geräte erzeugen dieselbe Welt      */
/* ------------------------------------------------------------------ */

export function hash(x: number, y: number, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/* ------------------------------------------------------------------ */
/* Stadtkarte: kommt als Daten (stadt.json oder aus dem Karteneditor)   */
/* ------------------------------------------------------------------ */

export interface StadtItem {
  x: number;
  y: number;
  kind: ItemKind;
}

export interface StadtData {
  v: 1;
  w: number;
  h: number;
  spawn: { x: number; y: number };
  /** Bodenkacheln je Zeile; Gebäude werden darüber gestempelt */
  rows: string[];
  buildings: Building[];
  items: StadtItem[];
  /** Runde der Ordnungsamt-Streife (Kachelkoordinaten, geschlossene Schleife) */
  patrol: [number, number][];
}

export const DEFAULT_STADT = defaultStadt as unknown as StadtData;

/** Wird bei jedem Kartenwechsel hochgezählt (z. B. damit die Grafik neu gezeichnet wird). */
export let stadtVersion = 0;

export const BUILDINGS: Building[] = [];
export const DOORS: Door[] = [];

/** Innenräume, die ein Gebäude haben kann. */
export const INTERIORS: { id: Exclude<MapId, 'stadt'>; name: string }[] = [
  { id: 'brasserie', name: 'Brasserie' },
  { id: 'zorbas', name: 'Zorbas' },
  { id: 'ratskeller', name: 'Ratskeller' },
  { id: 'zelt', name: 'Festzelt' },
];

export const ITEM_RESPAWN: Record<ItemKind, number> = {
  bier: 30000,
  wasser: 30000,
  cola: 30000,
  fanta: 30000,
  kurzer: 45000,
  fisch: 8000,
  gyros: 15000,
  charly: 150000,
  mett: 60000,
  runde: 90000,
};

function stampStadt(d: StadtData): string[][] {
  const t = Array.from({ length: d.h }, (_, y) => Array.from({ length: d.w }, (_, x) => d.rows[y]?.[x] ?? 'H'));
  for (const b of d.buildings)
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (t[y]?.[x] !== undefined) t[y][x] = b.style === 'fischbude' ? 'F' : 'S';
  for (const b of d.buildings) if (b.door && b.interior && t[b.door.y]?.[b.door.x] !== undefined) t[b.door.y][b.door.x] = 'D';
  // Autos sind zwei Kacheln hoch
  for (let y = 0; y < d.h - 1; y++) for (let x = 0; x < d.w; x++) if (t[y][x] === 'C') t[y + 1][x] = 'Y';
  return t;
}

/** Aktive Stadtkarte setzen: Kacheln, Gebäude, Türen, Gegenstände, Streife. */
export function setStadt(d: StadtData) {
  const tiles = stampStadt(d);
  BUILDINGS.splice(0, BUILDINGS.length, ...d.buildings.map((b) => ({ ...b })));
  DOORS.splice(
    0,
    DOORS.length,
    ...d.buildings.filter((b) => b.door && b.interior).map((b) => ({ x: b.door!.x, y: b.door!.y, to: b.interior!, out: (b.door!.y === b.y ? -1 : 1) as 1 | -1 })),
  );
  MAPS.stadt = { id: 'stadt', name: 'Wildeshausen', w: d.w, h: d.h, tiles, spawn: { x: d.spawn.x + 0.5, y: d.spawn.y + 0.5 }, zoom: 1, style: 'stadt', wc: wcSpots(tiles) };
  SLOTS.splice(0, SLOTS.length, ...buildSlots(d));
  PATROL.splice(0, PATROL.length, ...d.patrol.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number]));
  segLens = PATROL.map((p, i) => {
    const q = PATROL[(i + 1) % PATROL.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  PATROL_LEN = segLens.reduce((a, b) => a + b, 0) || 1;
  stadtVersion++;
}

/* ------------------------------------------------------------------ */
/* Innenräume                                                           */
/* ------------------------------------------------------------------ */

/*
 Legende innen:
  #  Wand (oben)          w  Wandfläche          .  Boden          _  Boden hinter dem Tresen (gesperrt)
  B  Tresen               R  Regal mit Flaschen  T  Tisch          c  Stuhl          b  Bank
  P  Pflanze              K  WC-Tür              G  Gyros-Grill    Q  Bühne          k  Fass
  V  Gewölbepfeiler       E  Ausgang
*/

const BRASSERIE = [
  '####################',
  '#wwRRRRRRRRRRwwwwKw#',
  '#____________......#',
  '#BBBBBBBBBBBB......#',
  '#..................#',
  '#.c.c.c.c.c........#',
  '#.........cTc..cTc.#',
  '#.cTc..cTc.........#',
  '#..............cTc.#',
  '#P.cTc..cTc........#',
  '#.................P#',
  '#........EE........#',
  '####################',
];

const ZORBAS = [
  '################',
  '#wwGGwwwwwwwwKw#',
  '#_____.........#',
  '#BBBBB.........#',
  '#.......cTc..P.#',
  '#..............#',
  '#.cTc..cTc..cTc#',
  '#..............#',
  '#P.cTc.....cTc.#',
  '#......EE......#',
  '################',
];

const RATSKELLER = [
  '##################',
  '#wwwRRRRwwwwwwwKw#',
  '#_______.........#',
  '#BBBBBBB.........#',
  '#.........V....V.#',
  '#.bTTTb..........#',
  '#................#',
  '#.bTTTb...bTTTb..#',
  '#.........V....V.#',
  '#P...............#',
  '#.......EE......P#',
  '##################',
];

const ZELT = [
  '##############################',
  '#wKKwwwwwwwwwwwwwwwwwwwwwwwww#',
  '#.........QQQQQQQQQQ.....____#',
  '#.........QQQQQQQQQQ.....B___#',
  '#........................B___#',
  '#.bbbbbbbbb..bbbbbbbbb...B___#',
  '#.TTTTTTTTT..TTTTTTTTT...B___#',
  '#.bbbbbbbbb..bbbbbbbbb...B___#',
  '#........................B___#',
  '#.bbbbbbbbb..bbbbbbbbb...B___#',
  '#.TTTTTTTTT..TTTTTTTTT...B___#',
  '#.bbbbbbbbb..bbbbbbbbb...B___#',
  '#........................B___#',
  '#.kk.....................B___#',
  '#P..........................P#',
  '#.............EE.............#',
  '##############################',
];

function grid(rows: string[]): string[][] {
  const w = rows[0].length;
  for (const r of rows) if (r.length !== w) throw new Error('Innenraum-Zeile mit falscher Länge: ' + r);
  return rows.map((r) => r.split(''));
}

function wcSpots(t: string[][]) {
  const out: { x: number; y: number }[] = [];
  t.forEach((row, y) => row.forEach((c, x) => c === 'K' && out.push({ x: x + 0.5, y: y + 0.5 })));
  return out;
}

export const MAPS: Record<MapId, GameMap> = {
  stadt: { id: 'stadt', name: 'Wildeshausen', w: 1, h: 1, tiles: [['H']], spawn: { x: 0.5, y: 0.5 }, zoom: 1, style: 'stadt', wc: [] },
  brasserie: mk('brasserie', 'Brasserie · Wirt Thuns', BRASSERIE),
  zorbas: mk('zorbas', 'Zorbas', ZORBAS),
  ratskeller: mk('ratskeller', 'Ratskeller', RATSKELLER),
  zelt: mk('zelt', 'Festzelt', ZELT),
};

function mk(id: Exclude<MapId, 'stadt'>, name: string, rows: string[]): GameMap {
  const tiles = grid(rows);
  const h = tiles.length;
  const w = tiles[0].length;
  const ex = tiles[h - 2].indexOf('E');
  return { id, name, w, h, tiles, spawn: { x: ex + 1, y: h - 2.6 }, zoom: id === 'zelt' ? 1.3 : 1.5, style: id, wc: wcSpots(tiles) };
}

export function tileAt(map: GameMap, x: number, y: number): string | undefined {
  return map.tiles[Math.floor(y)]?.[Math.floor(x)];
}

export function walkable(map: GameMap, x: number, y: number) {
  return walkableChar(tileAt(map, x, y));
}

/* ------------------------------------------------------------------ */
/* Item-Plätze                                                          */
/* ------------------------------------------------------------------ */

function standFor(map: GameMap, x: number, y: number) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (walkableChar(map.tiles[ty]?.[tx])) return { x: tx, y: ty };
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (walkableChar(map.tiles[ty + dy]?.[tx + dx])) return { x: tx + dx, y: ty + dy };
  return { x: tx, y: ty };
}

function slot(map: MapId, i: number, x: number, y: number, kind: ItemKind, respawn: number): Slot {
  return { id: `${map}-${kind}-${i}`, map, x: x + 0.5, y: y + 0.5, kind, respawn, stand: standFor(MAPS[map], x, y) };
}

function buildSlots(d: StadtData): Slot[] {
  const s: Slot[] = [];
  d.items.forEach((it, i) => s.push(slot('stadt', i, it.x, it.y, it.kind, ITEM_RESPAWN[it.kind])));
  // Brasserie: Bier am Tresen, Kurze, und selten der Charly
  [2, 4, 6, 9, 11].forEach((x, i) => s.push(slot('brasserie', i, x, 3, 'bier', 15000)));
  s.push(slot('brasserie', 0, 8, 3, 'kurzer', 45000));
  s.push(slot('brasserie', 0, 1, 3, 'charly', 150000));
  s.push(slot('brasserie', 0, 10, 3, 'wasser', 20000));

  // Zorbas: Penne-Gyros am Tresen, dazu ein Bier
  s.push(slot('zorbas', 0, 2, 3, 'gyros', 15000));
  s.push(slot('zorbas', 1, 4, 3, 'gyros', 15000));
  s.push(slot('zorbas', 0, 3, 3, 'bier', 20000));
  s.push(slot('zorbas', 0, 5, 3, 'fanta', 20000));

  // Ratskeller
  [2, 5].forEach((x, i) => s.push(slot('ratskeller', i, x, 3, 'bier', 15000)));
  s.push(slot('ratskeller', 0, 7, 3, 'kurzer', 45000));
  s.push(slot('ratskeller', 0, 3, 3, 'cola', 20000));
  s.push(slot('ratskeller', 0, 4, 6, 'mett', 60000));
  s.push(slot('ratskeller', 0, 12, 6, 'runde', 120000));

  // Festzelt: langer Tresen, Mettbrötchen, Spendierrunde
  [3, 5, 7, 9, 11].forEach((y, i) => s.push(slot('zelt', i, 25, y, 'bier', 10000)));
  s.push(slot('zelt', 0, 25, 12, 'kurzer', 40000));
  s.push(slot('zelt', 0, 6, 6, 'mett', 60000));
  s.push(slot('zelt', 0, 25, 8, 'runde', 90000));
  s.push(slot('zelt', 0, 25, 4, 'cola', 15000));
  s.push(slot('zelt', 0, 25, 6, 'wasser', 15000));
  s.push(slot('zelt', 0, 25, 10, 'fanta', 15000));
  s.push(slot('zelt', 1, 17, 10, 'bier', 20000));
  s.push(slot('zelt', 2, 5, 10, 'bier', 20000));
  return s;
}

export const SLOTS: Slot[] = [];

/* ------------------------------------------------------------------ */
/* Ordnungsamt-Streife: läuft eine feste Runde, Position folgt der Uhr  */
/* ------------------------------------------------------------------ */

export const PATROL: [number, number][] = [];
let segLens: number[] = [];
export let PATROL_LEN = 1;

/** Position der Streife bei Strecke s (in Kacheln, wird umgebrochen). */
export function patrolAt(s: number): { x: number; y: number; dir: number } {
  if (!PATROL.length) return { x: -10, y: -10, dir: 0 };
  let d = ((s % PATROL_LEN) + PATROL_LEN) % PATROL_LEN;
  for (let i = 0; i < PATROL.length; i++) {
    if (d <= segLens[i]) {
      const p = PATROL[i];
      const q = PATROL[(i + 1) % PATROL.length];
      const f = segLens[i] ? d / segLens[i] : 0;
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : dy > 0 ? 0 : 3;
      return { x: p[0] + dx * f, y: p[1] + dy * f, dir };
    }
    d -= segLens[i];
  }
  return { x: PATROL[0][0], y: PATROL[0][1], dir: 0 };
}

/* ------------------------------------------------------------------ */
/* Wegsuche (für Bots)                                                  */
/* ------------------------------------------------------------------ */

/** Breitensuche ab (sx, sy). Liefert Abstand und Vorgänger je Kachel. */
export function bfs(map: GameMap, sx: number, sy: number) {
  const n = map.w * map.h;
  const dist = new Int32Array(n).fill(-1);
  const prev = new Int32Array(n).fill(-1);
  const q = new Int32Array(n);
  let h = 0;
  let tl = 0;
  const s = sy * map.w + sx;
  if (s < 0 || s >= n) return { dist, prev };
  dist[s] = 0;
  q[tl++] = s;
  while (h < tl) {
    const c = q[h++];
    const cx = c % map.w;
    const cy = (c - cx) / map.w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
      const ni = ny * map.w + nx;
      if (dist[ni] >= 0 || !walkableChar(map.tiles[ny][nx])) continue;
      dist[ni] = dist[c] + 1;
      prev[ni] = c;
      q[tl++] = ni;
    }
  }
  return { dist, prev };
}

export function pathTo(map: GameMap, prev: Int32Array, tx: number, ty: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let c = ty * map.w + tx;
  while (c >= 0) {
    const x = c % map.w;
    out.push({ x, y: (c - x) / map.w });
    c = prev[c];
  }
  return out.reverse();
}

setStadt(DEFAULT_STADT);
