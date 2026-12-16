/** Zeichnet die Welt auf das Canvas: Karte, Gegenstände, Figuren, Namen. */
import { type Instrument, paradeAt } from './parade';
import { avatarSprite, itemSprite, type Look, npcSprite, type NpcKind, paintMap, SPR_DENSITY, SPR_FOOT, SPR_H, SPR_W } from './art';
import { type Actor, type Game, JOBS, RULES, SPOTS } from './engine';
import { TALK_ROOMS } from './voice';
import { RASHO_MESSI } from './friseur';
import { BUILDINGS, DOORS, hash, MAPS, type MapId, NIETEN, SLOTS, stadtVersion } from './map';

const statics = new Map<MapId, { v: number; c: HTMLCanvasElement }>();
function staticOf(id: MapId) {
  let s = statics.get(id);
  if (!s || s.v !== stadtVersion) {
    s = { v: stadtVersion, c: paintMap(MAPS[id]) };
    statics.set(id, s);
  }
  return s.c;
}

/** Feste Figuren in den Innenräumen (Wirt, Koch, Band). */
function insideNpcs(map: MapId, t: number): { kind: NpcKind; x: number; y: number; dir: number; frame: number }[] {
  const pace = (a: number, b: number, speed: number) => {
    const span = b - a;
    const p = ((t / 1000) * speed) % (span * 2);
    return p < span ? { v: a + p, d: 2 } : { v: b - (p - span), d: 1 };
  };
  const fr = Math.floor(t / 180) % 2 ? 1 : 2;
  switch (map) {
    case 'brasserie': {
      const p = pace(9.5, 14.5, 0.6);
      return [{ kind: 'wirt', x: p.v, y: 14.9, dir: p.d, frame: fr }];
    }
    case 'zorbas':
      return [{ kind: 'koch', x: 3.5, y: 2.75, dir: 0, frame: 0 }];
    case 'friseur': {
      // Rasho läuft zwischen den Stühlen hin und her und bleibt ab und zu stehen
      const p = pace(1.5, 10.5, 0.7);
      const stand = Math.floor(t / 3000) % 3 === 2;
      return [{ kind: 'rasho', x: p.v, y: 4.7, dir: stand ? 0 : p.d, frame: stand ? 0 : fr }];
    }
    case 'ratskeller': {
      const p = pace(1.5, 6.5, 0.7);
      return [{ kind: 'wirt', x: p.v, y: 2.75, dir: p.d, frame: fr }];
    }
    case 'zelt': {
      const p = pace(11.5, 20.5, 1.1);
      const q = pace(6.5, 11.5, 0.8);
      const bounce = Math.floor(t / 300) % 2;
      return [
        { kind: 'wirt', x: p.v, y: 2.75, dir: p.d, frame: fr },
        { kind: 'wirt', x: 29.5, y: q.v, dir: q.d === 2 ? 0 : 3, frame: fr },
        { kind: 'band', x: 13, y: 18.2, dir: 3, frame: bounce ? 1 : 0 },
        { kind: 'band', x: 15.5, y: 18, dir: 3, frame: bounce ? 0 : 2 },
        { kind: 'band', x: 18, y: 18.2, dir: 3, frame: bounce ? 2 : 0 },
      ];
    }
    default: {
      // Eigener Innenraum: Wirt läuft hinter dem Tresen auf und ab
      const m = MAPS[map];
      if (!m || m.style === 'stadt') return [];
      let best = -1;
      let row = 0;
      m.tiles.forEach((r, y) => {
        const n = r.filter((c) => c === '_').length;
        if (n > best) {
          best = n;
          row = y;
        }
      });
      if (best < 2) return [];
      const xs = m.tiles[row].map((c, x) => (c === '_' ? x : -1)).filter((x) => x >= 0);
      const p = pace(xs[0] + 0.5, xs[xs.length - 1] + 0.5, 0.8);
      return [{ kind: 'wirt', x: p.v, y: row + 0.75, dir: p.d, frame: fr }];
    }
  }
}

export interface View {
  W: number;
  H: number;
  dpr: number;
  joy: { ox: number; oy: number; x: number; y: number } | null;
  /** Zoom des Spielers, 1 = Standard */
  zoom: number;
}

export const ZOOM_MIN = 0.45;
export const ZOOM_MAX = 1.6;
export const ZOOM_DEFAULT = 0.75;

