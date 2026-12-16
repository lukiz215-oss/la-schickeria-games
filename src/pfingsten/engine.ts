/**
 * Spiellogik „Gildehausen“: Bewegen, Bier greifen und trinken, Spezials, Pinkelpause, Ordnungsamt, Runden, Bots.
 * Alle Zahlen zum Feintunen stehen oben in RULES.
 */
import type { Look } from './art';
import { bfs, BUILDINGS, type Building, doorDir, DOORS, exitDoor, interiorSpawn, type ItemKind, MAPS, nearestExit, NIETEN, type MapId, PATROL_LEN, patrolAt, pathTo, SLOTS, type Slot, STAIRS, stairSpawn, tileAt, walkable } from './map';
import type { GameEvent, LocalNet, Net, RemotePlayer } from './net';
import { PARADE_RULES, paradeAt, paradeDistance } from './parade';

export const RULES = {
  speed: 4.2, // Kacheln pro Sekunde
  botSpeed: 3.3,
  drinkMs: 4500, // ein Bier austrinken
  nieteMs: 3000, // eine Niete austrinken (zählt nicht)
  kurzer: 2, // so viele Biere zählt ein Kurzer
  drinkSlow: 0.65, // Tempo beim Trinken
  bladder: 10, // so viele Biere, dann muss man
  peeMs: 4000,
  fischMs: 30000,
  fischBoost: 1.45,
  gyrosMs: 12000,
  gyrosBoost: 1.9,
  charlyMs: 180000,
  charlyFactor: 0.4, // Trinkzeit mit Charly
  mettMs: 60000,
  rundeRadius: 5, // draußen: so weit reicht eine Runde, drinnen bekommt der ganze Raum
  musicInCall: 0.3, // Musiklautstärke im Video-Gespräch (Anteil)
  rundePerHead: 4, // Runde schmeißen: Taler pro Person (inkl. einem selbst)
  rundeCooldown: 60000,
  pegelFrom: 5, // ab so vielen Bieren wird die Steuerung wackelig
  pegelStep: 0.06, // je weiteres Bier etwas mehr
  pegelMax: 0.5, // spielbar bleiben
  eisPerKugel: 1, // Taler
  eisMsPerKugel: 5000, // so lange trägt man das Eis (und schwankt nicht) je Kugel
  eisMax: 8, // Kugeln
  // Gildepunkte je Runde
  ptBier: 5, // jedes gezählte Bier bringt so viele Gildepunkte
  ptMinigame: 10, // gewonnenes Spiel, Job oder Automat
  ptWalkTiles: 20, // je so viele Kacheln gelaufen: 1 Punkt
  ptRundePerHead: 5, // spendieren: je Mittrinker
  ptDanceMs: 5000, // je so lange getanzt: 1 Punkt
  ptParade: 20, // Spielmannszug begleitet
  ptUhr: 10, // Gildeuhr besucht (einmal pro Runde)
  ptFriseur: 30, // Haare schneiden bei Buenos Haires
  friseurPrice: 15,
  friseurCooldown: 180000,
  ptNiete: -3, // Niete ausgetrunken
  ptOrdnungsamt: -10, // vom Ordnungsamt erwischt
  patrolSpeed: 2.3,
  patrolCount: 2,
  caughtCooldown: 6000,
  richterSpeed: 1.4, // Gilderichter mit zwei Beisitzern, läuft die Streifenrunde andersherum
  richterFine: [3, 8] as [number, number], // Geldstrafe in Talern
  richterCage: 60000, // so lange eingesperrt, wer die Strafe nicht annimmt
  richterCooldown: 180000, // so lange lässt der Richter einen danach in Ruhe
  richterDecide: 20000, // so lange hat man Zeit zu antworten, sonst Käfig
  coupleNear: 2.5, // so nah muss man stehen, um sich einzuhaken
  coupleFollow: 1.3, // ab diesem Abstand läuft der Eingehakte hinterher
  coupleMax: 3, // weiter auseinander geht es nicht
  roundMs: 5 * 60 * 1000,
  /** So lange nach Rundenende gilt die Runde als beendet (Ergebnis, Zähler steht); danach geht es frei weiter. */
  endedMs: 60 * 1000,
  boothCooldown: 45000, // so lange bis man an derselben Bude wieder spielen darf
  vapeMs: 45000, // so lange steht man nach einer Vape im Nebel
  roseMs: 30000,
  startTaler: 50, // Schickeria-Taler zu Beginn jeder Runde
  boothCost: 3, // Einsatz an Dosenwerfen und Schießbude
  boothWin: [5, 10], // Gewinn in Talern
  bankCooldown: 120000, // Glücksrad und Quiz an der V-Bank: so lange bis zum nächsten Versuch
  bankWin: [20, 40],
  jobCooldown: 60000, // Bier zapfen in der Brasserie
  jobWin: [3, 8],
  giftEvery: [40000, 70000], // so oft gibt ein Bot in der Nähe ein Bier aus // Rose aus der Schießbude: so lange lässt einen das Ordnungsamt in Ruhe
};

/** Preise in Schickeria-Talern */
export const PRICES: Record<ItemKind, number> = { bier: 4, kurzer: 5, wasser: 2, cola: 2, fanta: 2, alster: 3, fisch: 5, gyros: 8, pommes: 4, mett: 4, charly: 15, runde: 20, vape: 8 };

export type StationGame = 'dosen' | 'schiessen' | 'rad' | 'quiz' | 'zapfen' | 'spuelen' | 'fischjob' | 'werfen' | 'cocktail' | 'wein' | 'eis' | 'gildeuhr' | 'box' | 'glocken' | 'friseur';
export interface Station {
  id: string;
  game: StationGame;
  name: string;
  cost: number;
  /** Sekunden bis zum nächsten Versuch, 0 = jetzt */
  wait: number;
}
/** Mini-Jobs: hier verdient man Taler. Werden auf der Karte und in der Übersicht markiert. */
/** Weitere Stellen in Innenräumen: Cocktailbar, Weinbar, Wurfecke im Festzelt. */
export const SPOTS: { id: string; game: StationGame; name: string; map: MapId; x: number; y: number; cost: number }[] = [
  { id: 'cocktail', game: 'cocktail', name: '🍸 Cocktailbar', map: 'zelt', x: 15.5, y: 4.5, cost: 0 },
  { id: 'wein', game: 'wein', name: '🍷 Weinbar', map: 'zelt', x: 4.5, y: 14.5, cost: 0 },
  { id: 'werfen', game: 'werfen', name: '🍾 Wurfecke', map: 'zelt', x: 7, y: 17.4, cost: 3 },
  { id: 'box-brasserie', game: 'box', name: '🥊 Boxautomat', map: 'stadt', x: 10.9, y: 22.6, cost: 3 },
  { id: 'box-buden', game: 'box', name: '🥊 Boxautomat', map: 'stadt', x: 42, y: 47.9, cost: 3 },
  { id: 'friseur', game: 'friseur', name: '✂️ Haare schneiden', map: 'friseur', x: 5, y: 4.6, cost: 15 },
  { id: 'glocken', game: 'glocken', name: '🔔 Glockenspiel', map: 'stadt', x: 27.5, y: 52.4, cost: 0 },
  { id: 'gildeuhr', game: 'gildeuhr', name: '⏰ Gildeuhr', map: 'stadt', x: 13.8, y: 57.2, cost: 0 },
];

