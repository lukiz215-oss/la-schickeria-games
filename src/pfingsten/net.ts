/**
 * Verbindung der Spieler: lokal (Probewelt mit Bots) oder über Firebase (eine gemeinsame Welt für alle, max. 25).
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
  /** eigene Karte der Welt (nur bei Firebase, falls dort eine liegt) */
  map?: StadtData | null;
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
export const MAX_PLAYERS = 25;
/** Felder, die sich ständig ändern und nur im selben Bereich gebraucht werden. */
export const FAST_KEYS = new Set(['x', 'y', 'd', 'mv', 'h', 'v', 'dn', 'ei', 'ek', 'kf', 'li']);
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
  /** zuletzt gesendeter Zustand, je Feld als JSON (für das Senden nur der Änderungen) */
  private lastSent: Record<string, string> | null = null;
  /** Langsame Daten aller Spieler (players/…): Name, Figur, Ort, Biere, Punkte, Einhaken, grobe Position. */
  private slow = new Map<string, Partial<RemotePlayer>>();
  /** Schnelle Daten nur der Spieler im selben Bereich (pos/<Karte>/…): genaue Position, Blickrichtung, Effekte. */
  private fast = new Map<string, Partial<RemotePlayer>>();
  /** Bereich (Karte), dessen schnelle Daten gerade abonniert sind, und wo die eigenen liegen */
  private area: MapId | null = null;
  private areaUnsubs: (() => void)[] = [];
  private coarse = { x: 0, y: 0, at: 0 };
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
    const setSlow = (s: { key: string | null; val: () => unknown }) => {
      if (!s.key || s.key === uid) return;
      const v = s.val() as Partial<RemotePlayer> | null;
      if (v) this.slow.set(s.key, v);
      this.merge(s.key);
    };
    this.unsubs.push(onChildAdded(p('players'), setSlow), onChildChanged(p('players'), setSlow));
    this.unsubs.push(
      onChildRemoved(p('players'), (s) => {
        if (!s.key) return;
        this.slow.delete(s.key);
        this.fast.delete(s.key);
        this.others.delete(s.key);
      }),
    );
    this.unsubs.push(
      onChildAdded(query(p('events'), limitToLast(12)), (s) => {
        const ev = s.val() as GameEvent | null;
        if (!ev || ev.from === uid || ev.at < this.joinedAt - 2000) return;
        this.onEvent?.(ev);
      }),
    );
    // Nach einem Verbindungsabbruch hat der Server uns entfernt: Abmeldung neu scharf schalten, wieder anwesend
    // melden und beim nächsten Senden den vollen Zustand schicken (nicht nur Änderungen).
    let wasOnline = false;
    this.unsubs.push(
      onValue(ref(db, '.info/connected'), (s) => {
        if (s.val() !== true) return;
        onDisconnect(p(`players/${uid}`)).remove();
        onDisconnect(p(`here/${uid}`)).remove();
        if (this.area) onDisconnect(p(`pos/${this.area}/${uid}`)).remove();
        if (wasOnline) {
          this.lastSent = null;
          set(p(`here/${uid}`), serverNow()).catch(() => undefined);
        }
        wasOnline = true;
      }),
    );
  }

  /** Langsame und (falls im selben Bereich) schnelle Daten eines Spielers zu einem Eintrag zusammenführen. */
  private merge(id: string) {
    const sl = this.slow.get(id);
    if (!sl || typeof sl.x !== 'number' || !sl.m) return void this.others.delete(id);
    const fa = sl.m === this.area ? this.fast.get(id) : undefined;
    this.others.set(id, { d: 0, mv: 0, h: 0, b: 0, ...sl, ...(fa ?? {}) } as RemotePlayer);
  }

  /** Schnelle Daten eines anderen Bereichs abonnieren (beim Betreten eines Lokals oder der Straße). */
  private watchArea(m: MapId) {
    this.areaUnsubs.forEach((u) => u());
    this.areaUnsubs = [];
    const ids = [...this.fast.keys()];
    this.fast.clear();
    ids.forEach((id) => this.merge(id));
    const r = ref(db, root(this.code, `pos/${m}`));
    const setFast = (s: { key: string | null; val: () => unknown }) => {
      if (!s.key || s.key === this.uid) return;
      const v = s.val() as Partial<RemotePlayer> | null;
      if (v) this.fast.set(s.key, v);
      this.merge(s.key);
    };
    this.areaUnsubs.push(
      onChildAdded(r, setFast),
      onChildChanged(r, setFast),
      onChildRemoved(r, (s) => {
        if (!s.key) return;
        this.fast.delete(s.key);
        this.merge(s.key);
      }),
    );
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
   * Eigenen Zustand senden, sparsam:
   * - Schnelle Daten (genaue Position, Effekte) landen unter pos/<Bereich>/ und werden nur von Leuten im selben
   *   Bereich abonniert. Wer in der Brasserie sitzt, bekommt die Schritte auf dem Markt also gar nicht.
   * - Langsame Daten (Name, Figur, Bereich, Biere, Punkte, Einhaken) kennt jeder, dazu eine grobe Position für die
   *   Übersichtskarte, die höchstens alle 4 s oder bei 4 Kacheln Abstand neu geschickt wird.
   * - Gesendet werden nur Felder, die sich geändert haben; Takt 8× pro Sekunde bis 6 Leute, 5× bis 15, sonst ~3×.
   */
  push(self: RemotePlayer) {
    this.pending = self;
    if (this.timer) return;
    const gap = this.others.size < 6 ? 125 : this.others.size < 15 ? 200 : 300;
    const wait = Math.max(0, gap - (Date.now() - this.lastPush));
    this.timer = setTimeout(() => {
      this.timer = null;
      const msg = this.pending;
      if (!msg) return;
      this.pending = null;
      this.send(msg);
    }, wait);
  }

  private send(msg: RemotePlayer) {
    const uid = this.uid;
    const moved = this.area !== msg.m;
    const now = Date.now();
    if (moved || Math.hypot(msg.x - this.coarse.x, msg.y - this.coarse.y) >= 4 || (now - this.coarse.at > 4000 && (msg.x !== this.coarse.x || msg.y !== this.coarse.y))) {
      this.coarse = { x: Math.round(msg.x * 2) / 2, y: Math.round(msg.y * 2) / 2, at: now };
    }
    const fastPart: Record<string, unknown> = {};
    const slowPart: Record<string, unknown> = { x: this.coarse.x, y: this.coarse.y };
    for (const [k, v] of Object.entries(msg)) {
      if (k === 't' || v === undefined) continue;
      if (FAST_KEYS.has(k)) fastPart[k] = v;
      else if (k !== 'x' && k !== 'y') slowPart[k] = v;
    }
    const posPath = (m: MapId) => `pos/${m}/${uid}`;
    const upd: Record<string, unknown> = {};
    const prev = this.lastSent;
    const cur: Record<string, string> = {};
    for (const [k, v] of Object.entries(slowPart)) cur['s.' + k] = JSON.stringify(v);
    for (const [k, v] of Object.entries(fastPart)) cur['f.' + k] = JSON.stringify(v);
    if (!prev || moved) {
      // Erstes Senden oder Bereich gewechselt: alles komplett, alten Bereich räumen, neuen abonnieren
      if (moved && this.area) {
        upd[posPath(this.area)] = null;
        onDisconnect(ref(db, root(this.code, posPath(this.area)))).cancel().catch(() => undefined);
      }
      upd[`players/${uid}`] = slowPart;
      upd[posPath(msg.m)] = fastPart;
      onDisconnect(ref(db, root(this.code, posPath(msg.m)))).remove().catch(() => undefined);
      if (moved) {
        this.area = msg.m;
        this.watchArea(msg.m);
      }
    } else {
      for (const k of Object.keys(cur)) {
        if (cur[k] === prev[k]) continue;
        const [kind, field] = [k[0], k.slice(2)];
        upd[kind === 's' ? `players/${uid}/${field}` : `${posPath(msg.m)}/${field}`] = kind === 's' ? slowPart[field] : fastPart[field];
      }
      for (const k of Object.keys(prev)) {
        if (k in cur) continue;
        const [kind, field] = [k[0], k.slice(2)];
        upd[kind === 's' ? `players/${uid}/${field}` : `${posPath(msg.m)}/${field}`] = null;
      }
      if (Object.keys(upd).length === 0) return;
    }
    this.lastSent = cur;
    this.lastPush = now;
    update(ref(db, root(this.code)), upd).catch(() => undefined);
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
    this.areaUnsubs.forEach((u) => u());
    if (this.timer) clearTimeout(this.timer);
    if (this.area) remove(ref(db, root(this.code, `pos/${this.area}/${this.uid}`))).catch(() => undefined);
    remove(ref(db, root(this.code, `players/${this.uid}`))).catch(() => undefined);
    remove(ref(db, root(this.code, `here/${this.uid}`))).catch(() => undefined);
  }
}
