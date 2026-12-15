/**
 * Mini-Spiele: Dosenwerfen und Schießbude (Jahrmarkt), Glücksrad und Quiz (V-Bank), Bier zapfen (Job in der Brasserie).
 * Läuft als Fenster über dem Spiel; die Spielfigur steht so lange an der Bude.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { QUIZ } from './quiz';

const W = 320;
const H = 420;

type Done = (won: boolean, amount?: number) => void;
export type MiniGameId = 'dosen' | 'schiessen' | 'rad' | 'zapfen' | 'quiz' | 'spuelen' | 'fischjob' | 'werfen';

const TITLE: Record<MiniGameId, string> = { dosen: '🥫 Dosenwerfen', schiessen: '🎯 Schießbude', rad: '🎡 Glücksrad', zapfen: '🍺 Bier zapfen', quiz: '❓ Quiz', spuelen: '🫧 Gläser spülen', fischjob: '🐟 Fischbrötchen verkaufen', werfen: '🍾 Wurfecke' };
const HELP: Record<MiniGameId, string> = {
  dosen: 'Wisch nach oben, um zu werfen. 3 Bälle für 6 Dosen.',
  schiessen: 'Ziel mit dem Finger, loslassen schießt. 3 Treffer aus 5 Schuss.',
  rad: 'Wisch über das Rad, um es anzuschubsen.',
  zapfen: 'Finger drauf halten zum Zapfen, loslassen, wenn Bier und Schaum genau bis zum Eichstrich gehen.',
  quiz: '',
  spuelen: 'Reib mit dem Finger über die Gläser, bis sie glänzen. 15 Sekunden.',
  fischjob: 'Tipp auf das Brötchen, das der Kunde will. 20 Sekunden.',
  werfen: 'Wisch nach oben und wirf leere Gläser und Flaschen ins Loch. 3 von 5 müssen rein.',
};

export function MiniGame({ game, onDone }: { game: MiniGameId; onDone: Done }) {
  const [msg, setMsg] = useState(HELP[game]);
  const [left, setLeft] = useState(game === 'dosen' ? 3 : game === 'schiessen' ? 5 : 0);
  const [result, setResult] = useState<boolean | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finish = (won: boolean, amount?: number) => {
    setResult(won);
    setTimeout(() => doneRef.current(won, amount), 1600);
  };

  useEffect(() => {
    if (game === 'quiz') return;
    const c = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = W * dpr;
    c.height = H * dpr;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const pos = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    const f = { dosen, schiessen, rad, zapfen, spuelen, fischjob, werfen }[game];
    return f(ctx, c, pos, setLeft, setMsg, finish);
  }, []);

  return (
    <div class="pf-mini">
      <div class="pf-mini-card">
        <div class="pf-mini-head">
          <b>{TITLE[game]}</b>
          {left > 0 && <span>{game === 'dosen' ? `Bälle: ${left}` : `Schuss: ${left}`}</span>}
          <button onClick={() => doneRef.current(false)} aria-label="Aufhören">
            ✕
          </button>
        </div>
        {game === 'quiz' ? <Quiz finish={finish} setMsg={setMsg} /> : <canvas ref={ref} class="pf-mini-canvas" style={{ aspectRatio: `${W} / ${H}` }} />}
        <p class={`pf-mini-msg ${result === true ? 'win' : result === false ? 'lose' : ''}`}>{msg}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Quiz an der V-Bank                                                   */
/* ------------------------------------------------------------------ */