/** Getränkekarten für Cocktail- und Weinbar. */
export interface Drink {
  id: string;
  name: string;
  emoji: string;
  price: number;
  text: string;
  /** zählt wie ein Bier (sonst alkoholfrei) */
  counts: boolean;
  fx?: { pegel?: number; fisch?: number };
}
export const MENUS: Record<'cocktail' | 'wein', { title: string; drinks: Drink[] }> = {
  cocktail: {
    title: 'Cocktailkarte',
    drinks: [
      { id: 'longisland', name: 'Long Island (ohne Cola)', emoji: '🥃', price: 10, text: 'Zählt wie ein Bier. Sofort 20 Sekunden voller Pegel', counts: true, fx: { pegel: 20000 } },
      { id: 'mojito', name: 'Mojito', emoji: '🌿', price: 7, text: 'Zählt wie ein Bier. Danach 20 Sekunden schneller', counts: true, fx: { fisch: 20000 } },
      { id: 'caipi', name: 'Caipirinha', emoji: '🍋', price: 7, text: 'Zählt wie ein Bier', counts: true },
      { id: 'sotb', name: 'Sex on the Beach', emoji: '🍑', price: 7, text: 'Zählt wie ein Bier', counts: true },
      { id: 'aperol', name: 'Aperol Spritz', emoji: '🍊', price: 6, text: 'Zählt wie ein Bier', counts: true },
      { id: 'virgin', name: 'Virgin Colada', emoji: '🥥', price: 3, text: 'Alkoholfrei, füllt nur die Blase', counts: false },
    ],
  },
  wein: {
    title: 'Weinkarte',
    drinks: [
      { id: 'weiss', name: 'Weißwein', emoji: '🥂', price: 5, text: 'Zählt wie ein Bier', counts: true },
      { id: 'rot', name: 'Rotwein', emoji: '🍷', price: 5, text: 'Zählt wie ein Bier', counts: true },
      { id: 'rose', name: 'Rosé', emoji: '🌸', price: 5, text: 'Zählt wie ein Bier', counts: true },
      { id: 'schorle', name: 'Weinschorle', emoji: '💦', price: 4, text: 'Zählt wie ein Bier', counts: true },
      { id: 'traube', name: 'Traubensaft', emoji: '🍇', price: 2, text: 'Alkoholfrei, füllt nur die Blase', counts: false },
    ],
  },
};

/** Tanzfläche vor der Bühne im Festzelt (Kacheln). */
export const DANCE_FLOOR = { x0: 9, y0: 12.5, x1: 23, y1: 16 };

export const JOBS: { id: string; game: StationGame; name: string; map: MapId; x: number; y: number }[] = [
  { id: 'zapfen', game: 'zapfen', name: 'Job: Bier zapfen', map: 'brasserie', x: 8.5, y: 9.5 },
  { id: 'spuelen', game: 'spuelen', name: 'Job: Gläser spülen', map: 'zelt', x: 10.5, y: 3.5 },
  { id: 'fischjob', game: 'fischjob', name: 'Job: Fischbrötchen verkaufen', map: 'stadt', x: 14.5, y: 30.5 },
];
export const isJob = (g: StationGame) => JOBS.some((j) => j.game === g);

const rnd = ([a, b]: number[]) => a + Math.floor(Math.random() * (b - a + 1));

export const ITEM_INFO: Record<ItemKind, { name: string; text: string; emoji: string }> = {
  bier: { name: 'Bier', text: 'Austrinken, dann zählt es', emoji: '🍺' },
  kurzer: { name: 'Kurzer', text: 'Zählt sofort wie zwei Biere', emoji: '🥃' },
  fisch: { name: 'Fischbrötchen', text: 'Schneller für 30 Sekunden', emoji: '🐟' },
  gyros: { name: 'Penne-Gyros', text: 'Richtig schnell für 12 Sekunden', emoji: '🍝' },
  charly: { name: 'Charly', text: 'Du trinkst 3 Minuten lang doppelt so schnell', emoji: '✨' },
  mett: { name: 'Mettbrötchen', text: 'Eine Minute keine Strafen', emoji: '🥖' },
  pommes: { name: 'Pommes rot-weiß', text: 'Saugt auf: Blase 3 Striche leerer', emoji: '🍟' },
  wasser: { name: 'Niete: Wasser', text: 'Zählt nicht, muss aber raus', emoji: '💧' },
  alster: { name: 'Niete: Alster', text: 'Sieht aus wie Bier, zählt aber nicht und muss trotzdem raus', emoji: '🍋' },
  cola: { name: 'Niete: Cola', text: 'Zählt nicht, muss aber raus', emoji: '🥤' },
  fanta: { name: 'Niete: Fanta', text: 'Zählt nicht, muss aber raus', emoji: '🍊' },
  runde: { name: 'Spendierrunde', text: 'Alle in deiner Nähe trinken auf deine Rechnung', emoji: '🍻' },
  vape: { name: 'Vape', text: '45 Sekunden im Nebel, dazu läuft der Vapinator', emoji: '💨' },
};

export interface Actor {
  /** Gildepunkte dieser Runde (zusätzlich zu den Bieren) */
  points: number;
  /** gelaufene Strecke für Punkte (Kacheln) */
  walked: number;
  /** die laufende Niete kostet Punkte */
  nieteMalus?: boolean;
  id: string;
  name: string;
  look: Look;
  map: MapId;
  x: number;
  y: number;
  dir: number;
  moving: boolean;
  anim: number;
  beers: number;
  /** verbleibende Trinkzeit (ms), 0 = trinkt nicht */
  drinking: number;
  drinkTotal: number;
  /** trinkt gerade eine Niete */
  niete: boolean;
  bladder: number;
  /** Schickeria-Taler */
  taler: number;
  fx: Partial<Record<'fisch' | 'gyros' | 'charly' | 'mett' | 'rose' | 'vape' | 'dance' | 'pegel' | 'eis' | 'cage', number>>; // läuft ab um (Zeit)
  /** Farben der Eiskugeln, solange man ein Eis trägt */
  eisKugeln?: string[];
  peeUntil: number;
  caughtUntil: number;
  doorCooldown: number;
  /** durch welche Tür man hineinging (Index in DOORS) */
  entry: number;
  bot?: { path: { x: number; y: number }[]; think: number; target?: string };
  remote?: boolean;
}

export interface Toast {
  id: number;
  text: string;
  sub?: string;
  emoji?: string;
  until: number;
  bad?: boolean;
}

export type RoundPhase = 'free' | 'countdown' | 'running' | 'ended';

const BOT_NAMES = ['Hinni', 'Gesche', 'Kalle', 'Meike', 'Fietje', 'Swantje'];

let toastId = 0;

/** Gildepunkte gesamt: gesammelte Punkte plus Punkte für jedes Bier. Danach wird der Gildekönig bestimmt. */
export const score = (a: { points: number; beers: number }) => a.points + a.beers * RULES.ptBier;

/** Willkürliche Beschuldigungen des Gilderichters. */
export const CHARGES = [
  'Zylinder nicht vorschriftsmäßig gerade getragen',
  'Bier mit der falschen Hand gehalten',
  'Zu laut „Prost“ gerufen',
  'Zu leise „Prost“ gerufen',
  'Beim Spielmannszug aus dem Takt geraten',
  'Blume am Hut welkt',
  'Verdacht auf Alster',
  'Schuhe nicht geputzt',
  'Ohne Erlaubnis gelacht',
  'Dem Ordnungsamt zu freundlich zugewunken',
  'Fischbrötchen ohne Zwiebeln bestellt',
  'Die Gildeuhr nicht gegrüßt',
  'Unerlaubtes Schunkeln',
  'Krawatte statt Fliege',
  'Beim Glockenspiel weggeschaut',
];

export class Game {
  self: Actor;
  bots: Actor[] = [];
  toasts: Toast[] = [];
  phase: RoundPhase = 'free';
  lastRoundId = 0;
  standings: { id: string; name: string; look: Look; beers: number; points: number; me: boolean }[] | null = null;
  private pendingClaims = new Set<string>();

  constructor(
    public net: Net,
    profile: { name: string; look: Look },
    opts: { bots: number },
  ) {
    const sp = MAPS.stadt.spawn;
    this.self = mkActor(net.uid, profile.name, profile.look, 'stadt', sp.x, sp.y);
    for (let i = 0; i < opts.bots; i++) {
      const look: Look = { g: i === 2 ? 'o' : i === 3 ? 's' : i % 2 ? 'w' : 'm', flower: (i * 2 + 1) % 5, hair: (i * 3 + 1) % 5, skin: i % 4 };
      const pos = [[20, 30], [40, 14], [60, 42], [25, 46], [12, 20], [70, 58]][i % 6];
      const b = mkActor('bot' + i, BOT_NAMES[i % BOT_NAMES.length], look, 'stadt', pos[0] + 0.5, pos[1] + 0.5);
      b.bot = { path: [], think: 0 };
      this.bots.push(b);
    }
    net.onEvent = (ev) => this.onEvent(ev);
  }

  now() {
    return this.net.now();
  }