export function render(ctx: CanvasRenderingContext2D, g: Game, v: View) {
  const me = g.self;
  const map = MAPS[me.map];
  const outside = map.style === 'stadt';
  const res = outside ? 16 : 32;
  const short = Math.min(v.W, v.H);
  const baseTile = Math.max(12, (short / (v.W > v.H ? 14 : 11)) * v.zoom);
  // Stadt: möglichst ganzzahlig skaliert (scharfe Pixel). Innen: näher dran und doppelt so fein gezeichnet.
  const raw = baseTile / res;
  const k = outside ? (raw >= 1.5 ? Math.round(raw) : Math.max(0.5, Math.round(raw * 4) / 4)) : Math.max(0.4, (baseTile * map.zoom) / res);
  const tile = k * res; // Gerätepixel je Kachel
  const ps = tile / 16; // Gerätepixel je Figuren-Pixel

  const mapW = map.w * tile;
  const mapH = map.h * tile;
  let camX = me.x * tile - v.W / 2;
  let camY = me.y * tile - v.H / 2;
  camX = mapW <= v.W ? (mapW - v.W) / 2 : Math.max(0, Math.min(mapW - v.W, camX));
  camY = mapH <= v.H ? (mapH - v.H) / 2 : Math.max(0, Math.min(mapH - v.H, camY));
  camX = Math.round(camX);
  camY = Math.round(camY);
  const sx = (x: number) => Math.round(x * tile - camX);
  const sy = (y: number) => Math.round(y * tile - camY);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = outside ? '#2a2420' : '#0d0a08';
  ctx.fillRect(0, 0, v.W, v.H);

  // Karte (nur der sichtbare Ausschnitt)
  const st = staticOf(me.map);
  const srcX = Math.max(0, camX / k);
  const srcY = Math.max(0, camY / k);
  const srcW = Math.min(st.width - srcX, v.W / k);
  const srcH = Math.min(st.height - srcY, v.H / k);
  if (srcW > 0 && srcH > 0) ctx.drawImage(st, srcX, srcY, srcW, srcH, Math.round(srcX * k - camX), Math.round(srcY * k - camY), srcW * k, srcH * k);

  if (me.map === 'brasserie') brasserieDeko(ctx, sx, sy, tile);
  if (outside) glockenspielKlein(ctx, sx(27.3), sy(53.05), tile / 16, Date.now());
  if (me.map === 'zelt') zeltBars(ctx, sx, sy, tile);
  // Job-Plätze: goldener Leuchtring am Boden
  for (const j of JOBS) {
    if (j.map !== me.map) continue;
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 300);
    ctx.strokeStyle = `rgba(255, 210, 90, ${0.5 + 0.4 * pulse})`;
    ctx.lineWidth = Math.max(2, tile / 12);
    ctx.beginPath();
    ctx.ellipse(sx(j.x), sy(j.y) + tile * 0.1, tile * (0.45 + 0.08 * pulse), tile * (0.22 + 0.04 * pulse), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (me.map === 'kino') kinoLeinwand(ctx, sx, sy, tile, Date.now());
  // Gesprächsräume: dezenter Teppichrahmen
  for (const tr of TALK_ROOMS) {
    if (tr.map !== me.map) continue;
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
    ctx.lineWidth = Math.max(2, tile / 14);
    ctx.setLineDash([tile / 4, tile / 6]);
    ctx.strokeRect(sx(tr.x0) + tile * 0.1, sy(tr.y0) + tile * 0.1, (tr.x1 - tr.x0) * tile - tile * 0.2, (tr.y1 - tr.y0) * tile - tile * 0.2);
    ctx.setLineDash([]);
  }

  const now = g.now();
  const t = Date.now();

  // Vape-Automaten stehen immer da, auch wenn gerade leer
  for (const s of SLOTS) if (s.kind === 'vape' && s.map === me.map) drawVapeMachine(ctx, sx(s.x), sy(s.y), tile, g.isAvailable(s));

  // Gegenstände
  for (const s of SLOTS) {
    if (s.map !== me.map || !g.isAvailable(s)) continue;
    const bob = Math.sin(t / 300 + s.x * 3) * 1.5;
    const spr = itemSprite(s.kind);
    const special = s.kind !== 'bier' && !NIETEN.includes(s.kind);
    const x = sx(s.x) - 8 * ps;
    const y = sy(s.y) - 12 * ps + bob * ps;
    if (special) {
      ctx.fillStyle = `rgba(255, 220, 120, ${0.25 + 0.15 * Math.sin(t / 200)})`;
      ctx.beginPath();
      ctx.arc(sx(s.x), sy(s.y) - 4 * ps, 10 * ps, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx(s.x), sy(s.y) + 3 * ps, 5 * ps, 2 * ps, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(spr, x, y, 16 * ps, 16 * ps);
  }

  // Figuren nach y sortiert
  type D = { y: number; draw: () => void };
  const list: D[] = [];
  const drawSprite = (spr: HTMLCanvasElement, x: number, y: number) => {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx(x), sy(y) + 1 * ps, 6 * ps, 2.5 * ps, 0, 0, Math.PI * 2);
    ctx.fill();
    const q = ps / SPR_DENSITY;
    ctx.drawImage(spr, sx(x) - (SPR_W / 2) * q, sy(y) - SPR_FOOT * q, SPR_W * q, SPR_H * q);
  };
  const actors: Actor[] = [me, ...g.bots, ...g.remoteActors()].filter((a) => a.map === me.map);
  for (const a of actors) {
    list.push({
      y: a.y,
      draw: () => {
        if (a.fx.dance) {
          // Tanzen: hüpfen, wippen und sich drehen wie die Menge vor der Bühne
          const ph = t / 260 + hash(a.id.length, a.name.length, 5) * 6;
          const hop = Math.max(0, Math.sin(ph)) * 0.18;
          const dirs = [0, 2, 3, 1];
          drawSprite(avatarSprite(a.look, dirs[Math.floor(t / 900) % 4], Math.floor(ph) % 2 ? 1 : 2, false), a.x + Math.sin(ph * 0.5) * 0.12, a.y - hop);
        } else {
          const frame = a.moving ? (Math.floor(a.anim / 140) % 2 ? 1 : 2) : 0;
          drawSprite(avatarSprite(a.look, a.dir, frame, a.drinking > 0), a.x, a.y);
        }
        if (a.fx.eis && a.fx.eis > now && a.eisKugeln?.length) drawEis(ctx, sx(a.x), sy(a.y), ps, a.dir, a.eisKugeln);
        if (a.fx.cage && a.fx.cage > now) drawCage(ctx, sx(a.x), sy(a.y), ps);
        if (a.fx.vape && a.fx.vape > now) drawVapeFog(ctx, sx(a.x), sy(a.y), tile, t, (a.fx.vape - now) / 1000, a.id);
      },
    });
  }
  // Gildeuhr am Straßenrand südlich vom alten Rathaus
  if (outside)
    for (const sp of SPOTS)
      if (sp.game === 'box' && sp.map === 'stadt') list.push({ y: sp.y + 0.3, draw: () => drawBoxautomat(ctx, sx(sp.x), sy(sp.y + 0.3), tile / 16, g.boxBoard()[0]?.score ?? 0, t) });
  if (outside) list.push({ y: GILDEUHR.y, draw: () => drawGildeuhr(ctx, sx(GILDEUHR.x), sy(GILDEUHR.y), tile / 16, t) });
  if (outside) for (const j of g.judges(now)) list.push({ y: j.y, draw: () => drawSprite(npcSprite(j.kind, j.dir, Math.floor(t / 200) % 2 ? 1 : 2), j.x, j.y) });
  if (outside) for (const p of g.patrols(now)) list.push({ y: p.y, draw: () => drawSprite(npcSprite('ordnung', p.dir, Math.floor(t / 160) % 2 ? 1 : 2), p.x, p.y) });
  if (outside) {
    // Band auf der Bühne
    const bounce = Math.floor(t / 300) % 2;
    for (const st of BUILDINGS)
      if (st.style === 'buehne')
        [0.25, 0.5, 0.75].forEach((f, i) => {
          const bx = st.x + st.w * 0.45;
          const by = st.y + st.h * f + 0.3;
          list.push({ y: by, draw: () => drawSprite(npcSprite('band', 1, (bounce + i) % 2 ? 1 : 0), bx, by) });
        });
    const pz = paradeAt(now);
    const step = Math.floor(t / 260) % 2 ? 1 : 2;
    for (const m of pz?.marchers ?? [])
      list.push({
        y: m.y,
        draw: () => {
          drawSprite(npcSprite('spielmann', m.dir, step), m.x, m.y);
          drawInstrument(ctx, m.instr, sx(m.x), sy(m.y), ps, m.dir, t);
        },
      });
  }
  for (const n of insideNpcs(me.map, t)) list.push({ y: n.y, draw: () => drawSprite(npcSprite(n.kind, n.dir, n.frame), n.x, n.y) });
  // Tanzende Menge vor der Bühne im Festzelt
  if (me.map === 'zelt')
    for (const d of DANCERS) {
      const ph = t / 260 + d.seed * 6;
      const hop = Math.max(0, Math.sin(ph)) * 0.18;
      const x = d.x + Math.sin(ph * 0.5) * 0.12;
      list.push({ y: d.y, draw: () => drawSprite(avatarSprite(d.look, d.dir, Math.floor(ph) % 2 ? 1 : 2, d.drink), x, d.y - hop) });
    }
  // Spucker draußen: zwei bei den Autos am Festzelt, einer am Ausgang oben rechts
  if (outside)
    for (const s of SPUCKER)
      list.push({
        y: s.y,
        draw: () => {
          drawSprite(avatarSprite(s.look, s.dir, 0, false), s.x, s.y);
          drawPuke(ctx, sx(s.x + (s.dir === 1 ? -0.45 : 0.45)), sy(s.y), ps, t + s.seed * 900);
        },
      });
  // Eingehakt: goldene Verbindung zwischen den beiden
  const partner = actors.find((a) => a.id === g.couple.with);
  if (partner && Math.hypot(partner.x - me.x, partner.y - me.y) < 4) {
    const hy = (SPR_FOOT / SPR_DENSITY) * 0.42 * ps;
    list.push({
      y: Math.max(me.y, partner.y) + 0.01,
      draw: () => {
        ctx.strokeStyle = 'rgba(233,196,106,0.9)';
        ctx.lineWidth = Math.max(2, 1.5 * ps);
        ctx.setLineDash([3 * ps, 2 * ps]);
        ctx.beginPath();
        ctx.moveTo(sx(me.x), sy(me.y) - hy);
        ctx.lineTo(sx(partner.x), sy(partner.y) - hy);
        ctx.stroke();
        ctx.setLineDash([]);
      },
    });
  }
  list.sort((a, b) => a.y - b.y).forEach((d) => d.draw());

  // Beschriftungen in Bildschirmauflösung
  const fs = Math.round(11 * v.dpr);
  ctx.font = `700 ${fs}px -apple-system, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tag = (text: string, x: number, y: number, bg: string, fg = '#fff') => {
    const w = ctx.measureText(text).width + fs;
    const h = fs * 1.6;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y + 1);
  };
  if (outside)
    for (const b of BUILDINGS) {
      const lx = b.door ? b.door.x + 0.5 : b.x + b.w / 2;
      const ly = b.door ? (b.door.y === b.y ? b.y - 0.6 : b.door.y - 0.9) : b.y + b.h - 1.6;
      const X = sx(lx);
      const Y = sy(ly);
      if (X < -200 || Y < -50 || X > v.W + 200 || Y > v.H + 50) continue;
      const job = JOBS.some((j) => j.map === b.interior);
      tag(job ? `💼 ${b.name}` : b.name, X, Y, b.door ? 'rgba(20,16,10,0.82)' : 'rgba(20,16,10,0.55)', b.door ? '#f6dfa0' : '#ddd');
    }
  else for (const w of map.wc) tag('WC', sx(w.x), sy(w.y) - 0.2 * tile, 'rgba(20,16,10,0.75)', '#9fd3ff');
  // Rasho erzählt im Salon etwas über Messi
  if (me.map === 'friseur') {
    const r = insideNpcs('friseur', t)[0];
    const line = RASHO_MESSI[Math.floor(t / 6500) % RASHO_MESSI.length];
    drawSpeech(ctx, sx(r.x), sy(r.y) - (SPR_H / SPR_DENSITY) * ps * 0.95, line, v.dpr);
  }
  for (const sp of SPOTS) if (sp.map === me.map) tag(sp.name, sx(sp.x), sy(sp.y) - 1.3 * tile, 'rgba(20,16,10,0.85)', '#f6dfa0');
  for (const tr of TALK_ROOMS) if (tr.map === me.map) tag(`🎙️ Gesprächsraum: alle hier hören sich`, sx((tr.x0 + tr.x1) / 2), sy(tr.y0) + 0.35 * tile, 'rgba(20,40,60,0.8)', '#bfe4ff');
  for (const j of JOBS) {
    if (j.map !== me.map) continue;
    const w = g.wait(j.id);
    tag(w ? `💼 ${j.name} · ${w} s` : `💼 ${j.name}`, sx(j.x), sy(j.y) - 1.9 * tile, w ? 'rgba(90,84,72,0.9)' : 'rgba(233,196,106,0.95)', w ? '#e8e2d4' : '#1a1208');
  }

  for (const a of actors) {
    const X = sx(a.x);
    const Y = sy(a.y) - (SPR_FOOT / SPR_DENSITY + 4) * ps;
    const isMe = a === me;
    const hooked = a === partner || (isMe && !!partner);
    tag(`${hooked ? '🔗 ' : ''}${a.name} · ${a.beers}`, X, Y, isMe ? 'rgba(233,196,106,0.95)' : 'rgba(0,0,0,0.6)', isMe ? '#000' : '#fff');
    if (!a.remote && a.drinking > 0) {
      const w = 26 * ps;
      const p = 1 - a.drinking / a.drinkTotal;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(X - w / 2, Y + fs, w, 3 * ps);
      ctx.fillStyle = '#f2b632';
      ctx.fillRect(X - w / 2, Y + fs, w * p, 3 * ps);
    }
    if (!a.remote && a.bladder >= RULES.bladder && a.peeUntil < now) tag('muss mal!', X, Y - fs * 1.8, 'rgba(30,90,200,0.9)');
    if (!a.remote && a.peeUntil > now) tag('🚻 …', X, Y - fs * 1.8, 'rgba(30,90,200,0.9)');
  }

  // Joystick
  if (v.joy) {
    const r = 48 * v.dpr;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3 * v.dpr;
    ctx.beginPath();
    ctx.arc(v.joy.ox, v.joy.oy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(v.joy.ox + v.joy.x * r, v.joy.oy + v.joy.y * r, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Übersichtskarte: ganze Stadt, alle Spieler, Streife und Lokale. */
export function renderOverview(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number, dpr: number) {
  const st = staticOf('stadt');
  const m = MAPS.stadt;
  const k = Math.min(W / st.width, H / st.height);
  const ox = (W - st.width * k) / 2;
  const oy = (H - st.height * k) / 2;
  const tile = 16 * k;
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#14110e';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(st, ox, oy, st.width * k, st.height * k);
  const X = (x: number) => ox + x * tile;
  const Y = (y: number) => oy + y * tile;
  const fs = Math.round(11 * dpr);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tag = (text: string, x: number, y: number, bg: string, fg: string, size = fs) => {
    ctx.font = `700 ${size}px -apple-system, system-ui, sans-serif`;
    const w = ctx.measureText(text).width + size;
    const h = size * 1.6;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y + 1);
  };
  // Lokale
  for (const b of BUILDINGS) {
    if (!b.door) continue;
    const extra = (JOBS.some((j) => j.map === b.interior) ? ' 💼' : '') + (b.game === 'bank' ? ' 🪙' : '');
    tag(b.name.split(' · ')[0] + extra, X(b.x + b.w / 2), Y(b.y + b.h / 2), 'rgba(20,16,10,0.8)', '#f6dfa0', Math.round(fs * 0.9));
  }
  for (const j of JOBS) if (j.map === 'stadt') tag('💼 Job', X(j.x), Y(j.y), 'rgba(233,196,106,0.95)', '#1a1208', Math.round(fs * 0.9));
  // Streife
  for (const p of g.patrols(g.now())) {
    ctx.fillStyle = '#ff453a';
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), 4 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Spieler (wer drinnen ist, steht an der Tür seines Lokals)
  const where = (a: Actor) => {
    if (a.map === 'stadt') return { x: a.x, y: a.y, inside: false };
    const d = DOORS.find((d) => d.to === a.map);
    return d ? { x: d.x + 0.5, y: d.y + 0.5, inside: true } : { x: m.spawn.x, y: m.spawn.y, inside: true };
  };
  const all: Actor[] = [...g.bots, ...g.remoteActors(), g.self];
  for (const a of all) {
    const p = where(a);
    const isMe = a === g.self;
    ctx.fillStyle = isMe ? '#e9c46a' : a.id === g.couple.with ? '#ffd98a' : '#ffffff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), (isMe ? 7 : 5) * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    tag(`${p.inside ? '🚪 ' : ''}${isMe ? 'Du' : a.name}`, X(p.x), Y(p.y) - 14 * dpr, isMe ? 'rgba(233,196,106,0.95)' : 'rgba(0,0,0,0.7)', isMe ? '#000' : '#fff');
  }
}

/** Instrument vor der Figur eines Spielmanns (in Bildschirm-Pixeln, ps = Pixel je Stadt-Pixel). */
function drawInstrument(ctx: CanvasRenderingContext2D, instr: Instrument, x: number, y: number, ps: number, dir: number, t: number) {
  const r = (dx: number, dy: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + dx * ps, y + dy * ps, w * ps, h * ps);
  };
  const back = dir === 3;
  if (back) return; // von hinten verdeckt der Körper das Instrument
  switch (instr) {
    case 'trommel':
      r(-4, -11, 8, 5, '#f4f4f2');
      r(-4, -11, 8, 1, '#c8102e');
      r(-4, -7, 8, 1, '#c8102e');
      r(-5, -13 - (Math.floor(t / 130) % 2), 1, 3, '#c99a5a');
      r(4, -13 - (Math.floor(t / 130 + 1) % 2), 1, 3, '#c99a5a');
      break;
    case 'pauke':
      r(-5, -13, 10, 8, '#c8102e');
      r(-5, -13, 10, 1, '#f4f4f2');
      r(-1, -11, 2, 4, '#ffd23f');
      break;
    case 'floete':
      r(-1, -19, 7, 1, '#e0e0e0');
      break;
    case 'lyra':
      r(-2, -22, 5, 7, '#d4a73a');
      r(-1, -21, 3, 5, '#ffe8a8');
      break;
    case 'stab': {
      const up = Math.sin(t / 300) * 2;
      r(4, -26 + up, 1, 18, '#c0c4c8');
      r(3, -28 + up, 3, 3, '#d4a73a');
      break;
    }
  }
}

/** Wandschmuck in der Brasserie: La-Schickeria-Logo und das rosa Trikot Nr. 15. */
let logoImg: HTMLImageElement | null = null;
function brasserieDeko(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, tile: number) {
  if (!logoImg) {
    logoImg = new Image();
    logoImg.src = `${import.meta.env.BASE_URL}brasserie-logo.png`;
  }
  const u = tile / 32;
  // Logo im goldenen Rahmen an der Wand im Nebenraum unten (Lukas' Wunsch)
  const lw = 2 * tile, lh = lw * 0.7, lx = sx(13.1) - lw / 2, ly = sy(26) - lh + 4 * u;
  ctx.fillStyle = '#c9a23a';
  ctx.fillRect(lx - 3 * u, ly - 3 * u, lw + 6 * u, lh + 6 * u);
  ctx.fillStyle = '#111';
  ctx.fillRect(lx, ly, lw, lh);
  if (logoImg.complete && logoImg.naturalWidth) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(logoImg, lx, ly, lw, lh);
    ctx.imageSmoothingEnabled = false;
  }
  // Rosa Trikot im Rahmen (Rückseite mit der 15), links vom Klo-Flur
  const jx = sx(6.1), jy = sy(6) + 2 * u, jw = 2.6 * tile, jh = 1.7 * tile;
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(jx - 3 * u, jy - 3 * u, jw + 6 * u, jh + 6 * u);
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(jx, jy, jw, jh);
  const cx = jx + jw / 2, top = jy + 6 * u, bw = jw * 0.42;
  ctx.fillStyle = '#f4b6bb';
  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, top);
  ctx.lineTo(cx - bw / 2 - 16 * u, top + 6 * u);
  ctx.lineTo(cx - bw / 2 - 12 * u, top + 18 * u);
  ctx.lineTo(cx - bw / 2, top + 14 * u);
  ctx.lineTo(cx - bw / 2, jy + jh - 4 * u);
  ctx.lineTo(cx + bw / 2, jy + jh - 4 * u);
  ctx.lineTo(cx + bw / 2, top + 14 * u);
  ctx.lineTo(cx + bw / 2 + 12 * u, top + 18 * u);
  ctx.lineTo(cx + bw / 2 + 16 * u, top + 6 * u);
  ctx.lineTo(cx + bw / 2, top);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e99aa1';
  for (let k = 1; k < 5; k++) ctx.fillRect(cx - bw / 2, top + k * 8 * u, bw, 1.5 * u);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${Math.round(5 * u)}px -apple-system, system-ui, sans-serif`;
  ctx.fillText('LA SCHICKERIA', cx, top + 9 * u);
  ctx.font = `900 ${Math.round(20 * u)}px -apple-system, system-ui, sans-serif`;
  ctx.fillText('15', cx, top + 30 * u);
}

/** Vape-Automat: schmaler Kasten mit Leuchtfront. */
function drawVapeMachine(ctx: CanvasRenderingContext2D, X: number, Y: number, tile: number, full: boolean) {
  const u = tile / 32;
  const w = 22 * u, h = 34 * u, x = X - w / 2, y = Y - h + 6 * u;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x + 2 * u, Y + 4 * u, w, 4 * u);
  ctx.fillStyle = '#1c1c24';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = full ? '#7048e8' : '#3b3355';
  ctx.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, 5 * u);
  ctx.fillStyle = full ? '#2a2342' : '#1f1b2c';
  ctx.fillRect(x + 2 * u, y + 9 * u, w - 4 * u, 16 * u);
  const cols = ['#e64980', '#4dabf7', '#fab005', '#69db7c'];
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = full ? cols[(r + c) % 4] : '#444';
      ctx.fillRect(x + (4 + c * 5.5) * u, y + (11 + r * 7) * u, 3 * u, 5 * u);
    }
  ctx.fillStyle = '#0d0d10';
  ctx.fillRect(x + 4 * u, y + 27 * u, w - 8 * u, 4 * u);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(4 * u)}px -apple-system, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VAPE', X, y + 4.7 * u);
}