function Quiz({ finish, setMsg }: { finish: Done; setMsg: (s: string) => void }) {
  const [item] = useState(() => {
    const it = QUIZ[Math.floor(Math.random() * QUIZ.length)];
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    return { q: it.q, answers: order.map((k) => ({ text: it.a[k], right: k === 0 })) };
  });
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div class="pf-quiz">
      <p class="pf-quiz-q">{item.q}</p>
      {item.answers.map((an, i) => (
        <button
          key={i}
          disabled={picked !== null}
          class={picked === null ? '' : an.right ? 'right' : picked === i ? 'wrong' : ''}
          onClick={() => {
            setPicked(i);
            setMsg(an.right ? 'Richtig!' : `Falsch. Richtig ist: ${item.answers.find((x) => x.right)!.text}`);
            finish(an.right);
          }}
        >
          {an.text}
        </button>
      ))}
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

/* ------------------------------------------------------------------ */
/* Glücksrad an der V-Bank                                              */
/* ------------------------------------------------------------------ */

/** Felder des Glücksrads: Taler-Beträge und drei Nieten (negative Codes, siehe RAD_NIETE). */
const RAD = [20, 30, -1, 25, 40, -3, 20, 35, -2, 25, 30];
export const RAD_NIETE: Record<number, { label: string; text: string }> = {
  [-1]: { label: '💧', text: 'Niete: ein Wasser auf ex' },
  [-2]: { label: '🥤', text: 'Niete: eine Cola auf ex' },
  [-3]: { label: '−2🍺', text: 'Niete: 2 Bier Abzug' },
};
const RAD_COLS = ['#c8102e', '#1d4f8f', '#3a3a42', '#e9c46a', '#2f7a34', '#3a3a42', '#c8102e', '#1d4f8f', '#3a3a42', '#e9c46a', '#2f7a34'];

function rad(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, _setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const cx = W / 2;
  const cy = H / 2 + 10;
  const R = 140;
  const seg = (Math.PI * 2) / RAD.length;
  let ang = Math.random() * Math.PI * 2;
  let vel = 0;
  let spun = false;
  let over = false;
  let raf = 0;
  let last = performance.now();
  let drag: { a: number; t: number; a0: number } | null = null;
  const angAt = (p: { x: number; y: number }) => Math.atan2(p.y - cy, p.x - cx);

  const draw = () => {
    ctx.fillStyle = '#0d0a08';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < RAD.length; i++) {
      ctx.fillStyle = RAD_COLS[i];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, ang + i * seg, ang + (i + 1) * seg);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang + (i + 0.5) * seg);
      ctx.fillStyle = RAD_COLS[i] === '#e9c46a' ? '#1a1208' : '#fff';
      ctx.font = '800 22px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = RAD[i] < 0 ? '800 18px -apple-system, system-ui, sans-serif' : '800 22px -apple-system, system-ui, sans-serif';
      ctx.fillText(RAD[i] < 0 ? RAD_NIETE[RAD[i]].label : String(RAD[i]), R - 12, 0);
      ctx.restore();
    }
    ctx.strokeStyle = '#e9c46a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e9c46a';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1208';
    ctx.font = '800 13px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', cx, cy + 1);
    // Zeiger oben
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - R - 22);
    ctx.lineTo(cx + 14, cy - R - 22);
    ctx.lineTo(cx, cy - R + 8);
    ctx.closePath();
    ctx.fill();
  };
  const result = () => {
    // Zeiger steht oben (−90°): welches Feld liegt dort?
    const a = (((-Math.PI / 2 - ang) % (Math.PI * 2)) + Math.PI * 4) % (Math.PI * 2);
    return RAD[Math.floor(a / seg) % RAD.length];
  };
  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!drag) {
      ang += vel * dt;
      vel *= Math.pow(0.55, dt);
      if (spun && Math.abs(vel) < 0.15 && !over) {
        over = true;
        vel = 0;
        const n = result();
        setMsg(n < 0 ? RAD_NIETE[n].text : `${n} Taler!`);
        finish(n > 0, n);
      }
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    if (spun) return;
    const a = angAt(pos(e));
    drag = { a, t: performance.now(), a0: ang };
    c.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const a = angAt(pos(e));
    let d = a - drag.a;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    const now = performance.now();
    vel = (d / Math.max(0.016, (now - drag.t) / 1000)) * 0.7 + vel * 0.3;
    ang += d;
    drag.a = a;
    drag.t = now;
  };
  const up = () => {
    if (!drag) return;
    drag = null;
    if (Math.abs(vel) < 4) vel = (vel >= 0 ? 1 : -1) * (6 + Math.random() * 4); // zu schwach: das Rad dreht trotzdem
    vel = Math.sign(vel) * Math.min(Math.abs(vel), 22);
    spun = true;
    setMsg('Es dreht sich …');
  };
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointermove', move);
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
    c.removeEventListener('pointermove', move);
    c.removeEventListener('pointerup', up);
    c.removeEventListener('pointercancel', up);
  };
}

