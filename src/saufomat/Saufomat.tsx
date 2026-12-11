import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { aktiveOptionen, ziehe } from './options';
import { Santa } from './Santa';
import { klang } from './sound';
import './saufomat.css';

/** Höhe eines Walzenfelds und des Fensters, in em (muss zu saufomat.css passen). */
const FELD = 5.6;
const FENSTER = 8.4;
const pos = (i: number) => (FENSTER - FELD) / 2 - i * FELD;

type Phase = 'idle' | 'spin' | 'done';

export function Saufomat() {
  const optionen = useMemo(aktiveOptionen, []);
  const n = optionen.length;
  const [idx, setIdx] = useState(() => ziehe(optionen));
  const [strip, setStrip] = useState<number[]>(() => [-2, -1, 0, 1, 2].map((k) => (idx + k + n * 10) % n));
  const [ziel, setZiel] = useState({ stelle: 2, token: 0, dauer: 0 });
  const [phase, setPhase] = useState<Phase>('idle');
  const [ton, setTon] = useState(() => localStorage.getItem('saufomat-ton') !== 'aus');
  const reel = useRef<HTMLDivElement>(null);
  const tonRef = useRef(ton);
  tonRef.current = ton;

  useEffect(() => {
    const prev = document.querySelector('meta[name=theme-color]')?.getAttribute('content');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#0b1530');
    const title = document.title;
    document.title = 'La Schickeria Saufomat';
    return () => {
      if (prev) document.querySelector('meta[name=theme-color]')?.setAttribute('content', prev);
      document.title = title;
    };
  }, []);

  function drehen() {
    if (phase === 'spin') return;
    klang.wecken();
    const target = ziehe(optionen);
    const schritte = n * 5 + ((target - idx + n) % n);
    const neu = Array.from({ length: schritte + 5 }, (_, k) => (idx + k - 2 + n * 10) % n);
    setStrip(neu);
    setZiel({ stelle: schritte + 2, token: ziel.token + 1, dauer: 3600 + Math.random() * 900 });
    setIdx(target);
    setPhase('spin');
  }

  // Walze auf Startposition setzen und dann mit Überschwinger zum Ziel laufen lassen.
  useLayoutEffect(() => {
    const el = reel.current;
    if (!el) return;
    if (!ziel.token) {
      el.style.transform = `translateY(${pos(2)}em)`;
      return;
    }
    el.style.transition = 'none';
    el.style.transform = `translateY(${pos(2)}em)`;
    void el.offsetHeight;
    el.style.transition = `transform ${ziel.dauer}ms cubic-bezier(0.12, 0.72, 0.24, 1.035)`;
    el.style.transform = `translateY(${pos(ziel.stelle)}em)`;

    // Klicken beim Vorbeilaufen jedes Felds
    const feldPx = parseFloat(getComputedStyle(el).fontSize) * FELD;
    let letztes = 0;
    let raf = 0;
    const tick = () => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const f = Math.floor(-m.m42 / feldPx);
      if (f !== letztes) {
        letztes = f;
        if (tonRef.current) klang.tick();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const fertig = setTimeout(() => {
      cancelAnimationFrame(raf);
      setPhase('done');
      if (tonRef.current) klang.gewinn();
      navigator.vibrate?.([60, 40, 120]);
    }, ziel.dauer);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(fertig);
    };
  }, [ziel.token]);

  const ergebnis = optionen[idx];
  const text = phase === 'done' ? ergebnis.anweisung : phase === 'spin' ? '' : 'Zieh am Hebel!';
  const getippt = useTipper(text, phase === 'done');

  function tonUmschalten() {
    const an = !ton;
    setTon(an);
    localStorage.setItem('saufomat-ton', an ? 'an' : 'aus');
    if (an) klang.wecken();
  }

  return (
    <main class={`sf sf-${phase}`}>
      <Schnee />
      <nav class="sf-nav">
        <a href="#/" aria-label="Zurück">‹</a>
        <button type="button" onClick={tonUmschalten} aria-label={ton ? 'Ton aus' : 'Ton an'}>{ton ? '🔊' : '🔇'}</button>
      </nav>

      <div class="sf-stage">
        <div class="sf-machine">
          <div class="sf-star" aria-hidden="true">★</div>
          <Santa class="sf-santa" winkt={phase === 'done'} />

          <header class="sf-dome">
            <Lichter />
            <div class="sf-brand">La Schickeria</div>
            <h1 class="sf-title">Saufomat</h1>
            <div class="sf-ribbon">vom Weihnaxtmann</div>
          </header>

          <div class="sf-body">
          <div class="sf-window-frame">
            <span class="sf-payline l" aria-hidden="true" />
            <div class="sf-window" aria-live="polite">
              <div class="sf-reel" ref={reel}>
                {strip.map((o, k) => (
                  <div class={`sf-cell${phase === 'done' && k === ziel.stelle ? ' win' : ''}`} key={k}>
                    <span class="sf-sym">{optionen[o].symbol}</span>
                    <span class="sf-name">{optionen[o].titel}</span>
                  </div>
                ))}
              </div>
              <div class="sf-glass" />
            </div>
            <span class="sf-payline r" aria-hidden="true" />
          </div>

          <div class="sf-lcd-bezel">
            <div class="sf-lcd" role="status">
              <span>{getippt}</span>
              <span class="sf-cursor">▌</span>
            </div>
          </div>

          <div class="sf-base">
            <div class="sf-holly">❄ Frohes Fest & Prost ❄</div>
            <div class="sf-tray" />
          </div>
          </div>
        </div>

        <Hebel onZug={drehen} gesperrt={phase === 'spin'} />
      </div>
    </main>
  );
}