  /** Alle Figuren, die dieses Gerät kennt (inkl. andere Spieler über das Netz). */
  remoteActors(): Actor[] {
    const out: Actor[] = [];
    for (const [id, p] of this.net.others) {
      const s = this.smooth.get(id);
      const x = s && s.m === p.m ? s.x : p.x;
      const y = s && s.m === p.m ? s.y : p.y;
      out.push({ ...mkActor(id, p.n, p.l, p.m, x, y), dir: p.d, moving: !!p.mv, anim: s?.anim ?? 0, beers: p.b, points: p.pt ?? 0, drinking: p.h ? 1 : 0, fx: { ...(p.v ? { vape: p.v } : {}), ...(p.dn ? { dance: Number.MAX_SAFE_INTEGER } : {}), ...(p.ei ? { eis: p.ei } : {}), ...(p.kf ? { cage: p.kf } : {}) }, eisKugeln: p.ek ? p.ek.split(',') : undefined, remote: true });
    }
    return out;
  }

  /** Andere Spieler kommen nur 8× pro Sekunde: weich hinterherziehen, damit sie nicht springen. */
  private smooth = new Map<string, { m: string; x: number; y: number; anim: number }>();
  private smoothRemotes(dt: number) {
    const f = Math.min(1, dt / 110);
    for (const [id, p] of this.net.others) {
      const s = this.smooth.get(id);
      if (!s || s.m !== p.m || Math.hypot(s.x - p.x, s.y - p.y) > 4) {
        this.smooth.set(id, { m: p.m, x: p.x, y: p.y, anim: 0 });
        continue;
      }
      s.x += (p.x - s.x) * f;
      s.y += (p.y - s.y) * f;
      s.anim = p.mv ? s.anim + dt : 0;
    }
    for (const id of this.smooth.keys()) if (!this.net.others.has(id)) this.smooth.delete(id);
  }

  toast(text: string, sub?: string, emoji?: string, bad = false) {
    this.toasts.push({ id: ++toastId, text, sub, emoji, until: Date.now() + 2600, bad });
    if (this.toasts.length > 2) this.toasts.shift();
  }

  isAvailable(s: Slot) {
    return !this.pendingClaims.has(s.id) && this.now() - this.net.takenAt(s.id) >= s.respawn;
  }

  /* ------------------------------------------------------------ */

  update(dt: number, input: { x: number; y: number }) {
    const now = this.now();
    this.updateRound(now);
    this.updateCouple();
    if (Math.hypot(input.x, input.y) > 0.15) {
      this.lastInput = now;
      // Wer losläuft, hört auf zu tanzen
      if (this.self.fx.dance) delete this.self.fx.dance;
    }
    const partner = this.partner();
    const inp = partner ? this.coupledInput(this.self, partner, input) : this.pegel(input, now);
    this.step(this.self, inp, dt, now, RULES.speed);
    for (const b of this.bots) {
      const hooked = this.couple.with === b.id;
      this.step(b, hooked ? this.coupledInput(b, this.self, { x: 0, y: 0 }) : this.botInput(b, now, dt), dt, now, hooked ? RULES.speed * 1.1 : RULES.botSpeed);
    }
    if (this.self.fx.dance) {
      this.danceMs += dt;
      while (this.danceMs >= RULES.ptDanceMs) {
        this.danceMs -= RULES.ptDanceMs;
        this.addPoints(this.self, 1);
      }
    }
    this.patrol(now);
    this.judge(now);
    this.botGifts();
    this.botBox();
    this.updateParade(now, dt);
    this.smoothRemotes(dt);
    this.toasts = this.toasts.filter((t) => t.until > Date.now());
    const s = this.self;
    const c = this.couple;
    const msg: RemotePlayer = { n: s.name, l: s.look, m: s.map, x: round2(s.x), y: round2(s.y), d: s.dir, mv: s.moving ? 1 : 0, b: s.beers, pt: s.points, h: s.drinking > 0 ? 1 : 0, t: now };
    // Firebase mag kein undefined: nur gesetzte Felder mitschicken
    if (c.req) msg.q = c.req;
    if (c.with && !this.isBot(c.with)) msg.c = c.with;
    if (c.no && c.noUntil > Date.now()) msg.no = c.no;
    if (c.with) msg.li = this.lastInput;
    if (s.fx.vape && s.fx.vape > now) msg.v = s.fx.vape;
    if (s.fx.dance) msg.dn = 1;
    if (s.fx.cage && s.fx.cage > now) msg.kf = s.fx.cage;
    if (s.fx.eis && s.fx.eis > now && s.eisKugeln) {
      msg.ei = s.fx.eis;
      msg.ek = s.eisKugeln.join(',');
    }
    this.net.push(msg);
  }

  /* ------------------------------------------------------------ */
  /* Jahrmarktsbuden und Spielmannszug                               */
  /* ------------------------------------------------------------ */

  /** Spielmannszug: Ansage, wenn er losgeht, und Freibier fürs Mitlaufen. */
  paradeAlong = 0;
  private paradeSeen = -1;
  private paradePaid = -1;
  private updateParade(now: number, dt: number) {
    const p = paradeAt(now);
    if (!p) return;
    if (p.marchers.length && this.paradeSeen !== p.id) {
      this.paradeSeen = p.id;
      this.paradeAlong = 0;
      this.toast('Der Spielmannszug kommt!', 'Lauf ein Stück mit, dann gibt es Freibier', '🥁');
    }
    const a = this.self;
    if (!p.marchers.length || a.map !== 'stadt' || this.paradePaid === p.id) return;
    if (paradeDistance(now, a.x, a.y) <= PARADE_RULES.alongRadius) this.paradeAlong += dt;
    if (this.paradeAlong >= PARADE_RULES.alongMs) {
      this.paradePaid = p.id;
      if (this.counts()) a.beers += 1;
      this.addPoints(a, RULES.ptParade);
      this.toast('Mitgelaufen!', `Freibier vom Spielmannszug: +1 Bier, +${RULES.ptParade} ⭐`, '🎺');
    }
  }

  /* ------------------------------------------------------------ */
  /* Einhaken: zwei Spieler laufen zusammen und bleiben im Video-Chat */
  /* ------------------------------------------------------------ */

  private lastInput = 0;
  couple = { req: null as string | null, with: null as string | null, since: 0, no: null as string | null, noUntil: 0 };
  private follow = { key: '', at: 0, path: [] as { x: number; y: number }[] };

  private isBot(id: string) {
    return this.bots.some((b) => b.id === id);
  }
  private nameOf(id: string) {
    return this.net.others.get(id)?.n ?? this.bots.find((b) => b.id === id)?.name ?? '?';
  }

  /** Die Figur, mit der man eingehakt ist (andere Spieler geglättet). */
  partner(): Actor | null {
    const id = this.couple.with;
    if (!id) return null;
    return this.bots.find((b) => b.id === id) ?? this.remoteActors().find((a) => a.id === id) ?? null;
  }

  /** Mitspieler in der Nähe, bei denen man sich einhaken kann. */
  nearbyForCouple(): { id: string; name: string }[] {
    const me = this.self;
    return [...this.bots, ...this.remoteActors()]
      .filter((a) => a.map === me.map && a.id !== this.couple.with && Math.hypot(a.x - me.x, a.y - me.y) <= RULES.coupleNear)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
      .map((a) => ({ id: a.id, name: a.name }));
  }

  /** Wer gerade fragt, ob er sich bei mir einhaken darf. */
  incomingCouple(): { id: string; name: string }[] {
    if (this.couple.with) return [];
    const out: { id: string; name: string }[] = [];
    for (const [id, p] of this.net.others) if (p.q === this.net.uid && !(this.couple.no === id && this.couple.noUntil > Date.now())) out.push({ id, name: p.n });
    return out;
  }

  requestCouple(id: string) {
    if (this.isBot(id)) {
      this.hook(id);
      return;
    }
    const p = this.net.others.get(id);
    if (p?.q === this.net.uid) return this.hook(id); // fragt schon selbst: direkt einhaken
    this.couple.req = id;
  }
  cancelCouple() {
    this.couple.req = null;
  }
  acceptCouple(id: string) {
    this.hook(id);
  }
  declineCouple(id: string) {
    this.couple.no = id;
    this.couple.noUntil = Date.now() + 6000;
  }
  releaseCouple() {
    if (!this.couple.with) return;
    this.toast('Ausgehakt', `Du läufst wieder allein`, '👋');
    this.couple.with = null;
    this.couple.req = null;
  }
  private hook(id: string) {
    this.couple.with = id;
    this.couple.req = null;
    this.couple.since = Date.now();
    this.follow.key = '';
    this.toast(`Eingehakt mit ${this.nameOf(id)}`, 'Ihr lauft zusammen und hört euch überall', '🔗');
  }