/* ------------------------------------------------------------------ */
/* Job: Bier zapfen in der Brasserie                                    */
/* ------------------------------------------------------------------ */

function zapfen(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, _pos: Pos, _setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const gx = W / 2 - 55;
  const gw = 110;
  const top = 120;
  const bottom = 370;
  const mark = top + 40; // Eichstrich
  let beer = 0; // Füllhöhe in px
  let foam = 0;
  let tapping = false;
  let over = false;
  let raf = 0;
  let last = performance.now();
  const draw = () => {
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(0, 0, W, H);
    // Zapfhahn
    ctx.fillStyle = '#c0c4c8';
    ctx.fillRect(W / 2 - 10, 20, 20, 70);
    ctx.fillRect(W / 2 - 40, 20, 80, 16);
    ctx.fillStyle = '#e9c46a';
    ctx.fillRect(W / 2 - 6, 0, 12, 24);
    if (tapping) {
      ctx.fillStyle = '#f2b632';
      ctx.fillRect(W / 2 - 3, 90, 6, bottom - 90 - beer - foam);
    }
    // Glas
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(gx, top, gw, bottom - top);
    ctx.fillStyle = '#f2b632';
    ctx.fillRect(gx + 4, bottom - beer, gw - 8, beer);
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(gx + 4, bottom - beer - foam, gw - 8, foam);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(gx, top, gw, bottom - top);
    // Eichstrich
    ctx.fillStyle = '#ff5a5a';
    ctx.fillRect(gx - 14, mark - 1, gw + 28, 3);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('0,5 l', gx + gw + 8, mark - 6);
  };
  const end = () => {
    if (over) return;
    over = true;
    tapping = false;
    const level = bottom - beer - foam;
    const off = Math.abs(level - mark);
    const goodFoam = foam >= 14 && foam <= 40;
    const q = Math.max(0, 1 - off / 30) * (goodFoam ? 1 : 0.6);
    if (level < top) {
      setMsg('Übergelaufen!');
      finish(false);
    } else if (q < 0.35) {
      setMsg('Zu weit weg vom Eichstrich');
      finish(false);
    } else {
      setMsg(q > 0.85 ? 'Wie vom Wirt persönlich!' : 'Kann man so servieren');
      finish(true, q);
    }
  };
  const loop = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (tapping) {
      beer += 95 * dt;
      foam = Math.min(60, foam + 18 * dt);
      if (bottom - beer - foam < top - 6) end();
    } else if (!over && beer > 0) {
      foam = Math.max(0, foam - 4 * dt); // Schaum setzt sich ab
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    if (over) return;
    tapping = true;
    c.setPointerCapture(e.pointerId);
  };
  const up = () => {
    if (!tapping) return;
    end();
  };
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
    c.removeEventListener('pointerup', up);
    c.removeEventListener('pointercancel', up);
  };
}

/* ------------------------------------------------------------------ */
/* Job: Gläser spülen im Festzelt                                       */
/* ------------------------------------------------------------------ */

