/**
 * Spiellogik „Gildehausen“: Bewegen, Bier greifen und trinken, Spezials, Pinkelpause, Ordnungsamt, Runden, Bots.
 * Alle Zahlen zum Feintunen stehen oben in RULES.
 */
import type { Look } from './art';
import { bfs, DOORS, type ItemKind, MAPS, NIETEN, type MapId, PATROL_LEN, patrolAt, pathTo, SLOTS, type Slot, tileAt, walkable } from './map';
import type { GameEvent, LocalNet, Net } from './net';

export const RULES = {
  speed: 4.2, // Kacheln pro Sekunde
  botSpeed: 3.3,
  drinkMs: 4500, // ein Bier austrinken
  nieteMs: 3000, // eine Niete austrinken (zählt nicht)
  kurzer: 2, // so viele Biere zählt ein Kurzer
  drinkSlow: 0.65, // Tempo beim Trinken
  bladder: 5, // so viele Biere, dann muss man
  peeMs: 4000,
  fischMs: 30000,
  fischBoost: 1.45,
  gyrosMs: 12000,
  gyrosBoost: 1.9,
  charlyMs: 180000,
  charlyFactor: 0.4, // Trinkzeit mit Charly
  mettMs: 60000,
  rundeRadius: 5,
  patrolSpeed: 2.3,
  patrolCount: 2,
  caughtCooldown: 6000,
  roundMs: 5 * 60 * 1000,
};

export const ITEM_INFO: Record<ItemKind, { name: string; text: string; emoji: string }> = {
  bier: { name: 'Bier', text: 'Austrinken, dann zählt es', emoji: '🍺' },
  kurzer: { name: 'Kurzer', text: 'Zählt sofort wie zwei Biere', emoji: '🥃' },
  fisch: { name: 'Fischbrötchen', text: 'Schneller für 30 Sekunden', emoji: '🐟' },
  gyros: { name: 'Penne-Gyros', text: 'Richtig schnell für 12 Sekunden', emoji: '🍝' },
  charly: { name: 'Charly', text: 'Du trinkst 3 Minuten lang doppelt so schnell', emoji: '✨' },
  mett: { name: 'Mettbrötchen', text: 'Eine Minute keine Strafen', emoji: '🥖' },
  wasser: { name: 'Niete: Wasser', text: 'Zählt nicht, muss aber raus', emoji: '💧' },
  cola: { name: 'Niete: Cola', text: 'Zählt nicht, muss aber raus', emoji: '🥤' },
  fanta: { name: 'Niete: Fanta', text: 'Zählt nicht, muss aber raus', emoji: '🍊' },
  runde: { name: 'Spendierrunde', text: 'Alle in deiner Nähe trinken auf deine Rechnung', emoji: '🍻' },
};

export interface Actor {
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
  fx: Partial<Record<'fisch' | 'gyros' | 'charly' | 'mett', number>>; // läuft ab um (Zeit)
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

export class Game {
  self: Actor;
  bots: Actor[] = [];
  toasts: Toast[] = [];
  phase: RoundPhase = 'free';
  lastRoundId = 0;
  standings: { id: string; name: string; look: Look; beers: number; me: boolean }[] | null = null;
  private pendingClaims = new Set<string>();

  constructor(
    public net: Net,
    profile: { name: string; look: Look },
    opts: { bots: number },
  ) {
    const sp = MAPS.stadt.spawn;
    this.self = mkActor(net.uid, profile.name, profile.look, 'stadt', sp.x, sp.y);
    for (let i = 0; i < opts.bots; i++) {
      const look: Look = { g: i === 2 ? 'o' : i % 2 ? 'w' : 'm', flower: (i * 2 + 1) % 5, hair: (i * 3 + 1) % 5, skin: i % 4 };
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
      out.push({ ...mkActor(id, p.n, p.l, p.m, x, y), dir: p.d, moving: !!p.mv, anim: s?.anim ?? 0, beers: p.b, drinking: p.h ? 1 : 0, remote: true });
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
    this.step(this.self, input, dt, now, RULES.speed);
    for (const b of this.bots) this.step(b, this.botInput(b, now, dt), dt, now, RULES.botSpeed);
    this.patrol(now);
    this.smoothRemotes(dt);
    this.toasts = this.toasts.filter((t) => t.until > Date.now());
    const s = this.self;
    this.net.push({ n: s.name, l: s.look, m: s.map, x: round2(s.x), y: round2(s.y), d: s.dir, mv: s.moving ? 1 : 0, b: s.beers, h: s.drinking > 0 ? 1 : 0, t: now });
  }

  private updateRound(now: number) {
    const m = this.net.meta;
    let phase: RoundPhase = 'free';
    if (m.roundId && m.roundStart && m.roundEnd) phase = now < m.roundStart ? 'countdown' : now < m.roundEnd ? 'running' : 'ended';
    if (phase === 'running' && this.lastRoundId !== m.roundId) {
      this.lastRoundId = m.roundId!;
      this.standings = null;
      for (const a of [this.self, ...this.bots]) {
        a.beers = 0;
        a.bladder = 0;
        a.drinking = 0;
        a.fx = {};
        a.peeUntil = 0;
      }
      this.toast('Los geht’s!', 'Trink so viele Biere wie möglich', '🍺');
    }
    if (phase === 'ended' && this.phase === 'running') this.snapshotStandings();
    if (phase === 'ended' && !this.standings && this.lastRoundId === m.roundId) this.snapshotStandings();
    this.phase = phase;
  }

  private snapshotStandings() {
    const all = [this.self, ...this.bots, ...this.remoteActors()];
    this.standings = all
      .map((a) => ({ id: a.id, name: a.name, look: a.look, beers: a.beers, me: a === this.self }))
      .sort((a, b) => b.beers - a.beers);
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
    // Pinkelpause: steht still
    if (a.peeUntil > now) {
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
      if (canStand(map, nx, a.y)) a.x = nx;
      if (canStand(map, a.x, ny)) a.y = ny;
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
          if (a.niete) this.toast('Leer. Leider kein Bier', full, '😕', !!full);
          else this.toast(`${a.beers}. Bier!`, full, '🍺', !!full);
        }
      }
    }

