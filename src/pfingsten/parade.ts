/**
 * Spielmannszug: zieht in festen Abständen über den Markt. Alles hängt nur an der Spielzeit,
 * darum sehen alle Handys den Zug an derselben Stelle (wie die Ordnungsamt-Streife).
 */
import { PARADE } from './map';

export const PARADE_RULES = {
  everyMs: 150_000, // alle 2,5 Minuten
  offsetMs: 40_000, // erster Zug 40 s nach Spielzeit-Null
  speed: 1.5, // Kacheln pro Sekunde
  rows: 5, // Reihen zu je zwei Musikern, dazu der Tambourmajor vorn
  spacing: 1.1, // Abstand der Reihen
  alongRadius: 2.6, // so nah muss man mitlaufen
  alongMs: 8000, // so lange mitlaufen für das Freibier
  hearRadius: 18, // ab hier hört man die Musik
};

export type Instrument = 'stab' | 'floete' | 'trommel' | 'pauke' | 'lyra';

export interface Marcher {
  x: number;
  y: number;
  dir: number;
  instr: Instrument;
}

function pathLen() {
  let l = 0;
  for (let i = 0; i + 1 < PARADE.length; i++) l += Math.hypot(PARADE[i + 1][0] - PARADE[i][0], PARADE[i + 1][1] - PARADE[i][1]);
  return l;
}

/** Punkt auf dem Weg nach Strecke d (vor dem Start: am Anfang, danach: am Ende). */
function at(d: number): { x: number; y: number; nx: number; ny: number; dir: number } {
  if (PARADE.length < 2) return { x: -10, y: -10, nx: 0, ny: 1, dir: 0 };
  let rest = Math.max(0, d);
  for (let i = 0; i + 1 < PARADE.length; i++) {
    const [ax, ay] = PARADE[i];
    const [bx, by] = PARADE[i + 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    if (rest <= len || i + 2 === PARADE.length) {
      const f = Math.min(1, rest / len);
      const dx = (bx - ax) / len;
      const dy = (by - ay) / len;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : dy > 0 ? 0 : 3;
      return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, nx: -dy, ny: dx, dir };
    }
    rest -= len;
  }
  return { x: PARADE[0][0], y: PARADE[0][1], nx: 0, ny: 1, dir: 0 };
}

/** Laufender Zug zur Spielzeit `now` (ms) oder null. `id` zählt die Züge durch. */
export function paradeAt(now: number): { id: number; marchers: Marcher[]; startsIn: number } | null {
  if (PARADE.length < 2) return null;
  const L = pathLen();
  const R = PARADE_RULES;
  const tail = (R.rows + 1) * R.spacing;
  const dur = ((L + tail) / R.speed) * 1000;
  const t = now - R.offsetMs;
  const id = Math.floor(t / R.everyMs);
  const local = t - id * R.everyMs;
  if (local < 0 || local > dur) return { id, marchers: [], startsIn: R.everyMs - local };
  const head = (local / 1000) * R.speed;
  const marchers: Marcher[] = [];
  const order: Instrument[] = ['floete', 'floete', 'lyra', 'trommel', 'pauke'];
  const lead = at(head);
  if (head <= L) marchers.push({ x: lead.x, y: lead.y, dir: lead.dir, instr: 'stab' });
  for (let r = 0; r < R.rows; r++) {
    const d = head - (r + 1) * R.spacing;
    if (d < 0 || d > L) continue;
    const p = at(d);
    for (const side of [-1, 1]) marchers.push({ x: p.x + p.nx * side * 0.45, y: p.y + p.ny * side * 0.45, dir: p.dir, instr: order[r % order.length] });
  }
  return { id, marchers, startsIn: 0 };
}

/** Abstand zum nächsten Musiker (Infinity, wenn kein Zug läuft). */
export function paradeDistance(now: number, x: number, y: number) {
  const p = paradeAt(now);
  if (!p) return Infinity;
  let best = Infinity;
  for (const m of p.marchers) best = Math.min(best, Math.hypot(m.x - x, m.y - y));
  return best;
}
