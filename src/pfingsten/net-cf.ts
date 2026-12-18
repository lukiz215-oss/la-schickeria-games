/**
 * Verbindung zur gemeinsamen Welt über den eigenen Cloudflare-Server (worker/welt), statt Firebase.
 * Gleiche Spar-Regeln wie bisher: nur geänderte Felder senden, genaue Positionen nur im selben Bereich,
 * grobe Position für die Übersichtskarte. Bei Verbindungsabbruch wird automatisch neu verbunden.
 */
import type { MapId } from './map';
import { FAST_KEYS, MAX_PLAYERS, WORLD, type GameEvent, type Meta, type Net, type RemotePlayer } from './net';

type Dict = Record<string, unknown>;

/** Feste Geräte-ID (bleibt im Browser gespeichert), auch für den Video-Chat. */
function deviceId(): string {
  const KEY = 'gildehausen-uid';
  let id = localStorage.getItem(KEY);
  if (!id || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    id = 'g' + Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('');
    localStorage.setItem(KEY, id);
  }
  return id;
}

const wsUrl = (base: string, uid: string) => base.replace(/^http/, 'ws').replace(/\/$/, '') + `/welt?uid=${encodeURIComponent(uid)}`;

export const LIMIT_HINT =
  'Gildehausen ist gerade nicht erreichbar. Wenn das Tageslimit im kostenlosen Tarif erreicht ist, geht es um 1 Uhr nachts (im Sommer 2 Uhr) wieder.';

export class CfNet implements Net {
  online = true;
  code = WORLD;
  meta: Meta = { host: '', createdAt: 0 };
  others = new Map<string, RemotePlayer>();
  onEvent: ((ev: GameEvent) => void) | null = null;
  map = null;
  private ws: WebSocket | null = null;
  private offset = 0;
  private items = new Map<string, number>();
  private slow = new Map<string, Partial<RemotePlayer>>();
  private fast = new Map<string, Partial<RemotePlayer>>();
  private area: MapId | null = null;
  private lastSent: Record<string, string> | null = null;
  private coarse = { x: 0, y: 0, at: 0 };
  private lastPush = 0;
  private pending: RemotePlayer | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private claims = new Map<number, (ok: boolean) => void>();
  private claimId = 0;
  private closed = false;
  private retry = 0;
  private lastRecv = 0;
  private ping: ReturnType<typeof setInterval> | null = null;

  private constructor(
    private base: string,
    public uid: string,
  ) {}

  /** Wie viele gerade in der Welt sind (für den Startbildschirm), alle 10 s neu gefragt. */
  static watchCount(base: string, cb: (n: number) => void): () => void {
    let stopped = false;
    const ask = () =>
      fetch(base.replace(/\/$/, '') + '/welt/anzahl')
        .then((r) => r.json())
        .then((d: { n: number }) => !stopped && cb(Number(d.n) || 0))
        .catch(() => undefined);
    ask();
    const t = setInterval(ask, 10000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }

  /** Der gemeinsamen Welt beitreten. */
  static async enter(base: string): Promise<CfNet> {
    const net = new CfNet(base, deviceId());
    await net.connect();
    net.ping = setInterval(() => net.keepAlive(), 20000);
    return net;
  }

  /** Verbinden und auf die Begrüßung (Stand der Welt) warten. */
  private connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      let done = false;
      const fail = (msg: string) => {
        if (done) return;
        done = true;
        reject(new Error(msg));
      };
      const ws = new WebSocket(wsUrl(this.base, this.uid));
      this.ws = ws;
      const timeout = setTimeout(() => {
        fail(LIMIT_HINT);
        ws.close();
      }, 10000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', c: Date.now() }));
      ws.onmessage = (e) => {
        this.lastRecv = Date.now();
        if (e.data === 'pong') return;
        let msg: Dict;
        try {
          msg = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (msg.t === 'full') {
          clearTimeout(timeout);
          return fail(`Gildehausen ist gerade voll (höchstens ${MAX_PLAYERS} Leute). Versuch es gleich nochmal.`);
        }
        if (msg.t === 'w' && !done) {
          clearTimeout(timeout);
          done = true;
          this.retry = 0;
          this.welcome(msg);
          resolve();
          return;
        }
        this.handle(msg);
      };
      ws.onclose = (e) => {
        clearTimeout(timeout);
        if (!done) return fail(e.code === 4001 ? `Gildehausen ist gerade voll (höchstens ${MAX_PLAYERS} Leute).` : LIMIT_HINT);
        if (this.ws !== ws || this.closed || e.code === 4000) return;
        this.reconnect();
      };
    });
  }

