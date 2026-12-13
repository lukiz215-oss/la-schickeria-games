/**
 * Mini-Spiele an den Jahrmarktsbuden: Dosenwerfen (wischen) und Schießbude (zielen, loslassen).
 * Läuft als Fenster über dem Spiel; die Spielfigur steht so lange an der Bude.
 */
import { useEffect, useRef, useState } from 'preact/hooks';

const W = 320;
const H = 420;

type Done = (won: boolean) => void;

export function MiniGame({ game, onDone }: { game: 'dosen' | 'schiessen'; onDone: Done }) {
  const [msg, setMsg] = useState(game === 'dosen' ? 'Wisch nach oben, um zu werfen. 3 Bälle für 6 Dosen.' : 'Ziel mit dem Finger, loslassen schießt. 3 Treffer aus 5 Schuss.');
  const [left, setLeft] = useState(game === 'dosen' ? 3 : 5);
  const [result, setResult] = useState<boolean | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const finish = (won: boolean) => {
      setResult(won);
      setTimeout(() => doneRef.current(won), 1400);
    };
    const pos = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    const stop = game === 'dosen' ? dosen(ctx, c, pos, setLeft, setMsg, finish) : schiessen(ctx, c, pos, setLeft, setMsg, finish);
    return stop;
  }, []);

  return (
    <div class="pf-mini">
      <div class="pf-mini-card">
        <div class="pf-mini-head">
          <b>{game === 'dosen' ? '🥫 Dosenwerfen' : '🎯 Schießbude'}</b>
          <span>{game === 'dosen' ? `Bälle: ${left}` : `Schuss: ${left}`}</span>
          <button onClick={() => doneRef.current(false)} aria-label="Aufhören">
            ✕
          </button>
        </div>
        <canvas ref={ref} class="pf-mini-canvas" style={{ aspectRatio: `${W} / ${H}` }} />
        <p class={`pf-mini-msg ${result === true ? 'win' : result === false ? 'lose' : ''}`}>{msg}</p>
      </div>
    </div>
  );
}

type Pos = (e: PointerEvent) => { x: number; y: number };

/* ------------------------------------------------------------------ */
/* Dosenwerfen                                                          */
/* ------------------------------------------------------------------ */

