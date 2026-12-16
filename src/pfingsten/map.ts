/**
 * Karten für „Gildehausen“: die Wildeshauser Innenstadt (grob nach Lukas' Skizze auf dem Satellitenbild)
 * und die Innenräume. Alles ist Daten, damit die genauere Skizze später nur Zahlen ändert.
 *
 * Koordinaten: Kacheln, x nach rechts, y nach unten. Eine Kachel ≈ 11 m in der Skizze.
 */

import defaultStadt from './stadt.json';

/** 'stadt', ein fester Innenraum oder die ID eines eigenen Innenraums aus der Kartendatei */
export type MapId = string;
/** Fest eingebaute Innenräume; eigene Innenräume nutzen einen davon als Grafikstil */
export type BaseInterior = 'brasserie' | 'zorbas' | 'ratskeller' | 'saal' | 'zelt' | 'kino' | 'friseur';
export const BASE_INTERIORS: BaseInterior[] = ['brasserie', 'zorbas', 'ratskeller', 'saal', 'zelt', 'kino', 'friseur'];

export type ItemKind = 'bier' | 'kurzer' | 'fisch' | 'gyros' | 'charly' | 'mett' | 'pommes' | 'runde' | 'wasser' | 'cola' | 'fanta' | 'alster' | 'vape';

/** Nieten sehen aus wie ein Getränk, kosten Zeit und zählen nicht. */
export const NIETEN: ItemKind[] = ['wasser', 'cola', 'fanta', 'alster'];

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
  /** Verkaufsstelle: muss mit Talern gekauft werden (Tresen, Buden, Automaten) */
  shop: boolean;
}

export interface Door {
  /** Tür-Kachel auf der Stadtkarte */
  x: number;
  y: number;
  to: MapId;
  /** Richtung, in die man die Stadt beim Verlassen betritt (oy 1 = Süden, -1 = Norden, ox ±1 = Osten/Westen) */
  ox: number;
  oy: number;
  /** Index des Gebäudes in BUILDINGS */
  b: number;
}

export type BoothGame = 'dosen' | 'schiessen' | 'bank' | 'eis';

export interface Building {
  id: string;
  name: string;
  style: 'brasserie' | 'zorbas' | 'rathaus' | 'neuesrathaus' | 'zelt' | 'kino' | 'fischbude' | 'pommesbude' | 'bude' | 'buehne' | 'bank' | 'eisdiele' | 'friseur' | 'lokal';
  x: number;
  y: number;
  w: number;
  h: number;
  door?: { x: number; y: number };
  /** weitere Tür-Kacheln (breite Eingänge, mehrere Seiten); führen in denselben Innenraum */
  doors?: { x: number; y: number }[];
  /** Innenraum hinter der Tür */
  interior?: MapId;
  /** Eigenes Aussehen, im Editor aus Fotos entworfen; ersetzt dann die Stilvorlage */
  look?: BuildingLook;
  /** Jahrmarktsbude mit Mini-Spiel (Stil „bude“); gespielt wird vorn an der Tür-Kachel */
  game?: BoothGame;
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
  style: 'stadt' | BaseInterior;
  /** eigene Farben für Boden, Wände, Tresen (eigene Innenräume) */
  colors?: Partial<InteriorColors>;
  /** Toiletten: Stellen, an denen man die Pinkelpause macht */
  wc: { x: number; y: number }[];
}

/* ------------------------------------------------------------------ */
/* Kachel-Eigenschaften                                                 */
/* ------------------------------------------------------------------ */

/** Begehbare Kacheln (Stadt + Innen). Alles andere blockiert. */
const WALK = new Set([',', '#', 'm', 'a', 'g', 'D', '.', 'b', 'c', 'E', 'p', 'L', 'u']);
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
/* Stadtkarte: kommt als Daten (stadt.json)   */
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
  /** Weg des Spielmannszugs (offener Weg, Kachelkoordinaten); fehlt er, nimmt der Zug die Streifenrunde */
  parade?: [number, number][];
  /** Eigene Innenräume, auf die Gebäude per `interior` verweisen können */
  interiors?: CustomInterior[];
}

