import { useEffect, useRef, useState } from 'preact/hooks';

const W = 520;
const H = 400;

/** Figuren, die auf dem Sims von der linken zur rechten Öffnung ziehen (Stadthaus Wildeshausen). */
type Fig = 'schaefer' | 'schaf' | 'frau' | 'bauer' | 'pferd' | 'wagen' | 'soldat';
const ZUG: { f: Fig; gap: number }[] = [
  { f: 'schaefer', gap: 0 },
  { f: 'schaf', gap: 34 },
  { f: 'schaf', gap: 26 },
  { f: 'frau', gap: 46 },
  { f: 'bauer', gap: 44 },
  { f: 'pferd', gap: 70 },
  { f: 'wagen', gap: 58 },
  { f: 'soldat', gap: 70 },
  { f: 'soldat', gap: 28 },
];
const ZUG_LEN = ZUG.reduce((s, z) => s + z.gap, 0) + 220;

/** Glockenspiel: Glocken, Uhr mit echter Zeit, Figurenzug in Endlosschleife. Auf Wunsch mit Glockenklang. */
export function Glockenspiel({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ton, setTon] = useState(false);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    ctx.scale(dpr, dpr);
    let raf = 0;
    const loop = (t: number) => {
      draw(ctx, t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Glockenmelodie: einfache Glockentöne über WebAudio, immer wieder von vorn
  useEffect(() => {
    if (!ton) return;
    const ac = audio.current ?? new AudioContext();
    audio.current = ac;
    void ac.resume();
    const notes = [72, 76, 79, 84, 79, 76, 72, 74, 77, 81, 77, 74, 72, 67, 72];
    let i = 0;
    const bell = (midi: number) => {
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      const now = ac.currentTime;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.22, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      g.connect(ac.destination);
      for (const [mul, amp] of [[1, 1], [2.76, 0.35], [5.4, 0.15]]) {
        const o = ac.createOscillator();
        const og = ac.createGain();
        o.frequency.value = f * mul;
        og.gain.value = amp;
        o.connect(og).connect(g);
        o.start(now);
        o.stop(now + 1.9);
      }
    };
    const id = setInterval(() => {
      bell(notes[i % notes.length]);
      i++;
    }, 420);
    return () => clearInterval(id);
  }, [ton]);
  useEffect(() => () => void audio.current?.close(), []);

  return (
    <div class="pf-mini" onClick={onClose}>
      <div class="pf-glocken" onClick={(e) => e.stopPropagation()}>
        <canvas ref={ref} style={{ width: '100%', aspectRatio: `${W} / ${H}` }} aria-label="Glockenspiel am Stadthaus" />
        <p>Glockenspiel am Stadthaus</p>
        <div class="pf-glocken-btns">
          <button onClick={() => setTon(!ton)}>{ton ? '🔕 Ton aus' : '🔔 Glocken anhören'}</button>
          <button class="pf-menu-close" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}

function draw(ctx: CanvasRenderingContext2D, t: number) {
  // Klinkerwand
  ctx.fillStyle = '#9a4a3a';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 9) {
    const off = (y / 9) % 2 ? 0 : 14;
    for (let x = -14 + off; x < W; x += 28) {
      const v = ((x * 7 + y * 13) % 5) - 2;
      ctx.fillStyle = `rgb(${150 + v * 8}, ${70 + v * 4}, ${55 + v * 3})`;
      ctx.fillRect(x + 1, y + 1, 26, 7);
    }
  }
  // senkrechte Klinkerpfeiler
  for (const x of [20, 190, 330, 500]) {
    ctx.fillStyle = 'rgba(80,30,20,0.25)';
    ctx.fillRect(x, 0, 14, 300);
  }
  // Uhr mit echter Uhrzeit (deutsche Zeit)
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  const cx = 95;
  const cy = 160;
  ctx.strokeStyle = '#f4efe6';
  ctx.lineCap = 'round';
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * 40, cy - Math.cos(a) * 40);
    ctx.lineTo(cx + Math.sin(a) * 54, cy - Math.cos(a) * 54);
    ctx.stroke();
  }
  const hand = (ang: number, len: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(ang) * len, cy - Math.cos(ang) * len);
    ctx.stroke();
  };
  const m = now.getMinutes() + now.getSeconds() / 60;
  hand(((now.getHours() % 12) + m / 60) * (Math.PI / 6), 26, 6);
  hand((m / 60) * Math.PI * 2, 42, 4);
  // Glocken, sie schwingen versetzt
  const bells: [number, number, number][] = [
    [95, 22, 1], [70, 75, 0.9], [118, 75, 0.9],
    [265, 30, 1.2], [240, 70, 0.9], [288, 70, 0.9], [265, 140, 1.2], [238, 188, 0.9], [285, 188, 0.9],
    [432, 22, 1.2], [412, 70, 0.9], [460, 70, 0.9], [438, 130, 1.1], [412, 185, 0.9], [462, 185, 0.9],
  ];
  bells.forEach(([x, y, s], i) => {
    const sw = Math.sin(t / 380 + i * 0.9) * 0.22;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sw);
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(-1.5, -10 * s, 3, 8 * s);
    ctx.fillStyle = '#3c4044';
    ctx.beginPath();
    ctx.moveTo(-8 * s, 0);
    ctx.quadraticCurveTo(-10 * s, 22 * s, -16 * s, 28 * s);
    ctx.lineTo(16 * s, 28 * s);
    ctx.quadraticCurveTo(10 * s, 22 * s, 8 * s, 0);
    ctx.quadraticCurveTo(0, -6 * s, -8 * s, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-5 * s, 4 * s, 3 * s, 18 * s);
    ctx.fillStyle = '#1e2124';
    ctx.beginPath();
    ctx.arc(Math.sin(sw * 3) * 6 * s, 28 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  // Drei Öffnungen
  const doors = [
    { x: 30, w: 110 },
    { x: 205, w: 110 },
    { x: 385, w: 110 },
  ];
  for (const d of doors) {
    ctx.fillStyle = '#1c1410';
    ctx.fillRect(d.x, 232, d.w, 80);
    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(d.x - 4, 228, d.w + 8, 6);
  }
  // Mitteltür: grau, öffnet und schließt sich langsam
  const open = (Math.sin(t / 2200) + 1) / 2;
  ctx.fillStyle = '#7d7f80';
  ctx.fillRect(205, 232, 55 * (1 - open), 80);
  ctx.fillRect(315 - 55 * (1 - open), 232, 55 * (1 - open), 80);
  // Figurenzug: läuft von links nach rechts über den Sims
  const speed = 26; // px pro Sekunde
  const base = ((t / 1000) * speed) % ZUG_LEN;
  let pos = 0;
  for (const z of ZUG) {
    pos += z.gap;
    const x = 20 + ((base - pos + ZUG_LEN) % ZUG_LEN) - 100;
    if (x < -40 || x > W + 40) continue;
    ctx.save();
    ctx.translate(x, 312);
    ctx.scale(0.78, 0.78);
    figur(ctx, z.f, 0, 0, t + x * 7);
    ctx.restore();
  }
  // Wand vor den Öffnungen: Figuren verschwinden zwischen den Türen hinter dem Mauerwerk
  for (const [a, b] of [[0, 30], [140, 205], [315, 385], [495, W]]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(a, 228, b - a, 84);
    ctx.clip();
    ctx.fillStyle = '#9a4a3a';
    ctx.fillRect(a, 228, b - a, 84);
    for (let y = 225; y < 312; y += 9) {
      const off = (y / 9) % 2 ? 0 : 14;
      for (let x = -14 + off; x < W; x += 28) {
        const v = ((x * 7 + y * 13) % 5) - 2;
        ctx.fillStyle = `rgb(${150 + v * 8}, ${70 + v * 4}, ${55 + v * 3})`;
        ctx.fillRect(x + 1, y + 1, 26, 7);
      }
    }
    ctx.restore();
  }
  // Sims
  ctx.fillStyle = '#3f4a44';
  ctx.fillRect(10, 312, W - 20, 18);
  ctx.fillStyle = '#56645c';
  ctx.fillRect(10, 312, W - 20, 4);
  ctx.fillStyle = '#2c342f';
  ctx.fillRect(20, 330, W - 40, 26);
}

function figur(ctx: CanvasRenderingContext2D, f: Fig, x: number, y: number, t: number) {
  const step = Math.sin(t / 160 + x / 9);
  const R = (dx: number, dy: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + dx, y + dy, w, h);
  };
  const leute = (coat: string, hat: string, extra?: () => void) => {
    R(-6 + step * 2, -22, 5, 22, '#3a2e24');
    R(1 - step * 2, -22, 5, 22, '#3a2e24');
    R(-9, -58, 18, 38, coat);
    R(-6, -72, 12, 14, '#e9c4a0');
    R(-9, -76, 18, 5, hat);
    R(-6, -86, 12, 11, hat);
    extra?.();
  };
  switch (f) {
    case 'schaefer':
      leute('#3c5a3a', '#2a2a2a', () => {
        R(12, -86, 3, 86, '#6b4a2a');
        R(10, -90, 8, 5, '#6b4a2a');
      });
      break;
    case 'soldat':
      leute('#2f4a3a', '#1e2a24', () => {
        R(-9, -58, 18, 4, '#d4b24a');
        R(-3, -96, 6, 10, '#d4b24a');
        R(10, -50, 8, 12, '#b88a4a');
      });
      break;
    case 'bauer':
      R(-6 + step * 2, -22, 5, 22, '#4a3a2a');
      R(1 - step * 2, -22, 5, 22, '#4a3a2a');
      R(-9, -58, 18, 38, '#7a8a4a');
      R(-6, -72, 12, 14, '#e9c4a0');
      R(-8, -78, 16, 7, '#4a3a2a');
      ctx.fillStyle = '#c98a3a';
      ctx.beginPath();
      ctx.arc(x + 14, y - 46 + step, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'frau':
      R(-5 + step, -16, 4, 16, '#3a2e24');
      R(1 - step, -16, 4, 16, '#3a2e24');
      ctx.fillStyle = '#6a8ab0';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 14);
      ctx.lineTo(x + 14, y - 14);
      ctx.lineTo(x + 8, y - 56);
      ctx.lineTo(x - 8, y - 56);
      ctx.fill();
      R(-7, -58, 14, 12, '#c8b48a');
      R(-6, -70, 12, 12, '#e9c4a0');
      R(-7, -74, 14, 6, '#8aa0c0');
      R(-26, -34, 14, 16, '#f4f1ea');
      R(-26, -36, 14, 3, '#c9c4b8');
      break;
    case 'schaf':
      ctx.fillStyle = '#efe9dc';
      ctx.beginPath();
      ctx.ellipse(x, y - 18, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      R(10, -28, 9, 9, '#2a2a2a');
      R(-10, -9, 3, 9, '#2a2a2a');
      R(-3 + step, -9, 3, 9, '#2a2a2a');
      R(5, -9, 3, 9, '#2a2a2a');
      R(10 - step, -9, 3, 9, '#2a2a2a');
      break;
    case 'pferd':
      R(-30, -40, 50, 20, '#4a4a4e');
      R(16, -58, 12, 26, '#4a4a4e');
      R(22, -64, 16, 12, '#4a4a4e');
      R(14, -62, 4, 18, '#2a2a2a');
      for (const [lx, ph] of [[-28, 0], [-20, 1], [10, 1], [16, 0]]) R(lx + (ph ? step : -step) * 2, -20, 5, 20, '#3a3a3e');
      R(-34, -38, 4, 16, '#2a2a2a');
      break;
    case 'wagen': {
      R(-36, -40, 66, 14, '#8a4a22');
      ctx.fillStyle = '#e9dcc0';
      ctx.beginPath();
      ctx.moveTo(x - 34, y - 40);
      ctx.quadraticCurveTo(x - 2, y - 96, x + 28, y - 40);
      ctx.fill();
      ctx.strokeStyle = '#c9b48a';
      ctx.lineWidth = 2;
      for (const k of [-18, -2, 14]) {
        ctx.beginPath();
        ctx.moveTo(x + k, y - 40);
        ctx.lineTo(x + k, y - 78 + Math.abs(k) * 0.6);
        ctx.stroke();
      }
      R(36, -32, 12, 3, '#6b4a2a');
      for (const wx of [-24, 18]) {
        ctx.save();
        ctx.translate(x + wx, y - 13);
        ctx.rotate(t / 300);
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
  }
}
