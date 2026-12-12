import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { aktiveOptionen, ziehe } from './options';
import { Santa } from './Santa';
import { klang } from './sound';
import './saufomat.css';
import './saufomat-designs.css';

/** Designs des Automaten. „klassik“ ist das bunte Weihnachts-Original, die anderen sind ruhiger im Apple-Stil. */
const DESIGNS = [
  { id: 'klassik', name: 'Klassik' },
  { id: 'alu', name: 'Aluminium' },
  { id: 'glas', name: 'Glas' },
  { id: 'midnight', name: 'Midnight' },
] as const;
type DesignId = (typeof DESIGNS)[number]['id'];
const istDesign = (d: unknown): d is DesignId => DESIGNS.some((x) => x.id === d);

/** Design aus der Adresse (#/saufomat/glas), sonst das zuletzt gewählte. */
function startDesign(): DesignId {
  const ausHash = location.hash.split('/')[2];
  if (istDesign(ausHash)) return ausHash;
  const gespeichert = localStorage.getItem('saufomat-design');
  return istDesign(gespeichert) ? gespeichert : 'klassik';
}

type Phase = 'idle' | 'spin' | 'done';

/** Höhe eines Walzenfelds in em (muss zu saufomat.css passen). */
const FELD = 4.6;

export function Saufomat() {
  const optionen = useMemo(aktiveOptionen, []);
  const n = optionen.length;
  // Die Walze ist ein echter Zylinder; bei wenigen Feldern wird die Liste wiederholt, damit er rund bleibt.
  const flaechen = useMemo(() => {
    const wdh = Math.max(1, Math.ceil(10 / n));
    return Array.from({ length: n * wdh }, (_, i) => i % n);
  }, [n]);
  const F = flaechen.length;
  const winkel = 360 / F;
  const radius = FELD / 2 / Math.tan(Math.PI / F);

  const [idx, setIdx] = useState(() => ziehe(optionen));
  const [phase, setPhase] = useState<Phase>('idle');
  const [lauf, setLauf] = useState({ token: 0, dauer: 0 });
  const [ton, setTon] = useState(() => localStorage.getItem('saufomat-ton') !== 'aus');
  const tonRef = useRef(ton);
  tonRef.current = ton;
  const reel = useRef<HTMLDivElement>(null);
  const drehung = useRef(idx * winkel); // Zielwinkel in Grad
  const start = useRef(drehung.current);

  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    const prev = meta?.getAttribute('content');
    meta?.setAttribute('content', '#050a1c');
    const title = document.title;
    document.title = 'La Schickeria Saufomat';
    return () => {
      if (prev) meta?.setAttribute('content', prev);
      document.title = title;
    };
  }, []);

  function drehen() {
    if (phase === 'spin') return;
    klang.wecken();
    const target = ziehe(optionen);
    // Fläche mit diesem Feld wählen, mindestens 4 volle Umdrehungen vorwärts
    const kandidaten = flaechen.map((o, i) => (o === target ? i : -1)).filter((i) => i >= 0);
    const flaeche = kandidaten[Math.floor(Math.random() * kandidaten.length)];
    const jetzt = drehung.current;
    start.current = jetzt;
    let ziel = flaeche * winkel;
    while (ziel < jetzt + 360 * 4) ziel += 360;
    drehung.current = ziel;
    setIdx(target);
    setPhase('spin');
    setLauf((l) => ({ token: l.token + 1, dauer: 3800 + Math.random() * 900 }));
  }

  // Die Walze wird pro Bild selbst gezeichnet: jede Fläche bekommt ihre eigene 3D-Lage.
  // Das ist robuster als ein verschachtelter 3D-Container und erlaubt das Klicken pro Feld.
  const zeichne = (w: number) => {
    const el = reel.current;
    if (!el) return;
    const zellen = el.children as HTMLCollectionOf<HTMLElement>;
    for (let i = 0; i < zellen.length; i++) {
      const rel = (((i * winkel - w) % 360) + 540) % 360 - 180; // -180..180
      const sichtbar = Math.abs(rel) < 80;
      zellen[i].style.visibility = sichtbar ? 'visible' : 'hidden';
      if (!sichtbar) continue;
      zellen[i].style.transform = `perspective(26em) translateZ(${-radius}em) rotateX(${rel}deg) translateZ(${radius}em)`;
      zellen[i].style.zIndex = String(100 - Math.round(Math.abs(rel)));
    }
  };

  useLayoutEffect(() => {
    if (!lauf.token) {
      zeichne(drehung.current);
      return;
    }
    const von = start.current;
    const bis = drehung.current;
    const t0 = performance.now();
    const s = 0.35; // Überschwinger am Ende
    const ease = (t: number) => 1 + (s + 1) * (t - 1) ** 5 + s * (t - 1) ** 4;
    let letzter = Math.round(von / winkel);
    let raf = 0;
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / lauf.dauer);
      const w = von + (bis - von) * ease(k);
      zeichne(w);
      const f = Math.round(w / winkel);
      if (f !== letzter) {
        letzter = f;
        if (tonRef.current) klang.tick();
      }
      if (k < 1) raf = requestAnimationFrame(frame);
      else {
        setPhase('done');
        if (tonRef.current) klang.gewinn();
        navigator.vibrate?.([60, 40, 120]);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [lauf.token]);

  const vorne = ((Math.round(drehung.current / winkel) % F) + F) % F;
  const text = phase === 'done' ? optionen[idx].anweisung : phase === 'spin' ? '' : 'Zieh am Hebel!';
  const getippt = useTipper(text, phase === 'done');

  const [design, setDesign] = useState<DesignId>(startDesign);
  const [designHinweis, setDesignHinweis] = useState(0);
  useEffect(() => {
    const farbe = { klassik: '#050a1c', alu: '#f5f5f7', glas: '#2a0a10', midnight: '#000000' }[design];
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', farbe);
  }, [design]);

  function designWechseln() {
    const i = DESIGNS.findIndex((d) => d.id === design);
    const neu = DESIGNS[(i + 1) % DESIGNS.length].id;
    setDesign(neu);
    localStorage.setItem('saufomat-design', neu);
    history.replaceState(null, '', `#/saufomat/${neu}`);
    setDesignHinweis((n) => n + 1);
  }

  function tonUmschalten() {
    const an = !ton;
    setTon(an);
    localStorage.setItem('saufomat-ton', an ? 'an' : 'aus');
    if (an) klang.wecken();
  }

  return (
    <main class={`sf sf-${phase} sf-d-${design}${design === 'klassik' ? '' : ' sf-apple'}`}>
      <Schnee />
      <nav class="sf-nav">
        <button type="button" onClick={designWechseln} aria-label="Design wechseln">🎨</button>
        <button type="button" onClick={tonUmschalten} aria-label={ton ? 'Ton aus' : 'Ton an'}>{ton ? '🔊' : '🔇'}</button>
        <a href="#/" aria-label="Schließen">✕</a>
      </nav>
      {designHinweis > 0 && (
        <div class="sf-toast" key={designHinweis}>
          Design: {DESIGNS.find((d) => d.id === design)!.name}
        </div>
      )}

      <div class="sf-machine">
        <div class="sf-star" aria-hidden="true">★</div>
        <Santa class="sf-santa" prost={phase === 'done'} />

        <header class="sf-dome">
          <Lichter />
          <div class="sf-dome-gloss" />
          <img class="sf-logo" src="./logo.png" alt="La Schickeria" />
          <h1 class="sf-title">Saufomat</h1>
          <div class="sf-ribbon"><span>vom Weihnaxtmann</span></div>
        </header>

        <div class="sf-body">
          <i class="sf-rivet tl" /><i class="sf-rivet tr" /><i class="sf-rivet bl" /><i class="sf-rivet br" />
          <div class="sf-front">
            <div class="sf-window-frame">
              <Birnchen anzahl={7} class="top" />
              <span class="sf-payline l" aria-hidden="true" />
              <div class="sf-window" aria-live="polite" aria-label={phase === 'done' ? optionen[idx].titel : undefined}>
                <div class="sf-reel" ref={reel}>
                  {flaechen.map((o, i) => (
                    <div class={`sf-cell${phase === 'done' && i === vorne ? ' win' : ''}`} key={i}>
                      <span class="sf-sym">{optionen[o].symbol}</span>
                      <span class="sf-name">{optionen[o].titel}</span>
                    </div>
                  ))}
                </div>
                <div class="sf-glass" />
              </div>
              <span class="sf-payline r" aria-hidden="true" />
              <Birnchen anzahl={7} class="bottom" />
            </div>

            <div class="sf-lcd-bezel">
              <i class="sf-screw" /><i class="sf-screw" /><i class="sf-screw" /><i class="sf-screw" />
              <div class="sf-lcd" role="status">
                <span>{getippt}</span>
                <span class="sf-cursor">▌</span>
              </div>
            </div>
          </div>

          <Hebel onZug={drehen} gesperrt={phase === 'spin'} />

          <div class="sf-base">
            <Santa class="sf-santa-base" prost={phase === 'done'} />
            <div class="sf-holly">❄ Frohes Fest & Prost ❄</div>
            <div class="sf-tray"><div class="sf-tray-lip" /></div>
          </div>
          <div class="sf-kick" />
        </div>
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
  const anzahl = 17;
  return (
    <div class="sf-lights" aria-hidden="true">
      {Array.from({ length: anzahl }, (_, i) => {
        const a = Math.PI * (i / (anzahl - 1));
        const x = 50 - Math.cos(a) * 47;
        const y = 97 - Math.sin(a) * 91;
        return <i key={i} class={`c${i % 4}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 4) * 0.25}s` }} />;
      })}
    </div>
  );
}