  private updateCouple() {
    const c = this.couple;
    const me = this.net.uid;
    if (c.req) {
      const p = this.net.others.get(c.req);
      if (!p) c.req = null;
      else if (p.c === me || p.q === me) this.hook(c.req);
      else if (p.no === me) {
        this.toast(`${p.n} möchte gerade nicht`, undefined, '🙅');
        c.req = null;
      }
    }
    if (c.with && !this.isBot(c.with)) {
      const p = this.net.others.get(c.with);
      // Der andere hat sich gelöst (kurze Schonfrist, bis seine Antwort durchs Netz ist)
      if (!p || (p.c !== me && Date.now() - c.since > 4000)) {
        this.toast(p ? `${p.n} hat sich ausgehakt` : 'Ausgehakt', undefined, '👋');
        c.with = null;
      }
    }
    if (c.with && this.isBot(c.with) && !this.bots.some((b) => b.id === c.with)) c.with = null;
  }

  /** Steuerung, wenn man eingehakt ist: Wer selbst nicht steuert, läuft dem anderen hinterher. */
  private coupledInput(a: Actor, p: Actor, input: { x: number; y: number }) {
    const len = Math.hypot(input.x, input.y);
    // Wer zuletzt selbst gelaufen ist, führt; der andere läuft hinterher (Bots folgen immer)
    const leads = a === this.self && p.remote && (this.net.others.get(p.id)?.li ?? 0) < this.lastInput;
    if (p.map === a.map) {
      const dx = a.x - p.x;
      const dy = a.y - p.y;
      const d = Math.hypot(dx, dy);
      if (len > 0.15) {
        // selbst steuern, aber nicht weiter weg als erlaubt
        if (d > RULES.coupleMax) {
          const dot = (input.x * dx + input.y * dy) / d;
          if (dot > 0) return { x: input.x - (dot * dx) / d, y: input.y - (dot * dy) / d };
        }
        return input;
      }
      if (d <= RULES.coupleFollow || (leads && d <= RULES.coupleMax)) return { x: 0, y: 0 };
      return this.walkTo(a, Math.floor(p.x), Math.floor(p.y), p.x, p.y);
    }
    if (len > 0.15 || leads) return input;
    // Der andere ist drinnen oder draußen: durch die passende Tür hinterher
    const map = MAPS[a.map];
    const via = (to: string) => (STAIRS[to] && !DOORS.some((d) => d.to === to) ? STAIRS[to] : to);
    if (a.map === 'stadt') {
      const door = DOORS.find((d) => d.to === via(p.map));
      if (door) return this.walkTo(a, door.x, door.y);
    } else if (STAIRS[a.map] === p.map) {
      let st: { x: number; y: number } | null = null;
      map.tiles.forEach((r, y) => r.forEach((c, x) => c === 'L' && !st && (st = { x, y })));
      if (st) return this.walkTo(a, (st as { x: number }).x, (st as { y: number }).y);
    } else {
      const e = nearestExit(map, a.x, a.y);
      if (e) return this.walkTo(a, e.x, e.y);
    }
    return { x: 0, y: 0 };
  }

  /** Auf kürzestem Weg zu einer Kachel laufen (Weg wird gelegentlich neu berechnet). */
  private walkTo(a: Actor, tx: number, ty: number, fx = tx + 0.5, fy = ty + 0.5) {
    const map = MAPS[a.map];
    const key = `${a.id}:${a.map}:${tx},${ty}`;
    const st = a.bot ? (a.bot as { follow?: { key: string; at: number; path: { x: number; y: number }[] } }) : null;
    const f = st ? (st.follow ??= { key: '', at: 0, path: [] }) : this.follow;
    const t = Date.now();
    if (f.key !== key || t - f.at > 700) {
      f.key = key;
      f.at = t;
      const { prev, dist } = bfs(map, Math.floor(a.x), Math.floor(a.y));
      f.path = dist[ty * map.w + tx] >= 0 ? pathTo(map, prev, tx, ty).slice(1) : [];
    }
    while (f.path.length) {
      const n = f.path[0];
      const last = f.path.length === 1;
      const dx = (last ? fx : n.x + 0.5) - a.x;
      const dy = (last ? fy : n.y + 0.5) - a.y;
      if (Math.hypot(dx, dy) < 0.15) {
        f.path.shift();
        continue;
      }
      return { x: dx, y: dy };
    }
    return { x: fx - a.x, y: fy - a.y };
  }

  private updateRound(now: number) {
    const m = this.net.meta;
    let phase: RoundPhase = 'free';
    // In der gemeinsamen Welt bleibt die letzte Runde in meta stehen: nur kurz nach ihrem Ende gilt sie als beendet,
    // danach (und für alle, die später kommen) ist wieder freies Spiel und Biere zählen weiter.
    if (m.roundId && m.roundStart && m.roundEnd && now < m.roundEnd + RULES.endedMs) phase = now < m.roundStart ? 'countdown' : now < m.roundEnd ? 'running' : 'ended';
    if (phase === 'running' && this.lastRoundId !== m.roundId) {
      this.lastRoundId = m.roundId!;
      this.standings = null;
      for (const a of [this.self, ...this.bots]) {
        a.beers = 0;
        a.taler = RULES.startTaler;
        a.bladder = 0;
        a.drinking = 0;
        a.fx = {};
        a.points = 0;
        a.walked = 0;
        this.pegelBase = 0;
        this.uhrBesucht = false;
        this.boxScores.clear();
        a.peeUntil = 0;
      }
      this.toast('Los geht’s!', `Trink so viele Biere wie möglich. Du hast ${RULES.startTaler} Taler`, '🍺');
    }
    if (phase === 'ended' && this.phase === 'running') this.snapshotStandings();
    if (phase === 'ended' && !this.standings && this.lastRoundId === m.roundId) this.snapshotStandings();
    this.phase = phase;
  }

  private snapshotStandings() {
    const all = [this.self, ...this.bots, ...this.remoteActors()];
    this.standings = all
      .map((a) => ({ id: a.id, name: a.name, look: a.look, beers: a.beers, points: score(a), me: a === this.self }))
      .sort((a, b) => b.points - a.points || b.beers - a.beers);
  }

  private counts() {
    return this.phase !== 'ended';
  }

  private speedOf(a: Actor, now: number, base: number) {
    let v = base;
    const boost = Math.max(a.fx.gyros && a.fx.gyros > now ? RULES.gyrosBoost : 1, a.fx.fisch && a.fx.fisch > now ? RULES.fischBoost : 1);
    v *= boost;
    if (a.drinking > 0) v *= RULES.drinkSlow;
    return v;
  }