  /** Nach einem Abbruch still neu verbinden (mit wachsender Pause bis 15 s). */
  private reconnect() {
    if (this.closed) return;
    const wait = Math.min(15000, 1000 * 2 ** this.retry++);
    setTimeout(() => {
      if (this.closed) return;
      this.connect().catch(() => this.reconnect());
    }, wait);
  }

  /** Ruhige Verbindung am Leben halten; kommt lange nichts zurück, neu verbinden. */
  private keepAlive() {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (Date.now() - this.lastRecv > 50000) return ws.close();
    ws.send('ping');
  }

  private welcome(msg: Dict) {
    const t = Date.now();
    this.offset = Number(msg.now) - (Number(msg.c) + t) / 2;
    this.meta = (msg.meta as Meta) ?? this.meta;
    this.items = new Map(Object.entries((msg.items as Record<string, number>) ?? {}));
    this.slow = new Map(Object.entries((msg.players as Record<string, Partial<RemotePlayer>>) ?? {}));
    this.fast.clear();
    this.others.clear();
    for (const id of this.slow.keys()) this.merge(id);
    // Server kennt uns nach einem Neuverbinden nicht mehr: beim nächsten Senden alles komplett schicken
    this.lastSent = null;
    this.area = null;
    if (this.pending === null && this.lastMsg) this.push(this.lastMsg);
  }

  private handle(msg: Dict) {
    switch (msg.t) {
      case 'p': {
        const id = String(msg.id);
        if (id === this.uid) return;
        const s = msg.s as Dict | undefined;
        const f = msg.f as Dict | undefined;
        if (msg.full) {
          this.slow.set(id, (s ?? {}) as Partial<RemotePlayer>);
          if (f) this.fast.set(id, f as Partial<RemotePlayer>);
          else this.fast.delete(id);
        } else {
          if (s) this.slow.set(id, apply(this.slow.get(id), s));
          if (f) this.fast.set(id, apply(this.fast.get(id), f));
        }
        this.merge(id);
        return;
      }
      case 'a': {
        const ids = new Set([...this.fast.keys()]);
        this.fast.clear();
        for (const [id, f] of Object.entries((msg.f as Record<string, Partial<RemotePlayer>>) ?? {})) {
          this.fast.set(id, f);
          ids.add(id);
        }
        ids.forEach((id) => this.merge(id));
        return;
      }
      case 'x': {
        const id = String(msg.id);
        this.slow.delete(id);
        this.fast.delete(id);
        this.others.delete(id);
        return;
      }
      case 'i':
        this.items.set(String(msg.slot), Number(msg.at) || 0);
        return;
      case 'cr': {
        const cb = this.claims.get(Number(msg.id));
        this.claims.delete(Number(msg.id));
        if (!msg.ok && msg.at) this.items.set(String(msg.slot ?? ''), Number(msg.at));
        cb?.(!!msg.ok);
        return;
      }
      case 'm':
        this.meta = msg.meta as Meta;
        return;
      case 'e':
        this.onEvent?.(msg.ev as GameEvent);
        return;
    }
  }

  /** Langsame und (falls im selben Bereich) schnelle Daten eines Spielers zusammenführen. */
  private merge(id: string) {
    const sl = this.slow.get(id);
    if (!sl || typeof sl.x !== 'number' || !sl.m) return void this.others.delete(id);
    const fa = sl.m === this.area ? this.fast.get(id) : undefined;
    this.others.set(id, { d: 0, mv: 0, h: 0, b: 0, ...sl, ...(fa ?? {}) } as RemotePlayer);
  }