export interface InteriorColors {
  floor: string;
  floor2: string;
  wall: string;
  wallTop: string;
  counter: string;
  counterTop: string;
  table: string;
}

/**
 * Eigener Innenraum als Zeichenraster (32 px je Kachel im Spiel).
 * Legende: # Wand oben · w Wandfläche · . Boden · _ hinter dem Tresen (gesperrt) · B Tresen · R Regal
 * T Tisch · c Stuhl · b Bank · P Pflanze · K WC-Tür · G Grill · Q Bühne · k Fass · V Pfeiler
 * E Ausgang (direkt innen am Rand; mehrere Ausgänge möglich, sie werden den Türen des Gebäudes nach Lage zugeordnet)
 * o Stehtisch · S Leinwand/LED-Wand.
 */
export interface CustomInterior {
  id: string;
  name: string;
  /** Grafikstil der Möbel und Details */
  base: BaseInterior;
  rows: string[];
  colors?: Partial<InteriorColors>;
  /** Getränke und Spezials drinnen (Kachelkoordinaten) */
  items?: StadtItem[];
}

export const DEFAULT_STADT = defaultStadt as unknown as StadtData;

/** Wird bei jedem Kartenwechsel hochgezählt (z. B. damit die Grafik neu gezeichnet wird). */
export let stadtVersion = 0;

export const BUILDINGS: Building[] = [];
export const DOORS: Door[] = [];

/** Innenräume, die ein Gebäude haben kann. */
export const INTERIORS: { id: MapId; name: string }[] = [];
const BASE_INTERIOR_LIST: { id: BaseInterior; name: string }[] = [
  { id: 'brasserie', name: 'Brasserie' },
  { id: 'zorbas', name: 'Zorbas' },
  { id: 'ratskeller', name: 'Ratskeller' },
  { id: 'zelt', name: 'Festzelt' },
  { id: 'kino', name: 'Kino' },
  { id: 'friseur', name: 'Friseur' },
];
let customIds: string[] = [];

/** Prüft einen eigenen Innenraum; liefert eine Fehlermeldung oder null. */
export function checkInterior(ci: CustomInterior): string | null {
  if (!/^[a-z0-9_-]{2,30}$/.test(ci.id ?? '')) return 'ID nur aus a-z, 0-9, - und _';
  if (!ci.rows?.length || ci.rows.length < 4) return 'zu wenige Zeilen';
  const w = ci.rows[0].length;
  if (w < 4) return 'zu schmal';
  if (ci.rows.some((r) => r.length !== w)) return 'Zeilen sind unterschiedlich lang';
  if (!ci.rows.some((r) => r.includes('E'))) return 'Ausgang E fehlt';
  return null;
}

export const ITEM_RESPAWN: Record<ItemKind, number> = {
  bier: 30000,
  wasser: 30000,
  alster: 30000,
  cola: 30000,
  fanta: 30000,
  kurzer: 45000,
  fisch: 8000,
  gyros: 15000,
  charly: 150000,
  mett: 60000,
  pommes: 25000,
  runde: 90000,
  vape: 40000,
};

function stampStadt(d: StadtData): string[][] {
  const t = Array.from({ length: d.h }, (_, y) => Array.from({ length: d.w }, (_, x) => d.rows[y]?.[x] ?? 'H'));
  for (const b of d.buildings)
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (t[y]?.[x] !== undefined) t[y][x] = b.style === 'fischbude' || b.style === 'pommesbude' ? 'F' : 'S';
  for (const b of d.buildings) if (b.interior) for (const dd of doorTiles(b)) if (t[dd.y]?.[dd.x] !== undefined) t[dd.y][dd.x] = 'D';
  // Autos sind zwei Kacheln hoch
  for (let y = 0; y < d.h - 1; y++) for (let x = 0; x < d.w; x++) if (t[y][x] === 'C') t[y + 1][x] = 'Y';
  return t;
}

/** Alle Tür-Kacheln eines Gebäudes (Haupttür + weitere). */
export function doorTiles(b: Building): { x: number; y: number }[] {
  const out = [...(b.door ? [b.door] : []), ...(b.doors ?? [])];
  return out.filter((d, i) => out.findIndex((e) => e.x === d.x && e.y === d.y) === i);
}

