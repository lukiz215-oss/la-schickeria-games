/**
 * Echtzeit-Server für Gildehausen: eine gemeinsame Welt für alle (höchstens 25 Leute gleichzeitig).
 * Ersetzt den Firebase-Teil von Gildehausen und läuft im kostenlosen Cloudflare-Tarif.
 *
 * Aufbau:
 * - Der Worker nimmt WebSocket-Verbindungen unter /welt an und reicht sie an das Durable Object „Welt“ weiter
 *   (genau eins für die ganze Stadt). GET /welt/anzahl liefert, wie viele gerade unterwegs sind.
 * - Das Durable Object kennt alle Spieler und leitet ihre Änderungen weiter:
 *   langsame Daten (Name, Figur, Bereich, Biere, Punkte, grobe Position) an alle,
 *   schnelle Daten (genaue Position, Blickrichtung, Effekte) nur an Leute im selben Bereich.
 * - Bier-Plätze (items) und Rundenzeit (meta) liegen im Speicher des Durable Objects und überstehen Neustarts.
 *   Die Spielerdaten hängen an der jeweiligen Verbindung (serializeAttachment) und überstehen so den Ruhezustand.
 *
 * Kosten im kostenlosen Tarif: Jede Verbindung zählt als eine Anfrage, eingehende Nachrichten zählen 20:1,
 * ausgehende gar nicht. Ruhige Verbindungen schicken „ping“, das Cloudflare selbst beantwortet, ohne das Objekt
 * aufzuwecken (setWebSocketAutoResponse). Ist das Tageslimit erreicht, geht es ab 0 Uhr UTC weiter.
 *
 * Nachrichten (JSON, kurze Schlüssel):
 *   Handy → Server: hi {c} · p {s?, f?, full?} · c {id, slot, r} · e {ev} · r {ms}
 *   Server → Handy: w {now, c, meta, items, players} · p {id, s?, f?, full?} · a {m, f} · x {id}
 *                   cr {id, ok} · i {slot, at} · e {ev} · m {meta} · full {max}
 */

const MAX_PLAYERS = 25;
const DEFAULT_ORIGINS = 'https://lukiz215-oss.github.io';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim());
    const cors = { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0], Vary: 'Origin' };
    const stub = env.WELT.get(env.WELT.idFromName('welt'));

    if (url.pathname === '/welt/anzahl') return stub.fetch(request).then((r) => new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }));
    if (url.pathname === '/welt') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket', { status: 426 });
      if (!allowed.includes(origin)) return new Response('Herkunft nicht erlaubt', { status: 403 });
      if (!/^[A-Za-z0-9_-]{6,64}$/.test(url.searchParams.get('uid') || '')) return new Response('Ungültige ID', { status: 400 });
      return stub.fetch(request);
    }
    return new Response('Gildehausen', { status: 404 });
  },
};

