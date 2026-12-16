/**
 * Verbindung der Spieler: lokal (Probewelt mit Bots) oder über Firebase (eine gemeinsame Welt für alle, max. 40).
 * Es gibt keinen Host-Rechner, der die Welt berechnet: Biere sind feste Plätze, wer zuerst kommt, sichert
 * sich den Platz per Transaktion. Die Ordnungsamt-Streife folgt der gemeinsamen Server-Uhr.
 */
import {
  get,
  endAt,
  limitToFirst,
  limitToLast,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from 'firebase/database';
import { db, ensureUid, serverNow } from '../lib/firebase';
import type { Look } from './art';
import { normalizeMap } from './custom-map';
import type { MapId, StadtData } from './map';

export interface RemotePlayer {
  n: string;
  l: Look;
  m: MapId;
  x: number;
  y: number;
  d: number;
  mv: 0 | 1;
  b: number;
  /** Gildepunkte */
  pt?: number;
  h: 0 | 1;
  t: number;
  /** Einhaken: q = Anfrage an, c = eingehakt mit, no = Anfrage abgelehnt von */
  q?: string;
  c?: string;
  no?: string;
  /** wann zuletzt selbst gesteuert (Serverzeit): wer zuletzt gelaufen ist, führt */
  li?: number;
  /** Vape-Nebel bis (Serverzeit) */
  v?: number;
  /** tanzt gerade */
  dn?: 1;
  /** trägt Eis bis (Serverzeit), Kugelfarben mit Komma */
  ei?: number;
  ek?: string;
  /** im Käfig bis (Server-Zeit) */
  kf?: number;
}

export interface Meta {
  host: string;
  createdAt: number;
  roundId?: number;
  roundStart?: number;
  roundEnd?: number;
}

export interface GameEvent {
  type: 'runde' | 'box';
  from: string;
  name: string;
  m: MapId;
  x: number;
  y: number;
  at: number;
  /** Boxautomat: geschlagene Punkte */
  score?: number;
}

export interface Net {
  uid: string;
  code: string | null;
  online: boolean;
  now(): number;
  meta: Meta;
  others: Map<string, RemotePlayer>;
  takenAt(slot: string): number;
  claim(slot: string, respawn: number): Promise<boolean>;
  push(self: RemotePlayer): void;
  sendEvent(ev: Omit<GameEvent, 'at'>): void;
  onEvent: ((ev: GameEvent) => void) | null;
  startRound(ms: number): void;
  close(): void;
}

/* ------------------------------------------------------------------ */

export class LocalNet implements Net {
  uid = 'ich';
  code = null;
  online = false;
  meta: Meta = { host: 'ich', createdAt: Date.now() };
  others = new Map<string, RemotePlayer>();
  onEvent = null;
  private items = new Map<string, number>();
  now() {
    return Date.now();
  }
  takenAt(slot: string) {
    return this.items.get(slot) ?? 0;
  }
  async claim(slot: string, respawn: number) {
    return this.claimSync(slot, respawn);
  }
  claimSync(slot: string, respawn: number) {
    const t = this.now();
    if (t - this.takenAt(slot) < respawn) return false;
    this.items.set(slot, t);
    return true;
  }
  push() {}
  sendEvent() {}
  startRound(ms: number) {
    const start = this.now() + 3000;
    this.meta = { ...this.meta, roundId: start, roundStart: start, roundEnd: start + ms };
  }
  close() {}
}

/* ------------------------------------------------------------------ */

const root = (code: string, sub = '') => `pfingsten/${code}${sub ? '/' + sub : ''}`;
/** Es gibt genau eine gemeinsame Welt; alle landen hier. */
export const WORLD = 'welt';
/** Höchstens so viele Leute gleichzeitig auf der Karte. */
export const MAX_PLAYERS = 40;
/** Ereignisse (Runde schmeißen, Boxautomat) älter als das werden beim Beitritt aufgeräumt. */
const EVENT_TTL = 60 * 60 * 1000;

export class FireNet implements Net {
  online = true;
  meta: Meta;
  others = new Map<string, RemotePlayer>();
  onEvent: ((ev: GameEvent) => void) | null = null;
  private items = new Map<string, number>();
  private unsubs: (() => void)[] = [];
  private lastPush = 0;
  private pending: RemotePlayer | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private joinedAt = serverNow();
  private lastSent = '';
  /** Karte dieser Welt (falls eine eigene in der Datenbank liegt) */
  map: StadtData | null = null;

  private constructor(
    public uid: string,
    public code: string,
    meta: Meta,
  ) {
    this.meta = meta;
    const p = (s: string) => ref(db, root(code, s));
    this.unsubs.push(onValue(p('meta'), (s) => s.exists() && (this.meta = s.val())));
    const setItem = (s: { key: string | null; val: () => unknown }) => s.key && this.items.set(s.key, Number(s.val()) || 0);
    this.unsubs.push(onChildAdded(p('items'), setItem), onChildChanged(p('items'), setItem));
    this.unsubs.push(onChildRemoved(p('items'), (s) => s.key && this.items.delete(s.key)));
    const setPlayer = (s: { key: string | null; val: () => unknown }) => {
      if (!s.key || s.key === uid) return;
      const v = s.val() as RemotePlayer | null;
      if (v && typeof v.x === 'number') this.others.set(s.key, v);
    };
    this.unsubs.push(onChildAdded(p('players'), setPlayer), onChildChanged(p('players'), setPlayer));
    this.unsubs.push(onChildRemoved(p('players'), (s) => s.key && this.others.delete(s.key)));
    this.unsubs.push(
      onChildAdded(query(p('events'), limitToLast(12)), (s) => {
        const ev = s.val() as GameEvent | null;
        if (!ev || ev.from === uid || ev.at < this.joinedAt - 2000) return;
        this.onEvent?.(ev);
      }),
    );
    onDisconnect(p(`players/${uid}`)).remove();
    onDisconnect(p(`here/${uid}`)).remove();
  }

  /** Wie viele gerade in der Welt sind (für den Startbildschirm). Gibt eine Abmeldefunktion zurück. */
  static watchCount(cb: (n: number) => void): () => void {
    let off: (() => void) | null = null;
    let stopped = false;
    ensureUid()
      .then(() => {
        if (stopped) return;
        off = onValue(ref(db, root(WORLD, 'here')), (s) => cb(s.size));
      })
      .catch(() => undefined);
    return () => {
      stopped = true;
      off?.();
    };
  }

  /** Der gemeinsamen Welt beitreten (legt sie beim allerersten Mal an). */
  static async enter(): Promise<FireNet> {
    const uid = await ensureUid();
    const here = (await get(ref(db, root(WORLD, 'here')))).val() as Record<string, unknown> | null;
    const ids = Object.keys(here ?? {}).filter((id) => id !== uid);
    if (ids.length >= MAX_PLAYERS) throw new Error(`Gildehausen ist gerade voll (höchstens ${MAX_PLAYERS} Leute). Versuch es gleich nochmal.`);
    const res = await runTransaction(ref(db, root(WORLD, 'meta')), (cur: Meta | null) => cur ?? { host: uid, createdAt: Date.now() });
    await set(ref(db, root(WORLD, `here/${uid}`)), serverNow());
    // Alte Ereignisse wegräumen, damit die Liste nicht endlos wächst
    get(query(ref(db, root(WORLD, 'events')), orderByChild('at'), endAt(serverNow() - EVENT_TTL), limitToFirst(100)))
      .then((s) => s.forEach((c) => void remove(c.ref).catch(() => undefined)))
      .catch(() => undefined);
    const map = (await get(ref(db, root(WORLD, 'map')))).val() as StadtData | null;
    const net = new FireNet(uid, WORLD, res.snapshot.val() as Meta);
    net.map = map ? normalizeMap(map) : null;
    return net;
  }

  now() {
    return serverNow();
  }
  takenAt(slot: string) {
    return this.items.get(slot) ?? 0;
  }
  async claim(slot: string, respawn: number) {
    const t = this.now();
    if (t - this.takenAt(slot) < respawn) return false;
    this.items.set(slot, t); // sofort lokal belegen, damit es nicht doppelt klappt
    try {
      const res = await runTransaction(ref(db, root(this.code, `items/${slot}`)), (cur: number | null) => {
        if (cur && t - cur < respawn) return;
        return t;
      });
      return res.committed;
    } catch {
      return false;
    }
  }
  /**
   * Eigene Position senden: bei wenigen Leuten bis 8× pro Sekunde, bei vielen seltener, und nur wenn sich etwas
   * geändert hat (spätestens alle 3 s trotzdem). Das hält den Datenverkehr bei 40 Leuten im Rahmen.
   */
  push(self: RemotePlayer) {
    this.pending = self;
    if (this.timer) return;
    const gap = this.others.size < 10 ? 125 : this.others.size < 25 ? 200 : 300;
    const wait = Math.max(0, gap - (Date.now() - this.lastPush));
    this.timer = setTimeout(() => {
      this.timer = null;
      const msg = this.pending;
      if (!msg) return;
      this.pending = null;
      const { t: _t, ...rest } = msg;
      const key = JSON.stringify(rest);
      if (key === this.lastSent && Date.now() - this.lastPush < 3000) return;
      this.lastSent = key;
      this.lastPush = Date.now();
      set(ref(db, root(this.code, `players/${this.uid}`)), msg).catch(() => undefined);
    }, wait);
  }
  sendEvent(ev: Omit<GameEvent, 'at'>) {
    push(ref(db, root(this.code, 'events')), { ...ev, at: this.now() }).catch(() => undefined);
  }
  startRound(ms: number) {
    const start = this.now() + 5000;
    update(ref(db, root(this.code, 'meta')), { roundId: start, roundStart: start, roundEnd: start + ms }).catch(() => undefined);
  }
  close() {
    this.unsubs.forEach((u) => u());
    if (this.timer) clearTimeout(this.timer);
    remove(ref(db, root(this.code, `players/${this.uid}`))).catch(() => undefined);
    remove(ref(db, root(this.code, `here/${this.uid}`))).catch(() => undefined);
  }
}