  private step(a: Actor, input: { x: number; y: number }, dt: number, now: number, base: number) {
    const map = MAPS[a.map];
    // Pinkelpause oder Käfig: steht still
    if (a.peeUntil > now || (a.fx.cage ?? 0) > now) {
      a.moving = false;
      return;
    }
    if (a.peeUntil && a.peeUntil <= now) {
      a.peeUntil = 0;
      a.bladder = 0;
      if (a === this.self) this.toast('Erleichtert!', 'Weiter geht’s', '😌');
    }

    let ix = input.x;
    let iy = input.y;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    a.moving = len > 0.15;
    if (a.moving) {
      const v = this.speedOf(a, now, base) * Math.min(1, len) * (dt / 1000);
      const nx = a.x + ix * v;
      const ny = a.y + iy * v;
      const ox = a.x;
      const oy = a.y;
      if (canStand(map, nx, a.y)) a.x = nx;
      if (canStand(map, a.x, ny)) a.y = ny;
      if (!a.remote) {
        // In der Stadt zählt die Strecke voll, drinnen sind die Kacheln doppelt so groß
        a.walked += Math.hypot(a.x - ox, a.y - oy) * (map.style === 'stadt' ? 1 : 0.5);
        while (a.walked >= RULES.ptWalkTiles) {
          a.walked -= RULES.ptWalkTiles;
          this.addPoints(a, 1);
        }
      }
      a.dir = Math.abs(ix) > Math.abs(iy) ? (ix < 0 ? 1 : 2) : iy < 0 ? 3 : 0;
      a.anim += dt;
    } else a.anim = 0;

    // Trinken
    if (a.drinking > 0) {
      a.drinking -= dt;
      if (a.drinking <= 0) {
        a.drinking = 0;
        if (this.counts() && !a.niete) a.beers++;
        if (!(a.fx.mett && a.fx.mett > now)) a.bladder++;
        if (a === this.self) {
          const full = a.bladder >= RULES.bladder ? 'Blase voll: ab zur Toilette' : undefined;
          if (a.niete && a.nieteMalus) this.addPoints(a, RULES.ptNiete);
          if (a.niete) this.toast('Leer. Leider kein Bier', a.nieteMalus ? `${RULES.ptNiete} ⭐${full ? ' · ' + full : ''}` : full, '😕', !!full || !!a.nieteMalus);
          else this.toast(`${a.beers}. Bier!`, full, '🍺', !!full);
        } else if (a.niete && a.nieteMalus) this.addPoints(a, RULES.ptNiete);
        a.nieteMalus = false;
      }
    }

    // Toilette: mit voller Blase geht es automatisch, sonst per Knopf (pee())
    if (a.bladder >= RULES.bladder && a.drinking === 0 && this.atWc(a)) {
      this.startPee(a, now);
      return;
    }

    // Türen
    a.doorCooldown = Math.max(0, a.doorCooldown - dt);
    if (a.doorCooldown === 0) {
      const t = tileAt(map, a.x, a.y);
      if (a.map === 'stadt' && t === 'D') {
        const di = DOORS.findIndex((d) => d.x === Math.floor(a.x) && d.y === Math.floor(a.y));
        const d = DOORS[di];
        if (d) {
          a.entry = di;
          const sp = interiorSpawn(d);
          a.map = d.to;
          a.x = sp.x;
          a.y = sp.y;
          a.dir = sp.y < MAPS[d.to].h / 2 ? 0 : 3;
          a.doorCooldown = 400;
          if (a.bot) a.bot.path = [];
        }
      } else if (a.map !== 'stadt' && t === 'L' && STAIRS[a.map]) {
        const to = STAIRS[a.map];
        const sp = stairSpawn(to);
        a.map = to;
        a.x = sp.x;
        a.y = sp.y;
        a.dir = 3;
        a.doorCooldown = 600;
        if (a.bot) a.bot.path = [];
      } else if (a.map !== 'stadt' && t === 'E') {
        const d = exitDoor(a.map, a.x, a.y) ?? { x: Math.floor(MAPS.stadt.spawn.x), y: Math.floor(MAPS.stadt.spawn.y), ox: 0, oy: 1 };
        a.map = 'stadt';
        a.x = d.x + 0.5 + d.ox * 1.1;
        a.y = d.y + 0.5 + d.oy * 1.1;
        a.dir = d.ox < 0 ? 1 : d.ox > 0 ? 2 : d.oy > 0 ? 0 : 3;
        a.doorCooldown = 400;
        if (a.bot) a.bot.path = [];
      }
    }

    // Gegenstände
    for (const s of SLOTS) {
      if (s.map !== a.map) continue;
      const reach = walkable(map, s.x, s.y) ? 0.75 : 1.25;
      if (Math.abs(s.x - a.x) > reach || Math.abs(s.y - a.y) > reach + 0.2) continue;
      if (s.shop && !a.bot) continue; // kaufen geht nur per Knopf
      if (!this.wants(a, s.kind, now) || !this.isAvailable(s)) continue;
      this.take(a, s);
    }
  }

  private wants(a: Actor, kind: ItemKind, now: number) {
    switch (kind) {
      case 'bier':
      case 'wasser':
      case 'cola':
      case 'fanta':
      case 'alster':
        return a.drinking === 0 && a.bladder < RULES.bladder;
      case 'kurzer':
        return a.bladder < RULES.bladder;
      case 'charly':
        return !(a.fx.charly && a.fx.charly > now + 60000);
      case 'pommes':
        return a.bladder >= 3 || (a === this.self && this.pegelLevel() > 0);
      case 'vape':
        return !(a.fx.vape && a.fx.vape > now);
      default:
        return true;
    }
  }

  private take(a: Actor, s: Slot, onFail?: () => void) {
    const net = this.net;
    if (!this.net.online) {
      if ((net as LocalNet).claimSync(s.id, s.respawn)) this.apply(a, s.kind);
      else onFail?.();
      return;
    }
    this.pendingClaims.add(s.id);
    net.claim(s.id, s.respawn).then((ok) => {
      this.pendingClaims.delete(s.id);
      if (ok) this.apply(a, s.kind);
      else onFail?.();
    });
  }

  /* ------------------------------------------------------------ */
  /* Schickeria-Taler: kaufen, Stationen, Geschenke                  */
  /* ------------------------------------------------------------ */

  /** Verkaufsstelle, an der man gerade steht. */
  shopNear(): { slot: Slot; price: number; why: string } | null {
    const a = this.self;
    const now = this.now();
    if (a.peeUntil > now) return null;
    const map = MAPS[a.map];
    let best: { slot: Slot; d: number } | null = null;
    for (const s of SLOTS) {
      if (!s.shop || s.map !== a.map || !this.isAvailable(s)) continue;
      const reach = walkable(map, s.x, s.y) ? 1 : 1.5;
      const d = Math.hypot(s.x - a.x, s.y - a.y);
      if (d > reach || (best && best.d <= d)) continue;
      best = { slot: s, d };
    }
    if (!best) return null;
    const s = best.slot;
    const price = PRICES[s.kind];
    let why = '';
    if (a.taler < price) why = 'Zu wenig Taler';
    else if (!this.wants(a, s.kind, now)) why = a.bladder >= RULES.bladder ? 'Erst aufs Klo' : a.drinking > 0 ? 'Erst austrinken' : 'Gerade nicht';
    return { slot: s, price, why };
  }

  buy(s: Slot) {
    const a = this.self;
    const price = PRICES[s.kind];
    if (a.taler < price || !this.wants(a, s.kind, this.now()) || !this.isAvailable(s)) return;
    a.taler -= price;
    this.take(a, s, () => {
      a.taler += price;
      this.toast('Zu spät, schon weg', 'Taler zurück', '🙈', true);
    });
  }

  private stationUntil = new Map<string, number>();
  /** Sekunden bis ein Spiel oder Job wieder geht (0 = sofort). */
  wait(id: string) {
    return Math.max(0, Math.ceil(((this.stationUntil.get(id) ?? 0) - Date.now()) / 1000));
  }

  /** Spiele, Bank und Job, an denen man gerade steht. */
  stationsNear(): Station[] {
    const a = this.self;
    if (a.peeUntil > this.now()) return [];
    const job = JOBS.find((j) => j.map === a.map && Math.hypot(a.x - j.x, a.y - j.y) <= 1.4);
    if (job) return [{ id: job.id, game: job.game, name: job.name, cost: 0, wait: this.wait(job.id) }];
    const spot = SPOTS.find((j) => j.map === a.map && Math.hypot(a.x - j.x, a.y - j.y) <= 1.4);
    if (spot) return [{ id: spot.id, game: spot.game, name: spot.name, cost: spot.cost, wait: this.wait(spot.id) }];
    if (a.map !== 'stadt') return [];
    for (const b of BUILDINGS) {
      if (!b.game || !b.door) continue;
      const f = doorDir(b, b.door);
      if (Math.hypot(b.door.x + 0.5 + f.ox * 0.9 - a.x, b.door.y + 0.5 + f.oy * 0.9 - a.y) > 1.5) continue;
      if (b.game === 'eis') return [{ id: 'eis', game: 'eis', name: 'Eisdiele', cost: 0, wait: 0 }];
      if (b.game === 'bank')
        return [
          { id: 'bank-rad', game: 'rad', name: 'Glücksrad', cost: 0, wait: this.wait('bank-rad') },
          { id: 'bank-quiz', game: 'quiz', name: 'Quiz', cost: 0, wait: this.wait('bank-quiz') },
        ];
      return [{ id: b.id, game: b.game, name: b.name, cost: RULES.boothCost, wait: this.wait(b.id) }];
    }
    return [];
  }

