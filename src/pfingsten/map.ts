/**
 * Karten für „Gildehausen“: die Wildeshauser Innenstadt (grob nach Lukas' Skizze auf dem Satellitenbild)
 * und die Innenräume. Alles ist Daten, damit die genauere Skizze später nur Zahlen ändert.
 *
 * Koordinaten: Kacheln, x nach rechts, y nach unten. Eine Kachel ≈ 11 m in der Skizze.
 */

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
  style: 'brasserie' | 'zorbas' | 'rathaus' | 'zelt' | 'kino' | 'fischbude';
  x: number;
  y: number;
  w: number;
  h: number;
  door?: { x: number; y: number };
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

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Stadtkarte                                                           */
/* ------------------------------------------------------------------ */

export const STADT_W = 84;
export const STADT_H = 63;

export const BUILDINGS: Building[] = [
  // Grün 1 in der Skizze (oben links): Brasserie von Wirt Thuns. Lage ist geraten, bis die genaue Skizze kommt.
  { id: 'brasserie', name: 'Brasserie · Wirt Thuns', style: 'brasserie', x: 3, y: 4, w: 8, h: 7, door: { x: 7, y: 10 } },
  // Grün 2: Zorbas an der Ecke Huntestraße / Am Markt
  { id: 'zorbas', name: 'Zorbas', style: 'zorbas', x: 18, y: 17, w: 10, h: 5, door: { x: 22, y: 21 } },
  // Grün 3 (unten am Markt): historisches Rathaus mit Treppengiebel, darin der Ratskeller
  { id: 'rathaus', name: 'Rathaus · Ratskeller', style: 'rathaus', x: 18, y: 49, w: 10, h: 7, door: { x: 22, y: 49 } },
  // Blau: Festzelt auf dem Gildeplatz
  { id: 'zelt', name: 'Festzelt', style: 'zelt', x: 60, y: 45, w: 19, h: 12, door: { x: 69, y: 56 } },
  { id: 'kino', name: 'Lili-Kino', style: 'kino', x: 46, y: 6, w: 8, h: 6 },
  { id: 'fischbude', name: 'Fischbude', style: 'fischbude', x: 38, y: 10, w: 3, h: 2 },
];

export const DOORS: Door[] = [
  { x: 7, y: 10, to: 'brasserie', out: 1 },
  { x: 22, y: 21, to: 'zorbas', out: 1 },
  { x: 22, y: 49, to: 'ratskeller', out: -1 },
  { x: 69, y: 56, to: 'zelt', out: 1 },
];

function buildStadt(): string[][] {
  const t: string[][] = Array.from({ length: STADT_H }, () => Array(STADT_W).fill('H'));
  const rect = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (t[y]?.[x] !== undefined) t[y][x] = c;
  };
  // Vorplatz vor der Brasserie und die Straße nach Süden (westliche Gasse)
  rect(3, 11, 20, 16, ',');
  rect(10, 11, 14, 44, ',');
  // Huntestraße (Fußgängerzone)
  rect(15, 12, 68, 15, ',');
  // Verbindungen um Zorbas herum zum Markt
  rect(15, 16, 29, 16, ',');
  rect(15, 16, 17, 22, ',');
  rect(28, 16, 29, 22, ',');
  // Marktplatz mit großem Pflasterraster
  rect(15, 22, 29, 44, 'm');
  // Am Markt (Straße östlich des Marktes)
  rect(30, 12, 32, 48, '#');
  // Verbindung nach Osten zum Gildeplatz
  rect(30, 40, 81, 43, '#');
  // Gildeplatz (Parkplatz)
  rect(55, 40, 81, 61, 'a');
  // Südlich vom Markt bis zum Rathaus
  rect(15, 45, 29, 48, ',');
  rect(15, 45, 17, 58, ',');
  rect(28, 45, 29, 58, ',');
  rect(15, 56, 29, 58, ',');
  // Burgstraße
  rect(30, 46, 55, 48, '#');
  // Grünstreifen am Gildeplatz
  rect(76, 58, 81, 61, 'g');

  // Gebäude mit eigenem Aussehen
  for (const b of BUILDINGS) rect(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, b.style === 'fischbude' ? 'F' : 'S');
  for (const d of DOORS) t[d.y][d.x] = 'D';

  // Marktbrunnen (um 1700), Bäume, Außengastro von Zorbas
  rect(22, 34, 23, 35, 'U');
  for (const [x, y] of [[16, 27], [28, 27], [16, 40], [28, 40], [57, 61], [81, 44], [77, 59], [80, 61], [10, 30]]) t[y][x] = 'T';
  for (const x of [19, 21, 24, 26]) t[23][x] = 'X';
  // Dixi-Klos am Gildeplatz
  for (const y of [45, 47, 49]) t[y][56] = 'K';
  // Parkende Autos unten auf dem Gildeplatz
  for (let x = 61; x <= 74; x += 2) {
    t[60][x] = 'C';
    t[61][x] = 'Y';
  }
  return t;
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