/** Schreibmaschinen-Effekt für den kleinen Bildschirm. */
function useTipper(text: string, tippen: boolean) {
  const [n, setN] = useState(text.length);
  useEffect(() => {
    if (!tippen) {
      setN(text.length);
      return;
    }
    setN(0);
    let i = 0;
    const t = setInterval(() => {
      i++;
      setN(i);
      if (i >= text.length) clearInterval(t);
    }, 38);
    return () => clearInterval(t);
  }, [text, tippen]);
  return text.slice(0, n);
}

/** Lichterkette am Bogen oben. */
function Lichter() {
  const anzahl = 15;
  return (
    <div class="sf-lights" aria-hidden="true">
      {Array.from({ length: anzahl }, (_, i) => {
        const a = Math.PI * (i / (anzahl - 1));
        const x = 50 - Math.cos(a) * 46;
        const y = 96 - Math.sin(a) * 88;
        return <i key={i} class={`c${i % 4}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 4) * 0.25}s` }} />;
      })}
    </div>
  );
}

function Schnee() {
  const flocken = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        size: 0.4 + Math.random() * 0.9,
        dauer: 7 + Math.random() * 9,
        delay: -Math.random() * 16,
        drift: (Math.random() - 0.5) * 60,
        key: i,
      })),
    [],
  );
  return (
    <div class="sf-snow" aria-hidden="true">
      {flocken.map((f) => (
        <i
          key={f.key}
          style={{
            left: `${f.left}%`,
            width: `${f.size}em`,
            height: `${f.size}em`,
            animationDuration: `${f.dauer}s`,
            animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Hebel an der Seite: nach unten ziehen (oder antippen) startet die Walze.
 * Der Knauf bewegt sich vom oberen Ende bis unter die Achse, die Stange folgt.
 */
function Hebel({ onZug, gesperrt }: { onZug: () => void; gesperrt: boolean }) {
  const root = useRef<HTMLButtonElement>(null);
  const [p, setP] = useState(0);
  const pRef = useRef(0);
  const drag = useRef<{ y: number; moved: boolean; px: number } | null>(null);
  const anim = useRef(0);
  const L = 6.2; // Stangenlänge in em
  const WEG = 1.7; // Weg des Knaufs in Stangenlängen

  const setze = (v: number) => {
    pRef.current = v;
    setP(v);
  };

  function tween(bis: number, ms: number, ease: (t: number) => number, fertig?: () => void) {
    cancelAnimationFrame(anim.current);
    const von = pRef.current;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setze(von + (bis - von) * ease(k));
      if (k < 1) anim.current = requestAnimationFrame(step);
      else fertig?.();
    };
    anim.current = requestAnimationFrame(step);
  }
  const easeIn = (t: number) => t * t;
  const federn = (t: number) => 1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-5 * t);

  function ausloesen() {
    tween(1, 140 * (1 - pRef.current) + 40, easeIn, () => {
      onZug();
      setTimeout(() => tween(0, 900, federn), 120);
    });
  }

  const onDown = (e: PointerEvent) => {
    if (gesperrt) return;
    cancelAnimationFrame(anim.current);
    root.current!.setPointerCapture(e.pointerId);
    const em = parseFloat(getComputedStyle(root.current!).fontSize);
    drag.current = { y: e.clientY, moved: false, px: L * WEG * em };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 6) d.moved = true;
    setze(Math.max(0, Math.min(1, dy / d.px)));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved || pRef.current > 0.45) ausloesen();
    else tween(0, 500, federn);
  };
  const onKey = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && !gesperrt) {
      e.preventDefault();
      ausloesen();
    }
  };

  const y = -L + p * L * WEG; // Knaufposition relativ zur Achse
  const naehe = 1 - Math.min(1, Math.abs(y) / L); // kommt beim Ziehen auf einen zu
  return (
    <button
      ref={root}
      type="button"
      class={`sf-lever${gesperrt ? ' locked' : ''}`}
      aria-label="Hebel ziehen"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <span class="sf-lever-arm">
        <span class="sf-lever-rod" style={{ top: `${Math.min(y, 0)}em`, height: `${Math.abs(y)}em` }} />
        <span class="sf-lever-knob" style={{ top: `${y}em`, transform: `translate(-50%, -50%) scale(${1 + naehe * 0.35})` }} />
        <span class="sf-lever-hub" />
      </span>
      {!gesperrt && p === 0 && <span class="sf-lever-hint">ziehen</span>}
    </button>
  );
}