function dosen(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const CW = 34;
  const CH = 44;
  const shelf = 190;
  type Can = { x: number; y: number; row: number; i: number; up: boolean; fall: number; vx: number; color: string };
  const cols = ['#c8102e', '#ffd23f', '#4dabf7', '#7ad37a', '#f783ac', '#e8e8e8'];
  const cans: Can[] = [];
  const rows = [3, 2, 1];
  let k = 0;
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) cans.push({ x: W / 2 - (n * CW) / 2 + i * CW + CW / 2, y: shelf - row * CH, row, i, up: true, fall: 0, vx: 0, color: cols[k++] });
  });
  /** Dose ruht auf (row-1, i) und (row-1, i+1) */
  const supported = (cn: Can) => cn.row === 0 || cans.filter((o) => o.row === cn.row - 1 && (o.i === cn.i || o.i === cn.i + 1)).every((o) => o.up);
  let balls = 3;
  let ball: { x: number; y: number; vx: number; vy: number; r: number } | null = null;
  let start: { x: number; y: number; t: number } | null = null;
  let over = false;
  let raf = 0;
  let last = performance.now();

  const knock = (cn: Can, dir: number) => {
    if (!cn.up) return;
    cn.up = false;
    cn.vx = dir * (40 + Math.random() * 60);
  };

  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    // Ball
    if (ball) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.r = Math.max(6, ball.r - 10 * dt); // fliegt weg
      for (const cn of cans) {
        if (!cn.up) continue;
        if (Math.abs(ball.x - cn.x) < CW / 2 + ball.r * 0.6 && ball.y < cn.y && ball.y > cn.y - CH) {
          knock(cn, Math.sign(ball.x - cn.x) || 1);
          // Schwung reißt manchmal die Nachbardose mit
          const nb = cans.find((o) => o.up && o.row === cn.row && Math.abs(o.i - cn.i) === 1 && Math.sign(o.x - cn.x) === Math.sign(ball!.vx || 1));
          if (nb && Math.random() < 0.45) knock(nb, Math.sign(nb.x - cn.x));
          ball.vy *= 0.35;
          ball.vx *= 0.5;
        }
      }
      if (ball.y < 30 || ball.x < -20 || ball.x > W + 20 || Math.abs(ball.vy) < 60) {
        ball = null;
        setTimeout(check, 500);
      }
    }
    // Ungestützte Dosen fallen
    for (const cn of cans) if (cn.up && !supported(cn)) knock(cn, Math.random() < 0.5 ? -1 : 1);
    for (const cn of cans)
      if (!cn.up && cn.fall < 1) {
        cn.fall = Math.min(1, cn.fall + dt * 2.2);
        cn.x += cn.vx * dt;
      }
    draw();
    raf = requestAnimationFrame(loop);
  };

  const check = () => {
    if (over) return;
    const standing = cans.filter((cn) => cn.up).length;
    if (!standing) {
      over = true;
      setMsg('Alle Dosen sind gefallen!');
      finish(true);
    } else if (!balls) {
      over = true;
      setMsg(`${standing} ${standing === 1 ? 'Dose steht' : 'Dosen stehen'} noch. Schade!`);
      finish(false);
    }
  };

  const draw = () => {
    // Budenhintergrund
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 40) {
      ctx.fillStyle = (x / 40) % 2 ? '#f4f1ea' : '#c8102e';
      ctx.fillRect(x, 0, 40, 26);
    }
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(30, shelf, W - 60, 12);
    ctx.fillStyle = '#7a4a28';
    ctx.fillRect(0, H - 70, W, 70);
    ctx.fillStyle = '#c99a5a';
    ctx.fillRect(0, H - 70, W, 6);
    // Dosen
    for (const cn of [...cans].sort((a, b) => Number(a.up) - Number(b.up))) {
      ctx.save();
      const fy = cn.up ? 0 : cn.fall * (H - 90 - cn.y);
      ctx.translate(cn.x, cn.y - CH / 2 + fy);
      ctx.rotate(cn.up ? 0 : cn.fall * 1.6 * Math.sign(cn.vx || 1));
      ctx.globalAlpha = cn.up ? 1 : 1 - cn.fall * 0.3;
      ctx.fillStyle = cn.color;
      ctx.fillRect(-CW / 2 + 2, -CH / 2, CW - 4, CH);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-CW / 2 + 5, -CH / 2 + 3, 5, CH - 6);
      ctx.fillStyle = '#c0c4c8';
      ctx.fillRect(-CW / 2 + 2, -CH / 2, CW - 4, 4);
      ctx.fillRect(-CW / 2 + 2, CH / 2 - 4, CW - 4, 4);
      ctx.restore();
    }
    // Bälle im Korb
    for (let i = 0; i < balls; i++) {
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(W / 2 - 30 + i * 30, H - 32, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (ball) {
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };

  const down = (e: PointerEvent) => {
    if (over || ball || !balls) return;
    const p = pos(e);
    start = { ...p, t: performance.now() };
    c.setPointerCapture(e.pointerId);
  };
  const up = (e: PointerEvent) => {
    if (!start || over || ball) return;
    const p = pos(e);
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    const dtm = Math.max(60, performance.now() - start.t);
    start = null;
    if (dy > -25) return;
    // Richtung aus dem Wisch, Tempo aus der Geschwindigkeit, ein bisschen Zittern
    const len = Math.hypot(dx, dy);
    const speed = Math.min(1100, Math.max(520, (len / dtm) * 900));
    const wob = (Math.random() - 0.5) * 0.08;
    const ang = Math.atan2(dy, dx) + wob;
    ball = { x: W / 2, y: H - 40, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 12 };
    balls--;
    setLeft(balls);
  };
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointerup', up);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
    c.removeEventListener('pointerup', up);
  };
}

/* ------------------------------------------------------------------ */
/* Schießbude                                                           */
/* ------------------------------------------------------------------ */