/** Seite einer Tür am Gebäude: oben/unten zuerst, sonst links/rechts. */
export function doorDir(b: Building, d: { x: number; y: number }): { ox: number; oy: number } {
  // Eckeingang (abgeschrägte Hausecke)
  const lx = d.x === b.x, rx = d.x === b.x + b.w - 1, ty = d.y === b.y, by = d.y === b.y + b.h - 1;
  if ((lx || rx) && (ty || by) && b.w > 1 && b.h > 1) return { ox: lx ? -1 : 1, oy: ty ? -1 : 1 };
  if (d.y === b.y) return { ox: 0, oy: -1 };
  if (d.y === b.y + b.h - 1) return { ox: 0, oy: 1 };
  if (d.x === b.x) return { ox: -1, oy: 0 };
  if (d.x === b.x + b.w - 1) return { ox: 1, oy: 0 };
  return { ox: 0, oy: 1 };
}

/* Eingänge und Ausgänge zuordnen: Wer oben links hineingeht, steht drinnen oben links und umgekehrt. */
type Side = 'top' | 'bottom' | 'left' | 'right';
function exitSide(m: GameMap, x: number, y: number): Side {
  if (y <= 1) return 'top';
  if (y >= m.h - 2) return 'bottom';
  return x <= 1 ? 'left' : 'right';
}
function exitTiles(m: GameMap) {
  const out: { x: number; y: number; side: Side }[] = [];
  m.tiles.forEach((r, y) => r.forEach((c, x) => c === 'E' && out.push({ x, y, side: exitSide(m, x, y) })));
  return out;
}
const inward: Record<Side, [number, number]> = { top: [0, 1.25], bottom: [0, -1.25], left: [1.25, 0], right: [-1.25, 0] };

/** Wo man drinnen steht, wenn man durch diese Tür hineingeht. */
export function interiorSpawn(door: Door): { x: number; y: number } {
  const m = MAPS[door.to];
  const b = BUILDINGS[door.b];
  const ex = exitTiles(m);
  if (!b || !ex.length) return m.spawn;
  const rx = (door.x - b.x + 0.5) / b.w;
  const top = door.y === b.y;
  let best = ex[0];
  let bs = Infinity;
  for (const e of ex) {
    const sideCost = (e.side === 'top') === top ? 0 : e.side === 'left' || e.side === 'right' ? 0.6 : 1;
    const sc = Math.abs((e.x + 0.5) / m.w - rx) + sideCost;
    if (sc < bs) {
      bs = sc;
      best = e;
    }
  }
  const [dx, dy] = inward[best.side];
  return { x: best.x + 0.5 + dx, y: best.y + 0.5 + dy };
}

/** Durch welche Stadttür man herauskommt, wenn man drinnen an diesem Ausgang steht. */
export function exitDoor(mapId: MapId, x: number, y: number): Door | null {
  const m = MAPS[mapId];
  const cand = DOORS.filter((d) => d.to === mapId);
  if (!m || !cand.length) return null;
  const side = exitSide(m, Math.floor(x), Math.floor(y));
  const rx = x / m.w;
  let best = cand[0];
  let bs = Infinity;
  for (const d of cand) {
    const b = BUILDINGS[d.b];
    if (!b) continue;
    const top = d.y === b.y;
    const sideCost = (side === 'top') === top ? 0 : side === 'left' || side === 'right' ? 0.6 : 1;
    const sc = Math.abs((d.x - b.x + 0.5) / b.w - rx) + sideCost;
    if (sc < bs) {
      bs = sc;
      best = d;
    }
  }
  return best;
}

/** Treppen zwischen Innenräumen (beide Richtungen). */
export const STAIRS: Record<string, MapId> = { ratskeller: 'saal', saal: 'ratskeller' };

/** Wo man ankommt, wenn man über die Treppe in den Raum `to` geht. */
export function stairSpawn(to: MapId): { x: number; y: number } {
  const m = MAPS[to];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++)
      if (m.tiles[y][x] === 'L')
        for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
          const c = m.tiles[y + dy]?.[x + dx];
          if (c && c !== 'L' && c !== '#' && walkableChar(c)) return { x: x + dx + 0.5, y: y + dy + 0.5 };
        }
  return m.spawn;
}

