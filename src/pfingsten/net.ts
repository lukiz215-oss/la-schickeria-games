/**
 * Verbindung der Spieler: lokal (Probewelt mit Bots) oder über Firebase (gemeinsame Welt per Code).
 * Es gibt keinen Host-Rechner, der die Welt berechnet: Biere sind feste Plätze, wer zuerst kommt, sichert
 * sich den Platz per Transaktion. Die Ordnungsamt-Streife folgt der gemeinsamen Server-Uhr.
 */
import {
  get,
  limitToLast,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  onValue,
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
const MAX_AGE = 12 * 3600 * 1000;
export const MAX_PLAYERS = 5;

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
  /** Karte dieser Welt (falls der Gastgeber eine eigene aus dem Editor nutzt) */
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
  }

  /** Neue Welt mit freiem 4-stelligen Code. */
  static async create(map: StadtData | null): Promise<FireNet> {
    const uid = await ensureUid();
    for (let i = 0; i < 20; i++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const meta: Meta = { host: uid, createdAt: Date.now() };
      const res = await runTransaction(ref(db, root(code, 'meta')), (cur: Meta | null) => {
        if (cur && Date.now() - (cur.createdAt ?? 0) < MAX_AGE) return;
        return meta;
      });
      if (!res.committed) continue;
      await remove(ref(db, root(code, 'items'))).catch(() => undefined);
      await remove(ref(db, root(code, 'events'))).catch(() => undefined);
      if (map) await set(ref(db, root(code, 'map')), map);
      else await remove(ref(db, root(code, 'map'))).catch(() => undefined);
      const net = new FireNet(uid, code, meta);
      net.map = map;
      return net;
    }
    throw new Error('Kein freier Code gefunden.');
  }

  static async join(code: string): Promise<FireNet> {
    const uid = await ensureUid();
    const snap = await get(ref(db, root(code, 'meta')));
    if (!snap.exists()) throw new Error('Diese Welt gibt es nicht.');
    const players = (await get(ref(db, root(code, 'players')))).val() as Record<string, unknown> | null;
    const ids = Object.keys(players ?? {}).filter((id) => id !== uid);
    if (ids.length >= MAX_PLAYERS) throw new Error(`Diese Welt ist voll (höchstens ${MAX_PLAYERS} Leute).`);
    const map = (await get(ref(db, root(code, 'map')))).val() as StadtData | null;
    const net = new FireNet(uid, code, snap.val());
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
  /** Eigene Position höchstens 8× pro Sekunde senden. */
  push(self: RemotePlayer) {
    this.pending = self;
    if (this.timer) return;
    const wait = Math.max(0, 125 - (Date.now() - this.lastPush));
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.pending) return;
      this.lastPush = Date.now();
      set(ref(db, root(this.code, `players/${this.uid}`)), this.pending).catch(() => undefined);
      this.pending = null;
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
    remove(ref(db, root(this.code, `players/${this.uid}`))).catch(() => undefined);
  }
}