    // Toilette
    if (a.bladder >= RULES.bladder && a.drinking === 0) {
      const wc = map.wc.find((w) => Math.hypot(w.x - a.x, w.y - a.y) < 1.4);
      if (wc) {
        a.peeUntil = now + RULES.peeMs;
        a.moving = false;
        if (a === this.self) this.toast('Pinkelpause', '4 Sekunden …', '🚻');
        return;
      }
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
          const inner = MAPS[d.to];
          a.map = d.to;
          a.x = inner.spawn.x;
          a.y = inner.spawn.y;
          a.dir = 3;
          a.doorCooldown = 400;
          if (a.bot) a.bot.path = [];
        }
      } else if (a.map !== 'stadt' && t === 'E') {
        const d = DOORS[a.entry]?.to === a.map ? DOORS[a.entry] : DOORS.find((d) => d.to === a.map) ?? { x: Math.floor(MAPS.stadt.spawn.x), y: Math.floor(MAPS.stadt.spawn.y), out: 1 as const };
        a.map = 'stadt';
        a.x = d.x + 0.5;
        a.y = d.y + 0.5 + d.out * 1.1;
        a.dir = d.out > 0 ? 0 : 3;
        a.doorCooldown = 400;
        if (a.bot) a.bot.path = [];
      }
    }

    // Gegenstände
    for (const s of SLOTS) {
      if (s.map !== a.map) continue;
      const reach = walkable(map, s.x, s.y) ? 0.75 : 1.25;
      if (Math.abs(s.x - a.x) > reach || Math.abs(s.y - a.y) > reach + 0.2) continue;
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
        return a.drinking === 0 && a.bladder < RULES.bladder;
      case 'kurzer':
        return a.bladder < RULES.bladder;
      case 'charly':
        return !(a.fx.charly && a.fx.charly > now + 60000);
      default:
        return true;
    }
  }

  private take(a: Actor, s: Slot) {
    const net = this.net;
    if (!this.net.online) {
      if ((net as LocalNet).claimSync(s.id, s.respawn)) this.apply(a, s.kind);
      return;
    }
    this.pendingClaims.add(s.id);
    net.claim(s.id, s.respawn).then((ok) => {
      this.pendingClaims.delete(s.id);
      if (ok) this.apply(a, s.kind);
    });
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
        a.drinkTotal = RULES.nieteMs;
        a.drinking = a.drinkTotal;
        a.niete = true;
        break;
      case 'kurzer':
        if (this.counts()) a.beers += RULES.kurzer;
        break;
      case 'fisch':
        a.fx.fisch = now + RULES.fischMs;
        break;
      case 'gyros':
        a.fx.gyros = now + RULES.gyrosMs;
        break;
      case 'charly':
        a.fx.charly = now + RULES.charlyMs;
        break;
      case 'mett':
        a.fx.mett = now + RULES.mettMs;
        break;
      case 'runde': {
        const near = [this.self, ...this.bots, ...this.remoteActors()].filter((o) => o.id !== a.id && o.map === a.map && Math.hypot(o.x - a.x, o.y - a.y) <= RULES.rundeRadius);
        if (this.counts()) a.beers += 1 + near.length;
        for (const o of near) if (!o.remote && this.counts()) o.beers++;
        if (near.includes(this.self) && !me) this.toast(`${a.name} gibt eine Runde aus!`, '+1 Bier', '🍻');
        if (me && this.net.online) this.net.sendEvent({ type: 'runde', from: a.id, name: a.name, m: a.map, x: a.x, y: a.y });
        if (me) this.toast('Spendierrunde!', near.length ? `${near.length} trinken mit, dir zählen ${1 + near.length}` : 'Leider keiner in der Nähe. Dir zählt 1', '🍻');
        return;
      }
    }
    if (me) this.toast(info.name, info.text, info.emoji);
  }

  private onEvent(ev: GameEvent) {
    if (ev.type !== 'runde') return;
    const s = this.self;
    if (s.map === ev.m && Math.hypot(s.x - ev.x, s.y - ev.y) <= RULES.rundeRadius + 1) {
      if (this.counts()) s.beers++;
      this.toast(`${ev.name} gibt eine Runde aus!`, '+1 Bier', '🍻');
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
      const lost = a.drinking > 0 || a.beers > 0;
      if (a.drinking > 0) a.drinking = 0;
      else if (this.counts()) a.beers = Math.max(0, a.beers - 1);
      if (a === this.self) this.toast('Ordnungsamt!', lost ? 'Ein Bier weg' : 'Glück gehabt, nichts zu holen', '🚨', true);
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
      const ey = map.h - 2;
      return { x: map.tiles[ey].indexOf('E'), y: ey };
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
  return { id, name, look, map, x, y, dir: 0, moving: false, anim: 0, beers: 0, drinking: 0, drinkTotal: 1, niete: false, bladder: 0, fx: {}, peeUntil: 0, caughtUntil: 0, doorCooldown: 0, entry: -1 };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Füße als kleines Rechteck: passt es auf begehbare Kacheln? */
function canStand(map: (typeof MAPS)[MapId], x: number, y: number) {
  const hw = 0.28;
  return walkable(map, x - hw, y - 0.05) && walkable(map, x + hw, y - 0.05) && walkable(map, x - hw, y + 0.2) && walkable(map, x + hw, y + 0.2);
}