function schiessen(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  type Target = { row: number; x: number; hit: number; kind: 'stern' | 'rose' };
  const rowsY = [110, 190, 270];
  const speeds = [70, -95, 120];
  const targets: Target[] = [];
  rowsY.forEach((_, row) => {
    for (let i = 0; i < 4; i++) targets.push({ row, x: i * 95 + row * 30, hit: 0, kind: (i + row) % 2 ? 'rose' : 'stern' });
  });
  let shots = 5;
  let hits = 0;
  let aim = { x: W / 2, y: 200 };
  let aiming = false;
  let flash = 0;
  let shotAt: { x: number; y: number; t: number } | null = null;
  let over = false;
  let raf = 0;
  let last = performance.now();
  const span = 95 * 4;

  const cross = (t: number) => ({ x: aim.x + Math.sin(t / 260) * 9 + Math.sin(t / 97) * 4, y: aim.y + Math.cos(t / 310) * 8 + Math.sin(t / 131) * 3 });

  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    for (const tg of targets) {
      tg.x += speeds[tg.row] * dt;
      tg.x = ((tg.x % span) + span) % span;
      if (tg.hit) tg.hit = Math.min(1, tg.hit + dt * 2);
    }
    flash = Math.max(0, flash - dt * 4);
    draw(t);
    raf = requestAnimationFrame(loop);
  };

  const tx = (tg: Target) => tg.x - 30;

  const draw = (t: number) => {
    ctx.fillStyle = '#14301f';
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 40) {
      ctx.fillStyle = (x / 40) % 2 ? '#f4f1ea' : '#1d6f42';
      ctx.fillRect(x, 0, 40, 26);
    }
    // Lichterkette
    for (let x = 10; x < W; x += 24) {
      ctx.fillStyle = ['#ffd23f', '#ff6b6b', '#4dabf7'][(x / 24) % 3 | 0];
      ctx.beginPath();
      ctx.arc(x, 40 + Math.sin(x) * 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    rowsY.forEach((y) => {
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(0, y + 24, W, 6);
    });
    for (const tg of targets) {
      const x = tx(tg);
      const y = rowsY[tg.row];
      if (x < -30 || x > W + 30) continue;
      ctx.save();
      ctx.translate(x, y);
      if (tg.hit) {
        ctx.rotate(tg.hit * 1.4);
        ctx.globalAlpha = 1 - tg.hit * 0.8;
      }
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8102e';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tg.kind === 'rose' ? '#e63946' : '#ffd23f';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a8f96';
      ctx.fillRect(-2, 20, 4, 6);
      ctx.restore();
    }
    // Theke mit Gewehr
    ctx.fillStyle = '#7a4a28';
    ctx.fillRect(0, H - 70, W, 70);
    ctx.fillStyle = '#c99a5a';
    ctx.fillRect(0, H - 70, W, 6);
    for (let i = 0; i < shots; i++) {
      ctx.fillStyle = '#d4a73a';
      ctx.fillRect(20 + i * 14, H - 46, 6, 16);
    }
    ctx.fillStyle = '#f4f1ea';
    ctx.font = '600 15px system-ui';
    ctx.fillText(`Treffer ${hits}/3`, W - 100, H - 32);
    if (shotAt && t - shotAt.t < 400) {
      ctx.fillStyle = 'rgba(255,230,120,0.9)';
      ctx.beginPath();
      ctx.arc(shotAt.x, shotAt.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (flash) {
      ctx.fillStyle = `rgba(255,255,255,${flash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }
    // Fadenkreuz
    const p = cross(t);
    ctx.strokeStyle = aiming ? '#ffd23f' : 'rgba(255,210,63,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.moveTo(p.x - 24, p.y);
    ctx.lineTo(p.x - 6, p.y);
    ctx.moveTo(p.x + 6, p.y);
    ctx.lineTo(p.x + 24, p.y);
    ctx.moveTo(p.x, p.y - 24);
    ctx.lineTo(p.x, p.y - 6);
    ctx.moveTo(p.x, p.y + 6);
    ctx.lineTo(p.x, p.y + 24);
    ctx.stroke();
  };

  const fire = () => {
    if (over || !shots) return;
    const t = performance.now();
    const p = cross(t);
    shots--;
    setLeft(shots);
    flash = 1;
    shotAt = { ...p, t };
    const tg = targets.find((o) => !o.hit && Math.hypot(tx(o) - p.x, rowsY[o.row] - p.y) < 18);
    if (tg) {
      tg.hit = 0.01;
      hits++;
    }
    if (hits >= 3) {
      over = true;
      setMsg('Drei Treffer! Du bekommst eine Rose.');
      finish(true);
    } else if (!shots) {
      over = true;
      setMsg(`${hits} Treffer. Für die Rose braucht es 3.`);
      finish(false);
    } else setMsg(tg ? `Treffer! Noch ${3 - hits}.` : 'Daneben.');
  };

  const down = (e: PointerEvent) => {
    aiming = true;
    const p = pos(e);
    aim = { x: p.x, y: p.y - (e.pointerType === 'mouse' ? 0 : 40) }; // Kreuz über dem Finger, damit man es sieht
    c.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!aiming && e.pointerType !== 'mouse') return;
    const p = pos(e);
    aim = { x: p.x, y: p.y - (e.pointerType === 'mouse' ? 0 : 40) };
  };
  const up = () => {
    if (!aiming) return;
    aiming = false;
    fire();
  };
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointermove', move);
  c.addEventListener('pointerup', up);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
    c.removeEventListener('pointermove', move);
    c.removeEventListener('pointerup', up);
  };
}