function spuelen(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, _setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const glasses = Array.from({ length: 6 }, (_, i) => ({ x: 60 + (i % 3) * 100, y: 140 + Math.floor(i / 3) * 150, dirt: 1, spots: Array.from({ length: 7 }, () => ({ dx: (Math.random() - 0.5) * 40, dy: (Math.random() - 0.5) * 70, r: 4 + Math.random() * 6 })) }));
  const end = performance.now() + 15000;
  let over = false;
  let raf = 0;
  let rub: { x: number; y: number } | null = null;
  const draw = (now: number) => {
    ctx.fillStyle = '#8d8f91';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#5f8fb0';
    ctx.fillRect(10, 60, W - 20, H - 80);
    // Schaum
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let k = 0; k < 18; k++) {
      ctx.beginPath();
      ctx.arc(20 + ((k * 53) % (W - 40)), 70 + ((k * 37) % 40), 8 + (k % 3) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of glasses) {
      ctx.fillStyle = 'rgba(230,245,255,0.35)';
      ctx.fillRect(g.x - 26, g.y - 50, 52, 100);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(g.x - 26, g.y - 50, 52, 100);
      ctx.strokeRect(g.x + 26, g.y - 25, 12, 40);
      for (const sp of g.spots) {
        ctx.fillStyle = `rgba(110, 80, 40, ${0.85 * g.dirt})`;
        ctx.beginPath();
        ctx.arc(g.x + sp.dx, g.y + sp.dy, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (g.dirt <= 0.05) {
        ctx.fillStyle = '#fff';
        ctx.font = '700 22px -apple-system, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✨', g.x + 14, g.y - 34);
      }
    }
    const left = Math.max(0, Math.ceil((end - now) / 1000));
    ctx.fillStyle = '#fff';
    ctx.font = '800 20px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`⏱ ${left} s`, 14, 34);
    ctx.textAlign = 'right';
    ctx.fillText(`${glasses.filter((g) => g.dirt <= 0.05).length} / 6 sauber`, W - 14, 34);
  };
  const loop = (t: number) => {
    if (!over && t >= end) {
      over = true;
      const clean = glasses.filter((g) => g.dirt <= 0.05).length;
      setMsg(`${clean} von 6 Gläsern sauber`);
      finish(clean >= 3, clean / 6);
    }
    draw(t);
    raf = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    rub = pos(e);
    c.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!rub || over) return;
    const p = pos(e);
    const d = Math.hypot(p.x - rub.x, p.y - rub.y);
    for (const g of glasses) if (Math.abs(p.x - g.x) < 34 && Math.abs(p.y - g.y) < 56) g.dirt = Math.max(0, g.dirt - d / 260);
    rub = p;
    if (glasses.every((g) => g.dirt <= 0.05)) {
      over = true;
      setMsg('Alle 6 blitzblank!');
      finish(true, 1);
    }
  };
  const up = () => {
    rub = null;
  };
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointermove', move);
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
    c.removeEventListener('pointermove', move);
    c.removeEventListener('pointerup', up);
    c.removeEventListener('pointercancel', up);
  };
}

/* ------------------------------------------------------------------ */
/* Job: Fischbrötchen verkaufen an der Fischbude                        */
/* ------------------------------------------------------------------ */

const FISCH = [
  { name: 'Matjes', col: '#c46a6a' },
  { name: 'Bismarck', col: '#d9c9a0' },
  { name: 'Backfisch', col: '#d99a3a' },
];