export class Welt {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    /** @type {{host?: string, createdAt?: number, roundId?: number, roundStart?: number, roundEnd?: number}} */
    this.meta = {};
    /** @type {Record<string, number>} Bier-Platz → wann zuletzt genommen */
    this.items = {};
    // Ruhige Verbindungen halten sich selbst am Leben, ohne das Objekt aufzuwecken oder etwas zu kosten
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get('meta')) || {};
      this.items = (await ctx.storage.get('items')) || {};
    });
  }

  /** Alle offenen Verbindungen mit ihren Spielerdaten. */
  sockets() {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      const p = ws.deserializeAttachment();
      if (p && p.uid && !p.gone) out.push({ ws, p });
    }
    return out;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/welt/anzahl') return new Response(JSON.stringify({ n: this.sockets().length, max: MAX_PLAYERS }));

    const uid = url.searchParams.get('uid');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const all = this.sockets();
    // Gleiches Gerät noch mit alter Verbindung drin (z. B. zweiter Tab): alte Verbindung ersetzen
    for (const o of all) {
      if (o.p.uid !== uid) continue;
      o.ws.serializeAttachment({ ...o.p, gone: true });
      try {
        o.ws.close(4000, 'ersetzt');
      } catch {}
    }
    if (all.filter((o) => o.p.uid !== uid).length >= MAX_PLAYERS) {
      server.serializeAttachment({ gone: true });
      server.send(JSON.stringify({ t: 'full', max: MAX_PLAYERS }));
      server.close(4001, 'voll');
      return new Response(null, { status: 101, webSocket: client });
    }
    // s = langsame Daten (für alle), f = schnelle Daten (nur selber Bereich), m = Bereich, ok = hat „hi“ geschickt
    server.serializeAttachment({ uid, s: {}, f: {}, m: null, ok: false });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4000) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const me = ws.deserializeAttachment();
    if (!me || !me.uid || me.gone) return;
    const now = Date.now();

    switch (msg.t) {
      case 'hi': {
        if (!this.meta.createdAt) {
          this.meta = { host: me.uid, createdAt: now };
          await this.ctx.storage.put('meta', this.meta);
        }
        const players = {};
        for (const o of this.sockets()) if (o.p.uid !== me.uid && o.p.ok) players[o.p.uid] = o.p.s;
        me.ok = true;
        ws.serializeAttachment(me);
        send(ws, { t: 'w', now, c: msg.c, meta: this.meta, items: this.items, players, max: MAX_PLAYERS });
        return;
      }

      case 'p': {
        // Eigener Zustand: s/f sind Änderungen (null = Feld löschen), full = kompletter Stand
        const s = obj(msg.s);
        const f = obj(msg.f);
        const full = !!msg.full;
        me.s = full ? clean(s) : apply(me.s, s);
        const area = me.s.m ?? null;
        const moved = area !== me.m;
        me.f = full || moved ? clean(f) : apply(me.f, f);
        me.m = area;
        ws.serializeAttachment(me);

        const others = this.sockets().filter((o) => o.ws !== ws && o.p.ok);
        const hasS = Object.keys(s).length > 0;
        for (const o of others) {
          if (o.p.m === area && area !== null) send(o.ws, full || moved ? { t: 'p', id: me.uid, s: me.s, f: me.f, full: 1 } : { t: 'p', id: me.uid, s: hasS ? s : undefined, f: Object.keys(f).length ? f : undefined });
          else if (full) send(o.ws, { t: 'p', id: me.uid, s: me.s, full: 1 });
          else if (hasS) send(o.ws, { t: 'p', id: me.uid, s });
        }
        // Neuer Bereich: genaue Daten aller, die schon dort sind
        if (moved && area !== null) {
          const fa = {};
          for (const o of others) if (o.p.m === area) fa[o.p.uid] = o.p.f;
          send(ws, { t: 'a', m: area, f: fa });
        }
        return;
      }

      case 'c': {
        // Bier-Platz sichern: wer zuerst kommt, bekommt ihn
        const slot = String(msg.slot || '').slice(0, 64);
        const respawn = Math.max(0, Number(msg.r) || 0);
        const last = this.items[slot] || 0;
        const ok = !!slot && now - last >= respawn;
        if (ok) {
          this.items[slot] = now;
          // Alte Einträge (älter als ein Tag) nicht ewig mitschleppen
          for (const [k, v] of Object.entries(this.items)) if (now - v > 86400000) delete this.items[k];
          await this.ctx.storage.put('items', this.items);
          this.broadcast({ t: 'i', slot, at: now }, ws);
        }
        send(ws, { t: 'cr', id: msg.id, slot, ok, at: ok ? now : last });
        return;
      }

      case 'e': {
        // Ereignis (Runde schmeißen, Boxautomat) an alle anderen
        const ev = obj(msg.ev);
        if (!ev.type) return;
        this.broadcast({ t: 'e', ev: { ...ev, from: me.uid, at: now } }, ws);
        return;
      }

      case 'r': {
        // Neue Runde: startet in 5 s für alle gleichzeitig
        const ms = Math.min(Math.max(Number(msg.ms) || 0, 10000), 3 * 3600000);
        const start = now + 5000;
        this.meta = { ...this.meta, roundId: start, roundStart: start, roundEnd: start + ms };
        await this.ctx.storage.put('meta', this.meta);
        this.broadcast({ t: 'm', meta: this.meta });
        return;
      }
    }
  }

  async webSocketClose(ws, code) {
    this.leave(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'tschüss');
    } catch {}
  }

  async webSocketError(ws) {
    this.leave(ws);
  }

  leave(ws) {
    const p = ws.deserializeAttachment();
    if (!p || !p.uid || p.gone) return;
    ws.serializeAttachment({ ...p, gone: true });
    // Nur abmelden, wenn das Gerät nicht schon wieder mit einer neuen Verbindung drin ist
    if (this.sockets().some((o) => o.p.uid === p.uid)) return;
    this.broadcast({ t: 'x', id: p.uid }, ws);
  }

  broadcast(msg, except) {
    const text = JSON.stringify(msg);
    for (const o of this.sockets()) {
      if (o.ws === except || !o.p.ok) continue;
      try {
        o.ws.send(text);
      } catch {}
    }
  }
}

function send(ws, msg) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {}
}

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** Änderungen übernehmen; null löscht ein Feld. */
function apply(base, diff) {
  const out = { ...base };
  for (const [k, v] of Object.entries(diff)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

const clean = (o) => apply({}, o);