const stadtTiles = buildStadt();

export const MAPS: Record<MapId, GameMap> = {
  stadt: { id: 'stadt', name: 'Wildeshausen', w: STADT_W, h: STADT_H, tiles: stadtTiles, spawn: { x: 31.5, y: 30.5 }, zoom: 1, style: 'stadt', wc: wcSpots(stadtTiles) },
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

function buildSlots(): Slot[] {
  const s: Slot[] = [];
  // Freies Bier auf der Straße: feste, aber zufällig verteilte Plätze
  const r = rng(1403); // Gründungsjahr der Gilde
  const st = MAPS.stadt;
  const nearDoor = (x: number, y: number) => DOORS.some((d) => Math.abs(d.x - x) + Math.abs(d.y - y) < 3);
  let n = 0;
  for (let tries = 0; n < 32 && tries < 5000; tries++) {
    const x = Math.floor(r() * st.w);
    const y = Math.floor(r() * st.h);
    const c = st.tiles[y][x];
    if (!walkableChar(c) || c === 'D' || nearDoor(x, y)) continue;
    if (s.some((o) => Math.abs(o.x - 0.5 - x) + Math.abs(o.y - 0.5 - y) < 5)) continue;
    // Jedes vierte Getränk auf der Straße ist eine Niete
    s.push(slot('stadt', n, x, y, n % 4 === 3 ? NIETEN[Math.floor(n / 4) % 3] : 'bier', 30000));
    n++;
  }
  // Fischbrötchen an der Bude (Tresen zur Huntestraße)
  s.push(slot('stadt', 0, 39, 11, 'fisch', 8000));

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

export const SLOTS: Slot[] = buildSlots();

/* ------------------------------------------------------------------ */
/* Ordnungsamt-Streife: läuft eine feste Runde, Position folgt der Uhr  */
/* ------------------------------------------------------------------ */

export const PATROL: [number, number][] = [
  [12.5, 13.5],
  [66.5, 13.5],
  [31.5, 13.5],
  [31.5, 41.5],
  [80.5, 41.5],
  [80.5, 58.5],
  [58.5, 58.5],
  [58.5, 41.5],
  [31.5, 41.5],
  [31.5, 47.5],
  [54.5, 47.5],
  [31.5, 47.5],
  [31.5, 41.5],
  [12.5, 41.5],
];

const segLens = PATROL.map((p, i) => {
  const q = PATROL[(i + 1) % PATROL.length];
  return Math.hypot(q[0] - p[0], q[1] - p[1]);
});
export const PATROL_LEN = segLens.reduce((a, b) => a + b, 0);

/** Position der Streife bei Strecke s (in Kacheln, wird umgebrochen). */
export function patrolAt(s: number): { x: number; y: number; dir: number } {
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