function fischjob(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, _setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const end = performance.now() + 20000;
  const GOAL = 8;
  let sold = 0;
  let missed = 0;
  let want = Math.floor(Math.random() * 3);
  let flash: { ok: boolean; until: number } | null = null;
  let over = false;
  let raf = 0;
  const btn = (i: number) => ({ x: 14 + i * 100, y: 320, w: 92, h: 80 });
  const bun = (x: number, y: number, k: number, s = 1) => {
    ctx.fillStyle = '#e0b878';
    ctx.beginPath();
    ctx.ellipse(x, y, 38 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FISCH[k].col;
    ctx.fillRect(x - 32 * s, y - 4 * s, 64 * s, 8 * s);
    ctx.fillStyle = '#5aa04a';
    ctx.fillRect(x - 28 * s, y + 3 * s, 56 * s, 3 * s);
  };
  const draw = (now: number) => {
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < W; k += 24) {
      ctx.fillStyle = '#1f5fae';
      ctx.fillRect(k, 0, 12, 40);
    }
    // Kunde mit Sprechblase
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(W / 2 - 30, 120, 60, 90);
    ctx.fillStyle = '#f1c7a3';
    ctx.beginPath();
    ctx.arc(W / 2, 100, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(W / 2 - 22, 58, 44, 22);
    ctx.fillRect(W / 2 - 30, 78, 60, 5);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(W / 2 + 34, 56, 110, 64, 12);
    ctx.fill();
    ctx.stroke();
    bun(W / 2 + 89, 80, want, 0.55);
    ctx.fillStyle = '#222';
    ctx.font = '700 13px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Einmal ${FISCH[want].name}!`, W / 2 + 89, 108);
    // Tresen
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(0, 230, W, 70);
    ctx.fillStyle = '#d9d4c8';
    ctx.fillRect(0, 230, W, 8);
    for (let i = 0; i < 3; i++) {
      const b = btn(i);
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      bun(b.x + b.w / 2, b.y + 30, i, 0.95);
      ctx.fillStyle = '#222';
      ctx.font = '700 13px -apple-system, system-ui, sans-serif';
      ctx.fillText(FISCH[i].name, b.x + b.w / 2, b.y + 68);
    }
    if (flash && flash.until > now) {
      ctx.fillStyle = flash.ok ? 'rgba(47,122,52,0.35)' : 'rgba(200,30,40,0.35)';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = '#1a1208';
    ctx.font = '800 18px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`⏱ ${Math.max(0, Math.ceil((end - now) / 1000))} s`, 12, 66);
    ctx.textAlign = 'left';
    ctx.fillText(`🐟 ${sold} / ${GOAL}`, 12, 92);
  };
  const stop = (now: number) => {
    over = true;
    const q = Math.min(1, sold / GOAL) * Math.max(0.5, 1 - missed * 0.1);
    setMsg(`${sold} Brötchen verkauft${missed ? `, ${missed} falsch` : ''}`);
    finish(sold >= 3, q);
    void now;
  };
  const loop = (t: number) => {
    if (!over && t >= end) stop(t);
    draw(t);
    raf = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    if (over) return;
    const p = pos(e);
    for (let i = 0; i < 3; i++) {
      const b = btn(i);
      if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
      const ok = i === want;
      if (ok) sold++;
      else missed++;
      flash = { ok, until: performance.now() + 200 };
      want = Math.floor(Math.random() * 3);
      if (sold >= GOAL) stop(performance.now());
    }
  };
  c.addEventListener('pointerdown', down);
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    c.removeEventListener('pointerdown', down);
  };
}

/* ------------------------------------------------------------------ */
/* Wurfecke: leere Gläser und Flaschen in den Container werfen          */
/* ------------------------------------------------------------------ */

function werfen(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, pos: Pos, setLeft: (n: number) => void, setMsg: (s: string) => void, finish: Done) {
  const SHOTS = 5;
  const NEED = 3;
  let left = SHOTS;
  let hits = 0;
  let over = false;
  let raf = 0;
  let last = performance.now();
  // Container wandert langsam hin und her
  const hole = { y: 130, w: 84 };
  let fly: { x: number; y: number; vx: number; vy: number; rot: number; bottle: boolean } | null = null;
  const shards: { x: number; y: number; vx: number; vy: number; life: number; col: string }[] = [];
  let next = Math.random() < 0.5;
  let start: { x: number; y: number; t: number } | null = null;
  setLeft(left);
  const holeX = (t: number) => W / 2 + Math.sin(t / 1400) * 60;
  const drawItem = (x: number, y: number, rot: number, bottle: boolean, s = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    if (bottle) {
      ctx.fillStyle = '#2e7d4a';
      ctx.fillRect(-7, -14, 14, 28);
      ctx.fillRect(-3, -26, 6, 12);
      ctx.fillStyle = '#e9c46a';
      ctx.fillRect(-7, -4, 14, 9);
    } else {
      ctx.fillStyle = 'rgba(220,240,255,0.8)';
      ctx.fillRect(-9, -14, 18, 28);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, -14, 18, 28);
      ctx.strokeRect(9, -7, 6, 14);
    }
    ctx.restore();
  };
  const end = () => {
    if (over) return;
    over = true;
    setMsg(hits >= NEED ? `${hits} von ${SHOTS} im Container!` : `Nur ${hits} von ${SHOTS} getroffen`);
    finish(hits >= NEED, hits / SHOTS);
  };
  const loop = (t: number) => {
    const dt = Math.min(50, t - last) / 1000;
    last = t;
    const hx = holeX(t);
    // Hintergrund: Zeltboden und Wand
    ctx.fillStyle = '#6e6a63';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#efeae0';
    ctx.fillRect(0, 0, W, 90);
    ctx.fillStyle = '#c83a3a';
    for (let k = 0; k < W; k += 40) {
      ctx.beginPath();
      ctx.arc(k + 20, 90, 20, 0, Math.PI);
      ctx.fill();
    }
    // Container
    ctx.fillStyle = '#2f6b3a';
    ctx.fillRect(hx - 70, hole.y - 10, 140, 90);
    ctx.fillStyle = '#4c9a58';
    ctx.fillRect(hx - 70, hole.y - 14, 140, 8);
    ctx.fillStyle = '#10251a';
    ctx.fillRect(hx - hole.w / 2, hole.y, hole.w, 18);
    ctx.fillStyle = '#d8f0dc';
    ctx.font = '700 12px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALTGLAS', hx, hole.y + 50);
    // Flugobjekt
    if (fly) {
      fly.x += fly.vx * dt;
      fly.y += fly.vy * dt;
      fly.vy += 900 * dt;
      fly.rot += dt * 8;
      const sc = Math.max(0.5, Math.min(1, (fly.y - 60) / 300));
      drawItem(fly.x, fly.y, fly.rot, fly.bottle, sc);
      // Höhe des Lochs beim Runterfallen erreicht?
      if (fly.vy > 0 && fly.y >= hole.y + 6) {
        const inHole = Math.abs(fly.x - hx) < hole.w / 2;
        if (inHole) {
          hits++;
          for (let k = 0; k < 14; k++) shards.push({ x: fly.x, y: hole.y, vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 220, life: 0.7, col: fly.bottle ? '#4caf50' : '#e8f4ff' });
          setMsg('Klirr! 🍾');
        } else setMsg('Daneben');
        fly = null;
        if (left === 0) setTimeout(end, 600);
      } else if (fly.y > H + 40 || fly.x < -40 || fly.x > W + 40) {
        setMsg('Daneben');
        fly = null;
        if (left === 0) setTimeout(end, 600);
      }
    }
    for (const s of shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 700 * dt;
      s.life -= dt;
      if (s.life > 0) {
        ctx.fillStyle = s.col;
        ctx.fillRect(s.x, s.y, 3, 3);
      }
    }
    // Nächstes Teil in der Hand
    if (!fly && left > 0 && !over) drawItem(W / 2, H - 60, 0, next, 1.3);
    ctx.fillStyle = '#fff';
    ctx.font = '800 18px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🍾 ${hits} / ${NEED}`, 12, 30);
    raf = requestAnimationFrame(loop);
  };
  const down = (e: PointerEvent) => {
    if (over || fly || left === 0) return;
    const p = pos(e);
    start = { x: p.x, y: p.y, t: performance.now() };
  };
  const up = (e: PointerEvent) => {
    if (!start || over || fly || left === 0) return;
    const p = pos(e);
    const dy = start.y - p.y;
    const dx = p.x - start.x;
    start = null;
    if (dy < 30) return;
    // Wischlänge bestimmt die Wurfweite, seitlicher Anteil die Richtung
    const power = Math.min(1.25, dy / 220);
    fly = { x: W / 2, y: H - 60, vx: dx * 2.2, vy: -560 * power - 260, rot: 0, bottle: next };
    next = Math.random() < 0.5;
    left--;
    setLeft(left);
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