  /** Einsatz zahlen; false, wenn das Geld nicht reicht. */
  startStation(st: Station) {
    if (st.wait > 0) return false;
    if (st.game === 'gildeuhr') this.visitUhr();
    if (this.self.taler < st.cost) {
      this.toast('Zu wenig Taler', `Einsatz ${st.cost} Taler. Geld gibt es an der V-Bank`, '🪙', true);
      return false;
    }
    this.self.taler -= st.cost;
    return true;
  }

  /** Ergebnis einer Station. amount: Betrag vom Glücksrad oder Güte beim Zapfen (0 bis 1). */
  stationResult(st: Station, won: boolean, amount = 0) {
    const a = this.self;
    const cool = st.game === 'rad' || st.game === 'quiz' ? RULES.bankCooldown : isJob(st.game) ? RULES.jobCooldown : st.game === 'friseur' ? RULES.friseurCooldown : RULES.boothCooldown;
    this.stationUntil.set(st.id, Date.now() + cool);
    if (won && !(st.game === 'rad' && amount <= 0)) this.addPoints(a, RULES.ptMinigame);
    const pay = (n: number, text: string, emoji: string) => {
      a.taler += n;
      this.toast(text, `+${n} Taler`, emoji);
    };
    switch (st.game) {
      case 'friseur':
        this.addPoints(a, RULES.ptFriseur);
        this.toast('Frisch geschnitten!', `+${RULES.ptFriseur} ⭐ Bonuspunkte`, '💈');
        return;
      case 'rad':
        if (amount > 0) pay(amount, 'Glücksrad', '🎡');
        else if (amount === -3) {
          if (this.counts()) a.beers = Math.max(0, a.beers - 2);
          this.toast('Niete!', '2 Bier Abzug', '💸', true);
        } else {
          this.apply(a, amount === -1 ? 'wasser' : 'cola');
          this.toast('Niete!', amount === -1 ? 'Ein Wasser auf ex, das füllt die Blase' : 'Eine Cola auf ex, das füllt die Blase', amount === -1 ? '💧' : '🥤', true);
        }
        return;
      case 'quiz':
        if (won) pay(rnd(RULES.bankWin), 'Richtig!', '🧠');
        else this.toast('Leider falsch', 'In 2 Minuten nochmal', '🤔', true);
        return;
      case 'zapfen':
      case 'spuelen':
      case 'fischjob': {
        const n = Math.round(RULES.jobWin[0] + (RULES.jobWin[1] - RULES.jobWin[0]) * amount);
        const good = { zapfen: ['Perfekt gezapft!', 'Gut gezapft', '🍺'], spuelen: ['Blitzblank!', 'Gläser sauber', '✨'], fischjob: ['Bester Verkäufer!', 'Gut verkauft', '🐟'] }[st.game];
        const bad = { zapfen: 'Daneben gezapft', spuelen: 'Zu viele Gläser dreckig', fischjob: 'Kaum was verkauft' }[st.game];
        if (won) pay(n, amount > 0.85 ? good[0] : good[1], good[2]);
        else this.toast(bad, 'In einer Minute nochmal', '😅', true);
        return;
      }
      default:
        if (!won) {
          this.toast(st.game === 'dosen' ? 'Nicht alle Dosen gefallen' : st.game === 'werfen' ? 'Zu wenig im Container' : st.game === 'box' ? 'Zu schwach für Taler' : 'Daneben', 'In 45 Sekunden nochmal', '😅');
          return;
        }
        a.taler += rnd(RULES.boothWin);
        if (st.game === 'box') {
          this.toast('Bombenschlag!', 'Gewinn in Talern', '🥊');
        } else if (st.game === 'werfen') {
          this.toast('Scheppert schön!', 'Gewinn in Talern', '🍾');
        } else if (st.game === 'dosen') {
          if (this.counts()) a.beers += RULES.kurzer;
          this.toast('Alle Dosen weg!', `Gewinn in Talern und ein Kurzer aufs Haus: +${RULES.kurzer} Bier`, '🥃');
        } else {
          a.fx.rose = this.now() + RULES.roseMs;
          this.toast('Volltreffer! Taler und eine Rose', '30 Sekunden lässt dich das Ordnungsamt in Ruhe', '🌹');
        }
    }
  }

  private atWc(a: Actor) {
    return MAPS[a.map].wc.some((w) => Math.hypot(w.x - a.x, w.y - a.y) < 1.4);
  }
  private startPee(a: Actor, now: number) {
    a.peeUntil = now + RULES.peeMs;
    a.moving = false;
    if (a === this.self) this.toast('Pinkelpause', '4 Sekunden …', '🚻');
  }
  /** Am Klo und etwas in der Blase: dann darf man auch vor der 10 schon gehen. */
  canPee() {
    const a = this.self;
    return a.bladder > 0 && a.drinking === 0 && a.peeUntil <= this.now() && this.atWc(a);
  }
  pee() {
    if (this.canPee()) this.startPee(this.self, this.now());
  }

  /** Bots geben ab und zu ein Bier aus, wenn man neben ihnen steht. */
  private nextGift = Date.now() + 30000;
  private botGifts() {
    if (!this.bots.length || Date.now() < this.nextGift) return;
    const me = this.self;
    const near = this.bots.filter((b) => b.map === me.map && Math.hypot(b.x - me.x, b.y - me.y) <= 4);
    if (!near.length || !this.wants(me, 'bier', this.now())) return;
    const b = near[Math.floor(Math.random() * near.length)];
    this.nextGift = Date.now() + rnd(RULES.giftEvery);
    this.apply(me, 'bier');
    this.toast(`${b.name} gibt dir ein Bier aus!`, 'Prost!', '🍻');
  }

  private apply(a: Actor, kind: ItemKind) {
    const now = this.now();
    const me = a === this.self;
    const info = ITEM_INFO[kind];
    switch (kind) {
      case 'bier':
        a.drinkTotal = a.fx.charly && a.fx.charly > now ? RULES.drinkMs * RULES.charlyFactor : RULES.drinkMs;
        a.drinking = a.drinkTotal;
        a.niete = false;
        return;
      case 'wasser':
      case 'cola':
      case 'fanta':
      case 'alster':
        a.drinkTotal = RULES.nieteMs;
        a.drinking = a.drinkTotal;
        a.niete = true;
        a.nieteMalus = true;
        break;
      case 'kurzer':
        if (this.counts()) a.beers += RULES.kurzer;
        break;
      case 'fisch':
        a.fx.fisch = now + RULES.fischMs;
        this.soberUp(a);
        break;
      case 'gyros':
        a.fx.gyros = now + RULES.gyrosMs;
        this.soberUp(a);
        break;
      case 'charly':
        a.fx.charly = now + RULES.charlyMs;
        break;
      case 'mett':
        a.fx.mett = now + RULES.mettMs;
        break;
      case 'pommes':
        a.bladder = Math.max(0, a.bladder - 3);
        this.soberUp(a);
        break;
      case 'vape':
        a.fx.vape = now + RULES.vapeMs;
        break;
      case 'runde':
        this.giveRound(a, me, false);
        return;
    }
    if (me) this.toast(info.name, info.text, info.emoji);
  }

  /** Alle, die eine Runde von a mitbekommen: drinnen der ganze Raum, draußen in der Nähe. */
  private roundMates(a: Actor) {
    return [this.self, ...this.bots, ...this.remoteActors()].filter((o) => o.id !== a.id && o.map === a.map && (a.map !== 'stadt' || Math.hypot(o.x - a.x, o.y - a.y) <= RULES.rundeRadius));
  }

  private giveRound(a: Actor, me: boolean, paid: boolean) {
    const near = this.roundMates(a);
    if (this.counts()) a.beers += paid ? 1 : 1 + near.length;
    this.addPoints(a, near.length * RULES.ptRundePerHead);
    for (const o of near) if (!o.remote && this.counts()) o.beers++;
    if (near.includes(this.self) && !me) this.toast(`${a.name} schmeißt eine Runde!`, '+1 Bier', '🍻');
    if (me && this.net.online) this.net.sendEvent({ type: 'runde', from: a.id, name: a.name, m: a.map, x: a.x, y: a.y });
    if (me && paid) this.toast('Runde geschmissen!', `${near.length} trinken mit, dir zählt 1`, '🍻');
    else if (me) this.toast('Spendierrunde!', near.length ? `${near.length} trinken mit, dir zählen ${1 + near.length}` : 'Leider keiner in der Nähe. Dir zählt 1', '🍻');
  }