/** Nächster Ausgang in einem Innenraum (für Bots und Eingehakte). */
export function nearestExit(m: GameMap, x: number, y: number) {
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  const ex = exitTiles(m);
  if (!ex.length) m.tiles.forEach((r, y) => r.forEach((c, x) => c === 'L' && ex.push({ x, y, side: 'bottom' })));
  for (const e of ex) {
    const d = Math.hypot(e.x + 0.5 - x, e.y + 0.5 - y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** Aktive Stadtkarte setzen: Kacheln, Gebäude, Türen, Gegenstände, Streife. */
export function setStadt(d: StadtData) {
  // eigene Innenräume neu anmelden
  for (const id of customIds) delete MAPS[id];
  customIds = [];
  for (const ci of d.interiors ?? []) {
    if (BASE_INTERIORS.includes(ci.id as BaseInterior) || ci.id === 'stadt' || checkInterior(ci)) continue;
    MAPS[ci.id] = { ...mk(ci.id, ci.name, ci.rows, ci.base), colors: ci.colors };
    customIds.push(ci.id);
  }
  INTERIORS.splice(0, INTERIORS.length, ...BASE_INTERIOR_LIST, ...(d.interiors ?? []).filter((ci) => customIds.includes(ci.id)).map((ci) => ({ id: ci.id, name: ci.name })));
  const tiles = stampStadt(d);
  BUILDINGS.splice(0, BUILDINGS.length, ...d.buildings.map((b) => ({ ...b })));
  DOORS.splice(
    0,
    DOORS.length,
    ...d.buildings.flatMap((b, bi) => (b.interior && MAPS[b.interior] ? doorTiles(b).map((dd) => ({ x: dd.x, y: dd.y, to: b.interior!, ...doorDir(b, dd), b: bi })) : [])),
  );
  MAPS.stadt = { id: 'stadt', name: 'Wildeshausen', w: d.w, h: d.h, tiles, spawn: { x: d.spawn.x + 0.5, y: d.spawn.y + 0.5 }, zoom: 1, style: 'stadt', wc: wcSpots(tiles) };
  SLOTS.splice(0, SLOTS.length, ...buildSlots(d));
  PATROL.splice(0, PATROL.length, ...d.patrol.map(([x, y]) => [x + 0.5, y + 0.5] as [number, number]));
  PARADE.splice(0, PARADE.length, ...(d.parade?.length ? d.parade : d.patrol).map(([x, y]) => [x + 0.5, y + 0.5] as [number, number]));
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
  V  Gewölbepfeiler       E  Ausgang             p  Podest (erhöht, begehbar)
  o  Stehtisch            S  LED-Wand            L  Treppe in den verbundenen Raum
*/

const BRASSERIE = [
  '         wwwww      ',
  '         #...K      ',
  '         #...#      ',
  '         #...#      ',
  '         #...K      ',
  '         #...#      ',
  '#wwwwwwwww...wwwwww#',
  '#pppp##.......ppTTp#',
  '#pcpp#.........pppp#',
  '#cTcp...._BBBBB..pT#',
  '#pcpp...B______B..T#',
  '#pppp...B______B...#',
  '#pppp...B______B.o.#',
  '#cTcp...B__VV__B...#',
  '#cTcp...B______B...#',
  '#pppp...B______B.o.#',
  '#pppp...B__VV__B...#',
  '#cTcp...B______B...#',
  '#cTcp...B______B.o.#',
  '#pppp....BBBBBB....#',
  '#pppp..............#',
  '#cTcp............j.#',
  '#cTcp..#wwwwwww....#',
  '#pppp..#.TTTT......#',
  '#pppu..#.cc....cc..#',
  '#pppu..#.TT....TT..#',
  '#####EE#############',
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
  '#P.............LL#',
  '#.......EE......P#',
  '##################',
];

const SAAL = [
  '######################',
  '#wwRRwwwwwwwwwwwwwwKw#',
  '#____................#',
  '#BBBB................#',
  '#..cccccccccccccccc..#',
  '#..TTTTTTTTTTTTTTTT..#',
  '#..cccccccccccccccc..#',
  '#....................#',
  '#..cccccccccccccccc..#',
  '#..TTTTTTTTTTTTTTTT..#',
  '#..cccccccccccccccc..#',
  '#LL.................P#',
  '######################',
];

const KINO = [
  '################',
  '#ZZZZZZZZZZZZZZ#',
  '#..............#',
  '#..............#',
  '#.cccccccccccc.#',
  '#..............#',
  '#.cccccccccccc.#',
  '#..............#',
  '#.cccccccccccc.#',
  '#..............#',
  '#.cccccccccccc.#',
  '#..............#',
  '#BBB.........PP#',
  '######EEEE######',
];

/* Friseur Buenos Haires: Spiegelplätze an der Rückwand (M Spiegel, N Waschbecken, F Friseurstuhl), Kasse rechts, Wartebank vorne */
const FRISEUR = [
  '##############',
  '#RMwMwMwMwRRw#',
  '#.N.N.N.N....#',
  '#.F.F.F.F..B.#',
  '#..........B.#',
  '#............#',
  '#bbb.....P...#',
  '#............#',
  '######EE######',
];

const ZELT = [
  '################################',
  '#wEEEwwwwwwwwwwwwwwwwwwwwwwEEEw#',
  '#..........__________..........#',
  '#..........BBBBBBBBBB..........#',
  '#......o...............o.......#',
  '#..............................#',
  '#__B.....o...............o..B__#',
  '#k_B........V......V........B_k#',
  '#__B..........BBBB..........B__#',
  '#__B...o......B__B......o...B__#',
  '#__B..........BBBB..........B__#',
  '#__B........V......V........B__#',
  '#...........................B_k#',
  '#__B..o................o....B__#',
  '#__B.....o.....................#',
  '#__B......................o....#',
  '#__B...o.VQQQQQQQQQQQQV........#',
  '#.........QQQQQQQQQQQQ...o.....#',
  '#.....AA..QQQQQQQQQQQQ.........#',
  '#.EEE.....QQSSSSSSSSQQ.........#',
  '################################',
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
  saal: mk('saal', 'Rathaussaal', SAAL),
  zelt: mk('zelt', 'Festzelt', ZELT),
  kino: mk('kino', 'Lili-Kino', KINO),
  friseur: mk('friseur', 'Buenos Haires', FRISEUR),
};

function mk(id: MapId, name: string, rows: string[], style: BaseInterior = id as BaseInterior): GameMap {
  const tiles = grid(rows);
  const h = tiles.length;
  const w = tiles[0].length;
  let ey = h - 2;
  const ch = rows.some((r) => r.includes('E')) ? 'E' : 'L';
  while (ey > 0 && !tiles[ey].includes(ch)) ey--;
  const ex = Math.max(1, tiles[ey].indexOf(ch));
  const twoWide = tiles[ey][ex + 1] === ch;
  const sy = ey >= h - 2 ? ey - 0.6 : ey + 1.4;
  return { id, name, w, h, tiles, spawn: { x: ex + (twoWide ? 1 : 0.5), y: sy }, zoom: w > 22 ? 1.3 : 1.5, style, wc: wcSpots(tiles) };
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

/** Was draußen nicht an einer Bude steht, ist ein seltenes Freigetränk. */
const STADT_SHOP: ItemKind[] = ['fisch', 'pommes', 'vape', 'gyros'];

function slot(map: MapId, i: number, x: number, y: number, kind: ItemKind, respawn: number): Slot {
  const shop = map !== 'stadt' || STADT_SHOP.includes(kind);
  return { id: `${map}-${kind}-${i}`, map, x: x + 0.5, y: y + 0.5, kind, respawn: shop ? respawn : respawn * 3, stand: standFor(MAPS[map], x, y), shop };
}

function buildSlots(d: StadtData): Slot[] {
  const s: Slot[] = [];
  d.items.forEach((it, i) => s.push(slot('stadt', i, it.x, it.y, it.kind, ITEM_RESPAWN[it.kind])));
  // Brasserie: Bier am Tresen, Kurze, und selten der Charly
  // ovale Theke: rundherum begehbar
  [[8, 11], [8, 15], [15, 12], [15, 17], [11, 9], [12, 19]].forEach(([x, y], i) => s.push(slot('brasserie', i, x, y, 'bier', 15000)));
  s.push(slot('brasserie', 0, 13, 9, 'kurzer', 45000));
  s.push(slot('brasserie', 0, 8, 18, 'charly', 150000));
  s.push(slot('brasserie', 0, 15, 14, 'wasser', 20000));
  s.push(slot('brasserie', 0, 10, 19, 'cola', 20000));
  // Vape-Automaten (Brasserie, Festzelt; der auf dem Markt steht in stadt.json)
  s.push(slot('brasserie', 0, 18, 20, 'vape', ITEM_RESPAWN.vape));
  s.push(slot('zelt', 0, 30, 15, 'vape', ITEM_RESPAWN.vape));
  // Kino: Bier und Cola an der Snacktheke
  s.push(slot('kino', 0, 1, 12, 'bier', 20000));
  s.push(slot('kino', 1, 2, 12, 'bier', 20000));
  s.push(slot('kino', 0, 3, 12, 'cola', 20000));

  // Zorbas: Penne-Gyros am Tresen, dazu ein Bier
  s.push(slot('zorbas', 0, 2, 3, 'gyros', 15000));
  s.push(slot('zorbas', 1, 4, 3, 'gyros', 15000));
  s.push(slot('zorbas', 0, 3, 3, 'bier', 20000));
  s.push(slot('zorbas', 0, 5, 3, 'fanta', 20000));

  // Ratskeller
  [1, 3].forEach((x, i) => s.push(slot('saal', i, x, 3, 'bier', 15000)));
  s.push(slot('saal', 0, 2, 3, 'wasser', 20000));
  s.push(slot('saal', 0, 8, 5, 'runde', 120000));
  s.push(slot('saal', 0, 14, 9, 'mett', 60000));
  [2, 5].forEach((x, i) => s.push(slot('ratskeller', i, x, 3, 'bier', 15000)));
  s.push(slot('ratskeller', 0, 7, 3, 'kurzer', 45000));
  s.push(slot('ratskeller', 0, 3, 3, 'cola', 20000));
  s.push(slot('ratskeller', 0, 4, 6, 'mett', 60000));
  s.push(slot('ratskeller', 0, 12, 6, 'runde', 120000));

  // Festzelt: Theke oben, links, rechts und Insel in der Mitte
  [7, 9, 11].forEach((y, i) => s.push(slot('zelt', 5 + i, 28, y, 'bier', 12000)));
  [7, 10].forEach((y, i) => s.push(slot('zelt', 8 + i, 3, y, 'bier', 12000)));
  s.push(slot('zelt', 10, 15, 10, 'bier', 12000));
  s.push(slot('zelt', 0, 14, 8, 'kurzer', 40000));
  s.push(slot('zelt', 1, 3, 9, 'kurzer', 40000));
  s.push(slot('zelt', 0, 17, 9, 'runde', 90000));
  s.push(slot('zelt', 0, 9, 14, 'mett', 60000));
  s.push(slot('zelt', 0, 28, 13, 'cola', 15000));
  s.push(slot('zelt', 0, 3, 11, 'fanta', 15000));

  // Eigene Innenräume
  for (const ci of d.interiors ?? []) if (MAPS[ci.id]) (ci.items ?? []).forEach((it, i) => s.push(slot(ci.id, i, it.x, it.y, it.kind, Math.round(ITEM_RESPAWN[it.kind] / 2))));
  return s;
}

export const SLOTS: Slot[] = [];

/* ------------------------------------------------------------------ */
/* Ordnungsamt-Streife: läuft eine feste Runde, Position folgt der Uhr  */
/* ------------------------------------------------------------------ */

export const PATROL: [number, number][] = [];
/** Weg des Spielmannszugs in Kachelmitten */
export const PARADE: [number, number][] = [];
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