  private sendRaw(msg: Dict) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  now() {
    return Date.now() + this.offset;
  }
  takenAt(slot: string) {
    return this.items.get(slot) ?? 0;
  }
  claim(slot: string, respawn: number): Promise<boolean> {
    const t = this.now();
    if (t - this.takenAt(slot) < respawn) return Promise.resolve(false);
    this.items.set(slot, t); // sofort lokal belegen, damit es nicht doppelt klappt
    const id = ++this.claimId;
    return new Promise((resolve) => {
      if (!this.sendRaw({ t: 'c', id, slot, r: respawn })) return resolve(false);
      this.claims.set(id, resolve);
      setTimeout(() => {
        if (this.claims.delete(id)) resolve(false);
      }, 5000);
    });
  }

  private lastMsg: RemotePlayer | null = null;

  /**
   * Eigenen Zustand senden, sparsam (wie bisher bei Firebase):
   * schnelle Daten gehen nur an Leute im selben Bereich, langsame an alle, dazu eine grobe Position,
   * die höchstens alle 4 s oder bei 4 Kacheln Abstand neu geschickt wird. Nur geänderte Felder;
   * Takt 8× pro Sekunde bis 6 Leute, 5× bis 15, sonst ~3×.
   */
  push(self: RemotePlayer) {
    this.pending = self;
    this.lastMsg = self;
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
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const moved = this.area !== msg.m;
    const now = Date.now();
    if (moved || Math.hypot(msg.x - this.coarse.x, msg.y - this.coarse.y) >= 4 || (now - this.coarse.at > 4000 && (msg.x !== this.coarse.x || msg.y !== this.coarse.y))) {
      this.coarse = { x: Math.round(msg.x * 2) / 2, y: Math.round(msg.y * 2) / 2, at: now };
    }
    const f: Dict = {};
    const s: Dict = { x: this.coarse.x, y: this.coarse.y };
    for (const [k, v] of Object.entries(msg)) {
      if (k === 't' || v === undefined) continue;
      if (FAST_KEYS.has(k)) f[k] = v;
      else if (k !== 'x' && k !== 'y') s[k] = v;
    }
    const cur: Record<string, string> = {};
    for (const [k, v] of Object.entries(s)) cur['s.' + k] = JSON.stringify(v);
    for (const [k, v] of Object.entries(f)) cur['f.' + k] = JSON.stringify(v);
    const prev = this.lastSent;
    let out: Dict;
    if (!prev || moved) {
      // Erstes Senden oder Bereich gewechselt: alles komplett
      out = { t: 'p', s, f, full: 1 };
      if (moved) {
        this.area = msg.m;
        // Genaue Daten des alten Bereichs verwerfen, der Server schickt die des neuen
        const ids = [...this.fast.keys()];
        this.fast.clear();
        ids.forEach((id) => this.merge(id));
      }
    } else {
      const ds: Dict = {};
      const df: Dict = {};
      for (const k of Object.keys(cur)) if (cur[k] !== prev[k]) (k[0] === 's' ? ds : df)[k.slice(2)] = k[0] === 's' ? s[k.slice(2)] : f[k.slice(2)];
      for (const k of Object.keys(prev)) if (!(k in cur)) (k[0] === 's' ? ds : df)[k.slice(2)] = null;
      const hasS = Object.keys(ds).length > 0;
      const hasF = Object.keys(df).length > 0;
      if (!hasS && !hasF) return;
      out = { t: 'p', ...(hasS ? { s: ds } : {}), ...(hasF ? { f: df } : {}) };
    }
    if (!this.sendRaw(out)) return;
    this.lastSent = cur;
    this.lastPush = now;
  }

  sendEvent(ev: Omit<GameEvent, 'at'>) {
    this.sendRaw({ t: 'e', ev });
  }
  startRound(ms: number) {
    this.sendRaw({ t: 'r', ms });
  }
  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.ping) clearInterval(this.ping);
    this.ws?.close(1000);
    this.ws = null;
  }
}

function apply<T extends Dict>(base: Partial<RemotePlayer> | undefined, diff: Dict): T {
  const out: Dict = { ...(base ?? {}) };
  for (const [k, v] of Object.entries(diff)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out as T;
}