/** Lauflichter über und unter dem Walzenfenster. */
function Birnchen({ anzahl, class: cls }: { anzahl: number; class: string }) {
  return (
    <div class={`sf-bulbs ${cls}`} aria-hidden="true">
      {Array.from({ length: anzahl }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 3) * 0.2}s` }} />)}
    </div>
  );
}

function Schnee() {
  const flocken = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: Math.random() * 100,
        size: 0.25 + Math.random() * 0.5,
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
 * Hebel auf dem Gehäuse: nach unten ziehen (oder antippen) startet die Walze.
 * In Ruhe wippt er leicht, damit man sieht, dass man ihn ziehen kann.
 */
function Hebel({ onZug, gesperrt }: { onZug: () => void; gesperrt: boolean }) {
  const root = useRef<HTMLButtonElement>(null);
  const [p, setP] = useState(0);
  const pRef = useRef(0);
  const drag = useRef<{ y: number; moved: boolean; px: number } | null>(null);
  const anim = useRef(0);
  const beschaeftigt = useRef(false);
  const L = 5.4; // Stangenlänge in em
  const WEG = 1.65; // Weg des Knaufs in Stangenlängen

  const setze = (v: number) => {
    pRef.current = v;
    setP(v);
  };

  // leichtes Wippen in Ruhe
  useEffect(() => {
    if (gesperrt) return;
    let raf = 0;
    const t0 = performance.now();
    const loop = (t: number) => {
      if (!beschaeftigt.current) {
        const s = ((t - t0) / 1000) % 2.6;
        // kurzes Antippen nach unten, dann zurückfedern
        const v = s < 0.35 ? Math.sin((s / 0.35) * Math.PI) * 0.07 : s < 0.9 ? Math.sin(((s - 0.35) / 0.55) * Math.PI * 2) * -0.015 : 0;
        setze(Math.max(0, v));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gesperrt]);

  function tween(bis: number, ms: number, ease: (t: number) => number, fertig?: () => void) {
    cancelAnimationFrame(anim.current);
    beschaeftigt.current = true;
    const von = pRef.current;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setze(von + (bis - von) * ease(k));
      if (k < 1) anim.current = requestAnimationFrame(step);
      else if (fertig) fertig();
      else beschaeftigt.current = false;
    };
    anim.current = requestAnimationFrame(step);
  }
  const easeIn = (t: number) => t * t;
  const federn = (t: number) => 1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-5 * t);

  function ausloesen() {
    tween(1, 150 * (1 - pRef.current) + 50, easeIn, () => {
      onZug();
      setTimeout(() => tween(0, 900, federn), 120);
    });
  }

  const onDown = (e: PointerEvent) => {
    if (gesperrt) return;
    cancelAnimationFrame(anim.current);
    beschaeftigt.current = true;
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
      <span class="sf-lever-slot" />
      <span class="sf-lever-arm">
        <span class="sf-lever-rod" style={{ top: `${Math.min(y, 0)}em`, height: `${Math.abs(y)}em` }} />
        <span class="sf-lever-hub" />
        <span class="sf-lever-knob" style={{ top: `${y}em`, transform: `translate(-50%, -50%) scale(${1 + naehe * 0.35})` }} />
      </span>
    </button>
  );
}