  private rundeUntil = 0;
  /** Für den 🍻-Knopf: wie viele trinken mit, was kostet es, geht es gerade? */
  roundInfo() {
    const a = this.self;
    const mates = this.roundMates(a).length;
    const cost = (mates + 1) * RULES.rundePerHead;
    const wait = Math.max(0, Math.ceil((this.rundeUntil - Date.now()) / 1000));
    const why = !mates ? 'Keiner da' : wait ? `wieder in ${wait} s` : a.taler < cost ? 'Zu wenig Taler' : a.drinking > 0 ? 'Erst austrinken' : '';
    return { mates, cost, why };
  }
  throwRound() {
    const r = this.roundInfo();
    if (r.why) {
      this.toast('Runde schmeißen', r.why, '🍻');
      return;
    }
    this.self.taler -= r.cost;
    this.rundeUntil = Date.now() + RULES.rundeCooldown;
    this.giveRound(this.self, true, true);
  }

  /** An der Cocktail- oder Weinbar bestellen. Gibt einen Grund zurück, wenn es nicht geht. */
  order(d: Drink): string {
    const a = this.self;
    const now = this.now();
    if (a.drinking > 0) return 'Erst austrinken';
    if (a.bladder >= RULES.bladder) return 'Blase voll: erst aufs Klo';
    if (a.taler < d.price) return 'Zu wenig Taler';
    a.taler -= d.price;
    a.drinkTotal = RULES.drinkMs;
    a.drinking = a.drinkTotal;
    a.niete = !d.counts;
    a.nieteMalus = false;
    if (d.fx?.pegel) a.fx.pegel = now + d.fx.pegel;
    if (d.fx?.fisch) a.fx.fisch = now + RULES.drinkMs + d.fx.fisch;
    this.toast(d.name, d.text, d.emoji);
    return '';
  }

  /** Eis kaufen: 1 Taler pro Kugel. Eis kühlt den Kopf, solange es hält schwankt nichts. */
  buyIce(farben: string[]): string {
    const a = this.self;
    const kugeln = farben.length;
    if (kugeln > RULES.eisMax) return `Höchstens ${RULES.eisMax} Kugeln`;
    const price = kugeln * RULES.eisPerKugel;
    if (kugeln < 1) return 'Erst eine Sorte aussuchen';
    if (a.taler < price) return 'Zu wenig Taler';
    a.taler -= price;
    a.fx.eis = this.now() + kugeln * RULES.eisMsPerKugel;
    a.eisKugeln = farben;
    this.toast(`${kugeln} ${kugeln === 1 ? 'Kugel' : 'Kugeln'} Eis`, `${Math.round((kugeln * RULES.eisMsPerKugel) / 1000)} Sekunden Eis in der Hand, so lange schwankt nichts`, '🍦');
    return '';
  }

  /** Tanzfläche vor der Bühne im Festzelt */
  onDanceFloor(a: Actor = this.self) {
    return a.map === 'zelt' && a.x >= DANCE_FLOOR.x0 && a.x < DANCE_FLOOR.x1 && a.y >= DANCE_FLOOR.y0 && a.y < DANCE_FLOOR.y1;
  }
  setDancing(on: boolean) {
    if (on && this.onDanceFloor() && this.self.drinking === 0) {
      this.self.fx.dance = 1;
      this.self.moving = false;
    } else delete this.self.fx.dance;
  }

  /** Gildepunkte vergeben (nur während der Runde zählt es). */
  pointsFlash: { n: number; until: number } | null = null;
  addPoints(a: Actor, n: number) {
    if (!this.counts() || !n) return;
    a.points = Math.max(0, a.points + n);
    if (a === this.self) this.pointsFlash = { n: (this.pointsFlash && this.pointsFlash.until > Date.now() ? this.pointsFlash.n : 0) + n, until: Date.now() + 1800 };
  }
  private uhrBesucht = false;
  /** Gildeuhr angeguckt: einmal pro Runde Punkte. */
  visitUhr() {
    if (this.uhrBesucht) return;
    this.uhrBesucht = true;
    this.addPoints(this.self, RULES.ptUhr);
  }
  private danceMs = 0;

  /** Bierstand beim letzten Essen: Gyros, Pommes und Fischbrötchen machen wieder nüchtern. */
  private pegelBase = 0;
  private soberUp(a: Actor) {
    if (a !== this.self) return;
    const was = this.pegelLevel() > 0;
    this.pegelBase = a.beers;
    delete a.fx.pegel;
    if (was) this.toast('Wieder nüchtern', 'Essen hilft: die Steuerung ist wieder ruhig', '😌');
  }

  /* Boxautomat: beste Punkte je Spieler in dieser Runde */
  private boxScores = new Map<string, { name: string; score: number }>();
  boxBoard() {
    return [...this.boxScores.values()].sort((a, b) => b.score - a.score);
  }
  /** Ist dieser Eintrag der eigene? */
  boxScores_has(id: string, r: { name: string; score: number }) {
    return this.boxScores.get(id) === r;
  }
  private addBox(id: string, name: string, score: number) {
    const old = this.boxScores.get(id);
    if (!old || score > old.score) this.boxScores.set(id, { name, score });
  }
  /** Eigener Schlag: eintragen, an die anderen schicken. Gibt zurück, ob es ein neuer Rekord der Runde ist. */
  boxPunch(score: number) {
    const a = this.self;
    const best = this.boxBoard()[0]?.score ?? 0;
    this.addBox(a.id, a.name, score);
    if (this.net.online) this.net.sendEvent({ type: 'box', from: a.id, name: a.name, m: a.map, x: a.x, y: a.y, score });
    return score > best;
  }
  private nextBotBox = Date.now() + 20000;
  private botBox() {
    if (Date.now() < this.nextBotBox || !this.bots.length) return;
    this.nextBotBox = Date.now() + rnd([25000, 60000]);
    const b = this.bots[Math.floor(Math.random() * this.bots.length)];
    this.addBox(b.id, b.name, 300 + Math.floor(Math.random() * 600));
  }

  /** Pegel: ab ein paar Bieren schwankt die Steuerung, mit jedem Bier etwas mehr. */
  pegelLevel() {
    if (this.self.fx.eis && this.self.fx.eis > this.now()) return 0;
    if (this.self.fx.pegel && this.self.fx.pegel > this.now()) return RULES.pegelMax;
    return Math.min(RULES.pegelMax, Math.max(0, this.self.beers - this.pegelBase - RULES.pegelFrom + 1) * RULES.pegelStep);
  }
  private pegel(input: { x: number; y: number }, now: number) {
    const p = this.pegelLevel();
    const len = Math.hypot(input.x, input.y);
    if (!p || len < 0.15) return input;
    const t = now / 1000;
    // Richtung schwankt langsam hin und her, dazu ein leichter Drift zur Seite
    const ang = p * (Math.sin(t * 1.7) * 0.9 + Math.sin(t * 4.3) * 0.35);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const f = 1 - p * 0.25 * (0.5 + 0.5 * Math.sin(t * 2.9));
    return { x: (input.x * c - input.y * s) * f, y: (input.x * s + input.y * c) * f };
  }

  private onEvent(ev: GameEvent) {
    if (ev.type === 'box') {
      if (typeof ev.score === 'number') this.addBox(ev.from, ev.name, ev.score);
      return;
    }
    if (ev.type !== 'runde') return;
    const s = this.self;
    if (s.map === ev.m && (ev.m !== 'stadt' || Math.hypot(s.x - ev.x, s.y - ev.y) <= RULES.rundeRadius + 1)) {
      if (this.counts()) s.beers++;
      this.toast(`${ev.name} schmeißt eine Runde!`, '+1 Bier', '🍻');
    }
  }

  /* ------------------------------------------------------------ */
  /* Ordnungsamt                                                    */
  /* ------------------------------------------------------------ */

  patrols(now = this.now()) {
    const out: { x: number; y: number; dir: number; moving: boolean }[] = [];
    for (let i = 0; i < RULES.patrolCount; i++) {
      const s = (now / 1000) * RULES.patrolSpeed + (i * PATROL_LEN) / RULES.patrolCount;
      out.push({ ...patrolAt(s), moving: true });
    }
    return out;
  }