/** Nebelwolke um einen Spieler, der gerade vapt; wird gegen Ende dünner. */
function drawVapeFog(ctx: CanvasRenderingContext2D, X: number, Y: number, tile: number, t: number, left: number, id: string) {
  const u = tile / 32;
  const fade = Math.min(1, left / 8);
  let seed = 0;
  for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 997;
  for (let i = 0; i < 9; i++) {
    const a = t / (1400 + i * 90) + i * 0.7 + seed;
    const r = (14 + (i % 3) * 7) * u;
    const px = X + Math.cos(a) * r;
    const py = Y - 22 * u + Math.sin(a * 1.3) * r * 0.7 - (i % 4) * 4 * u;
    const size = (13 + (i % 4) * 4 + Math.sin(t / 500 + i) * 2) * u;
    ctx.fillStyle = `rgba(235, 238, 245, ${(0.28 + (i % 3) * 0.06) * fade})`;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Flimmernde Leinwand im Kino. */
function kinoLeinwand(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, tile: number, t: number) {
  const u = tile / 32;
  const x0 = sx(1), y0 = sy(1) + 4 * u, w = 14 * tile, h = 22 * u;
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  const p = (t / 4000) % 1;
  g.addColorStop(0, 'rgba(120,170,255,0.25)');
  g.addColorStop(p, 'rgba(255,240,200,0.55)');
  g.addColorStop(1, 'rgba(255,120,160,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = '#1a1208';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(12 * u)}px -apple-system, system-ui, sans-serif`;
  ctx.fillText('LILI-KINO', x0 + w / 2, y0 + h / 2);
}

/** Feste Menge vor der Festzelt-Bühne (Bühne liegt unten, alle schauen nach vorn). */
const DANCERS = (() => {
  const out: { x: number; y: number; look: Look; dir: number; drink: boolean; seed: number }[] = [];
  let k = 0;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 6 + row; i++) {
      const seed = hash(i, row, 97);
      out.push({
        x: 10.2 + i * (11 / (5 + row)) + (seed - 0.5) * 0.5,
        y: 13.2 + row * 0.95 + (hash(row, i, 3) - 0.5) * 0.3,
        look: { g: k % 5 === 4 ? 'o' : k % 2 ? 'w' : 'm', flower: k % 5, hair: (k * 3) % 5, skin: (k * 7) % 4 },
        dir: 0,
        drink: seed > 0.55,
        seed,
      });
      k++;
    }
  return out;
})();

const SPUCKER: { x: number; y: number; dir: number; look: Look; seed: number }[] = [
  { x: 62.6, y: 59.4, dir: 2, look: { g: 'm', flower: 1, hair: 2, skin: 1 }, seed: 0.1 },
  { x: 69.4, y: 59.4, dir: 1, look: { g: 'w', flower: 4, hair: 0, skin: 0 }, seed: 0.6 },
  { x: 79.4, y: 43.6, dir: 2, look: { g: 'm', flower: 3, hair: 3, skin: 2 }, seed: 0.35 },
];

/** Comic-Pfütze mit Tropfen, wer zu viel hatte. */
function drawPuke(ctx: CanvasRenderingContext2D, X: number, Y: number, ps: number, t: number) {
  const s = ps;
  ctx.fillStyle = 'rgba(166, 196, 60, 0.85)';
  ctx.beginPath();
  ctx.ellipse(X + 3 * s, Y + 1 * s, 6 * s, 2.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(206, 226, 110, 0.9)';
  ctx.beginPath();
  ctx.ellipse(X + 1.5 * s, Y + 0.5 * s, 2.4 * s, 1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const ph = (t / 700) % 1;
  if (ph < 0.6) {
    // Schwall in Bögen
    for (let k = 0; k < 4; k++) {
      const f = (ph / 0.6 + k * 0.22) % 1;
      ctx.fillStyle = 'rgba(176, 206, 70, 0.95)';
      ctx.beginPath();
      ctx.arc(X + f * 3 * s, Y - 14 * s + f * f * 14 * s, (1.4 - f * 0.5) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Festzelt: Weinflaschen auf der Weinbar, bunte Cocktails auf der Bar oben. */
function zeltBars(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, tile: number) {
  const p = tile / 32;
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w * p, h * p);
  };
  // Weinbar (linke Theke unten)
  for (let y = 13; y <= 16; y++) {
    const X = sx(3);
    const Y = sy(y);
    const col = ['#5a0f1e', '#c9d36a', '#e89aa8', '#5a0f1e'][y - 13];
    R(X + 6 * p, Y + 4 * p, 6, 16, col);
    R(X + 8 * p, Y - 2 * p, 2, 7, col);
    R(X + 6 * p, Y + 10 * p, 6, 5, '#f1e6c8');
    R(X + 18 * p, Y + 14 * p, 7, 5, 'rgba(240,240,255,0.8)');
    R(X + 21 * p, Y + 19 * p, 1, 5, 'rgba(240,240,255,0.8)');
    R(X + 18 * p, Y + 15 * p, 7, 3, col);
  }
  // Schild über der Weinbar
  ctx.fillStyle = '#4a0f1a';
  ctx.fillRect(sx(1.1), sy(12.15), 2.8 * tile, 0.55 * tile);
  ctx.fillStyle = '#f6dfa0';
  ctx.font = `700 ${Math.round(tile * 0.32)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Weinbar', sx(2.5), sy(12.43));
  // Cocktailbar (Theke oben)
  const cols = ['#ff5fa2', '#7fe0ff', '#ffd23f', '#9bff7a', '#ff8c42'];
  for (let x = 11; x <= 20; x++) {
    const X = sx(x);
    const Y = sy(3);
    const c = cols[x % cols.length];
    R(X + 10 * p, Y + 6 * p, 10, 8, c);
    R(X + 10 * p, Y + 5 * p, 10, 2, 'rgba(255,255,255,0.7)');
    R(X + 14 * p, Y + 14 * p, 2, 5, 'rgba(255,255,255,0.7)');
    R(X + 11 * p, Y + 19 * p, 8, 2, 'rgba(255,255,255,0.7)');
    R(X + 18 * p, Y + 1 * p, 2, 7, '#3fbf5f');
  }
  ctx.fillStyle = '#2a0f30';
  ctx.fillRect(sx(13.2), sy(1.55), 5.6 * tile, 0.55 * tile);
  ctx.fillStyle = '#ff9be0';
  ctx.font = `700 ${Math.round(tile * 0.34)}px Georgia, serif`;
  ctx.fillText('Cocktailbar', sx(16), sy(1.83));
}

/** Standort der Gildeuhr (Fußpunkt, Kacheln). */
export const GILDEUHR = { x: 14.15, y: 56.75 };

/** Gildeuhr in der Stadt: Granitturm, Uhr, drei Bogenfenster, Spitzbogen mit Trommler. */
function drawGildeuhr(ctx: CanvasRenderingContext2D, X: number, Y: number, p: number, t: number) {
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(X + x * p), Math.round(Y + y * p), Math.ceil(w * p), Math.ceil(h * p));
  };
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(X, Y, 10 * p, 3 * p, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = '#a8968c';
  const gd = '#8a786f';
  R(-9, -10, 18, 10, gd); // Sockel
  R(-9, -10, 18, 2, g);
  R(-7, -34, 14, 24, g); // Schaft
  R(-7, -34, 2, 24, '#b8a79d');
  R(-3, -22, 6, 12, '#3a3230'); // Spitzbogen innen
  R(-2, -24, 4, 2, '#3a3230');
  R(-1, -21, 2, 2, '#2a2222'); // Trommler mit Zylinder
  R(-1, -23, 2, 1, '#111');
  R(-1.5, -19, 3, 6, '#3d3a36');
  R(-1.5, -16, 3, 2, '#7a5a3a');
  R(-6, -13, 12, 3, gd); // Tafel
  R(-5, -40, 10, 6, g); // Kopf
  R(-4, -38.5, 2, 2, '#2a2222');
  R(-1, -38.5, 2, 2, '#2a2222');
  R(2, -38.5, 2, 2, '#2a2222');
  R(-6, -50, 12, 10, g);
  R(-3, -54, 6, 4, g);
  // Uhr
  ctx.fillStyle = '#2a2420';
  ctx.beginPath();
  ctx.arc(X, Y - 45 * p, 5 * p, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4efe6';
  ctx.beginPath();
  ctx.arc(X, Y - 45 * p, 4 * p, 0, Math.PI * 2);
  ctx.fill();
  // Zeiger laufen rückwärts
  ctx.strokeStyle = '#111';
  ctx.lineWidth = Math.max(1, p * 0.8);
  const a = -(t / 60000) * Math.PI * 2;
  ctx.beginPath();
  ctx.moveTo(X, Y - 45 * p);
  ctx.lineTo(X + Math.sin(a) * 3.2 * p, Y - 45 * p - Math.cos(a) * 3.2 * p);
  ctx.moveTo(X, Y - 45 * p);
  ctx.lineTo(X + Math.sin(a / 12) * 2 * p, Y - 45 * p - Math.cos(a / 12) * 2 * p);
  ctx.stroke();
}

/** Eiswaffel in der Hand, Kugeln übereinander. */
function drawEis(ctx: CanvasRenderingContext2D, X: number, Y: number, ps: number, dir: number, kugeln: string[]) {
  if (dir === 3) return; // von hinten sieht man es nicht
  const hx = X + (dir === 1 ? -9 : 9) * ps;
  const hy = Y - 22 * ps;
  ctx.fillStyle = '#d9a35a';
  ctx.beginPath();
  ctx.moveTo(hx - 3 * ps, hy);
  ctx.lineTo(hx + 3 * ps, hy);
  ctx.lineTo(hx, hy + 7 * ps);
  ctx.fill();
  kugeln.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(hx + (i % 2 ? 0.6 : -0.6) * ps, hy - 1.5 * ps - i * 3.2 * ps, 3.2 * ps, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(hx - 1.6 * ps, hy - 3.2 * ps - i * 3.2 * ps, 1.2 * ps, 1.2 * ps);
  });
}

/** Boxautomat am Straßenrand: roter Kasten, Leuchtanzeige mit dem Rundenrekord, Boxball. */
function drawBoxautomat(ctx: CanvasRenderingContext2D, X: number, Y: number, p: number, best: number, t: number) {
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(X + x * p), Math.round(Y + y * p), Math.ceil(w * p), Math.ceil(h * p));
  };
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(X, Y, 8 * p, 2.5 * p, 0, 0, Math.PI * 2);
  ctx.fill();
  R(-6, -30, 12, 30, '#c8102e');
  R(-6, -30, 2, 30, '#e8384e');
  R(-6, -2, 12, 2, '#6a0816');
  R(-5, -28, 10, 6, '#0a0203');
  ctx.fillStyle = best ? '#ff3b3b' : '#5a1a1e';
  ctx.font = `900 ${Math.max(5, 5 * p)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(best).padStart(3, '0'), X, Y - 25 * p);
  R(-4, -20, 8, 2, '#ffd23f');
  // Boxball am Arm, wippt leicht
  const bob = Math.sin(t / 400) * 0.6;
  R(4, -17, 4, 2, '#888');
  ctx.fillStyle = '#7a1a10';
  ctx.beginPath();
  ctx.arc(X + 9 * p, Y + (-15 + bob) * p, 3.4 * p, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.arc(X + 8 * p, Y + (-16.2 + bob) * p, 1 * p, 0, Math.PI * 2);
  ctx.fill();
  R(-4, -10, 8, 3, '#f4f1ea');
}

/** Glockenspiel am Stadthaus in der Stadtansicht: Klinkerfeld, schwingende Glocken, wandernde Figuren. */
function glockenspielKlein(ctx: CanvasRenderingContext2D, X: number, Y: number, p: number, t: number) {
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(X + x * p, Y + y * p, w * p, h * p);
  };
  R(0, 0, 44, 13, '#8a4234');
  for (let y = 0; y < 13; y += 2) R(0, y, 44, 0.5, '#6a2e24');
  // Uhr
  ctx.fillStyle = '#f4efe6';
  ctx.beginPath();
  ctx.arc(X + 5 * p, Y + 4 * p, 3 * p, 0, Math.PI * 2);
  ctx.fill();
  // Glocken
  for (let i = 0; i < 6; i++) {
    const sw = Math.sin(t / 380 + i) * 0.8;
    R(12 + i * 5 + sw, 1, 3, 3, '#3c4044');
  }
  // Sims mit Figuren
  R(0, 9, 44, 2, '#3f4a44');
  for (let k = 0; k < 5; k++) {
    const x = ((t / 1000) * 3 + k * 9) % 44;
    R(x, 6, 2, 3, ['#3c5a3a', '#efe9dc', '#6a8ab0', '#4a4a4e', '#2f4a3a'][k]);
  }
}

/** Kleiner Käfig um eine Figur (Fußpunkt x, y; p = Pixelgröße). */
function drawCage(ctx: CanvasRenderingContext2D, x: number, y: number, p: number) {
  const w = 22 * p;
  const h = 34 * p;
  const x0 = x - w / 2;
  const y0 = y - h + 2 * p;
  ctx.fillStyle = '#3a3a40';
  ctx.fillRect(x0, y0, w, 2 * p);
  ctx.fillRect(x0, y0 + h - 2 * p, w, 2 * p);
  ctx.fillStyle = '#8a8f98';
  for (let k = 0; k <= 5; k++) ctx.fillRect(x0 + (k * (w - p)) / 5, y0, p, h);
  ctx.fillStyle = '#c9ced4';
  for (let k = 0; k <= 5; k++) ctx.fillRect(x0 + (k * (w - p)) / 5, y0 + 2 * p, p * 0.5, h - 4 * p);
  ctx.fillStyle = '#e0b84a';
  ctx.fillRect(x - 2 * p, y0 + h * 0.45, 4 * p, 4 * p);
}

/** Sprechblase über einer Figur (Fußpunkt x, y in Bildschirm-Pixeln). */
function drawSpeech(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, scale: number) {
  const fs = Math.max(11, Math.round(12 * scale));
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  const maxW = fs * 16;
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? line + ' ' + w : w;
    if (ctx.measureText(tryLine).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = tryLine;
  }
  if (line) lines.push(line);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs;
  const h = lines.length * fs * 1.25 + fs * 0.6;
  const bx = Math.max(4, Math.min(ctx.canvas.width - w - 4, x - w / 2));
  const by = y - h - fs * 0.6;
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, fs * 0.6);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - fs * 0.4, by + h - 1);
  ctx.lineTo(x + fs * 0.4, by + h - 1);
  ctx.lineTo(x, by + h + fs * 0.5);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, bx + fs / 2, by + fs * 0.35 + i * fs * 1.25));
}