  private patrol(now: number) {
    const ps = this.patrols(now);
    for (const a of [this.self, ...this.bots]) {
      if (a.map !== 'stadt' || a.caughtUntil > now || a.peeUntil > now) continue;
      if (!ps.some((p) => Math.abs(p.x - a.x) < 0.8 && Math.abs(p.y - a.y) < 0.8)) continue;
      a.caughtUntil = now + RULES.caughtCooldown;
      if (a.fx.mett && a.fx.mett > now) {
        if (a === this.self) this.toast('Ordnungsamt drückt ein Auge zu', 'Dank Mettbrötchen', '🥖');
        continue;
      }
      if (a.fx.rose && a.fx.rose > now) {
        if (a === this.self) this.toast('Ordnungsamt lässt dich laufen', 'Wer eine Rose trägt, ist Gast', '🌹');
        continue;
      }
      const lost = a.drinking > 0 || a.beers > 0;
      if (a.drinking > 0) a.drinking = 0;
      else if (this.counts()) a.beers = Math.max(0, a.beers - 1);
      this.addPoints(a, RULES.ptOrdnungsamt);
      if (a === this.self) this.toast('Ordnungsamt!', `${lost ? 'Ein Bier weg' : 'Kein Bier zu holen'}, ${RULES.ptOrdnungsamt} ⭐`, '🚨', true);
    }
  }

  /* ------------------------------------------------------------ */
  /* Gilderichter                                                   */
  /* ------------------------------------------------------------ */

  /** Richter und zwei Beisitzer: gehen die Streifenrunde in Gegenrichtung, alle sehen sie gleich. */
  judges(now = this.now()) {
    const s0 = -(now / 1000) * RULES.richterSpeed + PATROL_LEN * 0.37;
    const flip = [3, 2, 1, 0];
    return (['richter', 'beisitzer', 'beisitzer'] as const).map((kind, i) => {
      const p = patrolAt(s0 + i * 0.95);
      return { kind, x: p.x, y: p.y, dir: flip[p.dir], moving: true };
    });
  }

  /** Offenes Urteil gegen dich: annehmen (zahlen) oder ablehnen (Käfig). */
  verdict: { charge: string; fine: number; until: number } | null = null;
  private judgedUntil = new Map<string, number>();

  private judge(now: number) {
    if (this.verdict && this.verdict.until <= Date.now()) this.answerVerdict(false);
    const r = this.judges(now)[0];
    for (const a of [this.self, ...this.bots]) {
      if (a.map !== 'stadt' || a.peeUntil > now || (a.fx.cage ?? 0) > now) continue;
      if ((this.judgedUntil.get(a.id) ?? 0) > now) continue;
      if (Math.hypot(r.x - a.x, r.y - a.y) > 1.1) continue;
      if (a === this.self && this.verdict) continue;
      this.judgedUntil.set(a.id, now + RULES.richterCooldown);
      const [lo, hi] = RULES.richterFine;
      const fine = lo + Math.floor(Math.random() * (hi - lo + 1));
      const charge = CHARGES[Math.floor(Math.random() * CHARGES.length)];
      if (a === this.self) {
        if (this.couple.with) this.releaseCouple();
        this.verdict = { charge, fine, until: Date.now() + RULES.richterDecide };
      } else if (a.taler >= fine && Math.random() < 0.6) a.taler -= fine;
      else this.cage(a, now);
    }
  }

  private cage(a: Actor, now: number) {
    a.fx.cage = now + RULES.richterCage;
    a.moving = false;
    if (a.fx.dance) delete a.fx.dance;
  }

  answerVerdict(pay: boolean) {
    const v = this.verdict;
    if (!v) return;
    this.verdict = null;
    const me = this.self;
    if (pay && me.taler >= v.fine) {
      me.taler -= v.fine;
      this.toast('Strafe bezahlt', `${v.fine} Taler an die Gildekasse`, '⚖️');
    } else {
      this.cage(me, this.now());
      this.toast('Eingesperrt!', `${RULES.richterCage / 1000} Sekunden im Käfig`, '🔒', true);
    }
  }

  /* ------------------------------------------------------------ */
  /* Bots (nur in der Probewelt)                                    */
  /* ------------------------------------------------------------ */

  private botInput(b: Actor, now: number, dt: number): { x: number; y: number } {
    const bot = b.bot!;
    bot.think -= dt;
    if (bot.path.length === 0 || bot.think <= 0) {
      bot.think = 1200 + Math.random() * 800;
      bot.path = this.planBot(b, now);
    }
    while (bot.path.length) {
      const p = bot.path[0];
      const dx = p.x + 0.5 - b.x;
      const dy = p.y + 0.5 - b.y;
      if (Math.hypot(dx, dy) < 0.15) {
        bot.path.shift();
        continue;
      }
      return { x: dx, y: dy };
    }
    return { x: 0, y: 0 };
  }

  private planBot(b: Actor, now: number) {
    const map = MAPS[b.map];
    const { dist, prev } = bfs(map, Math.floor(b.x), Math.floor(b.y));
    const d = (x: number, y: number) => (x < 0 || y < 0 ? -1 : dist[y * map.w + x]);
    let best: { cost: number; x: number; y: number } | null = null;
    const consider = (x: number, y: number, cost: number) => {
      if (cost < 0) return;
      const c = cost + Math.random() * 6;
      if (!best || c < best.cost) best = { cost: c, x, y };
    };
    const exitOrDoor = (to: MapId) => {
      if (b.map === 'stadt') {
        const door = DOORS.find((x) => x.to === to);
        return door ? { x: door.x, y: door.y } : { x: -1, y: -1 };
      }
      return nearestExit(map, b.x, b.y) ?? { x: -1, y: -1 };
    };
    if (b.bladder >= RULES.bladder) {
      for (const w of map.wc) {
        const sx = Math.floor(w.x);
        const sy = Math.floor(w.y) + 1;
        if (map.tiles[sy]?.[sx] && d(sx, sy) >= 0) consider(sx, sy, d(sx, sy));
      }
      if (!best && b.map !== 'stadt') {
        const e = exitOrDoor('stadt');
        consider(e.x, e.y, d(e.x, e.y));
      }
      if (!best) for (const to of ['zelt', 'ratskeller'] as MapId[]) {
        const e = exitOrDoor(to);
        consider(e.x, e.y, d(e.x, e.y) + 10);
      }
    } else {
      for (const s of SLOTS) {
        if (!this.wants(b, s.kind, now) || !this.isAvailable(s)) continue;
        if (s.map === b.map) consider(s.stand.x, s.stand.y, d(s.stand.x, s.stand.y) - (s.kind === 'bier' || NIETEN.includes(s.kind) ? 0 : 4));
        else if (b.map === 'stadt' && s.map !== 'stadt') {
          const e = exitOrDoor(s.map);
          consider(e.x, e.y, d(e.x, e.y) + 18);
        } else if (b.map !== 'stadt' && s.map === 'stadt') {
          const e = exitOrDoor('stadt');
          consider(e.x, e.y, d(e.x, e.y) + 25);
        }
      }
    }
    if (!best) {
      // herumschlendern
      for (let i = 0; i < 20; i++) {
        const x = Math.floor(Math.random() * map.w);
        const y = Math.floor(Math.random() * map.h);
        if (d(x, y) > 0) return pathTo(map, prev, x, y).slice(1);
      }
      return [];
    }
    const t = best as { x: number; y: number };
    return pathTo(map, prev, t.x, t.y).slice(1);
  }
}

function mkActor(id: string, name: string, look: Look, map: MapId, x: number, y: number): Actor {
  return { points: 0, walked: 0, id, name, look, map, x, y, dir: 0, moving: false, anim: 0, beers: 0, drinking: 0, drinkTotal: 1, niete: false, bladder: 0, taler: RULES.startTaler, fx: {}, peeUntil: 0, caughtUntil: 0, doorCooldown: 0, entry: -1 };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Füße als kleines Rechteck: passt es auf begehbare Kacheln? */
function canStand(map: (typeof MAPS)[MapId], x: number, y: number) {
  const hw = 0.28;
  return walkable(map, x - hw, y - 0.05) && walkable(map, x + hw, y - 0.05) && walkable(map, x - hw, y + 0.2) && walkable(map, x + hw, y + 0.2);
}
