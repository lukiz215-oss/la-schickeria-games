import { useEffect, useRef, useState } from 'preact/hooks';
import { serverNow } from '../lib/firebase';
import { teamSolid } from '../lib/teams';
import { SEG, SPIN_PAUSE, type WheelOutcome, fieldsFor, spinParts, spinTargets } from '../game/wheel';

const SHORT: Record<string, string> = {
  double: 'Verdoppler', jackpot: 'Jackpot', bust: 'Pleite', shot: 'Shots', swap: 'Tausch', round: 'Runde', ex: 'Und ex',
  share: 'Verteiler', again: 'Nochmal', plus100: '+100', others50: 'Alle −50', minus100: '−100', plus150: '+150',
};

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/** Rotation zu einem Zeitpunkt seit Beginn der Auswertung. */
function rotationAt(o: WheelOutcome, spin: number, seed: string, elapsed: number): { rot: number; done: boolean; step: number } {
  const targets = spinTargets(o, spin, seed);
  const parts = spinParts(o, spin);
  let from = 0;
  let t = elapsed;
  for (let k = 0; k < targets.length; k++) {
    if (t < parts[k]) return { rot: from + (targets[k] - from) * easeOut(Math.max(0, t) / parts[k]), done: false, step: k };
    t -= parts[k];
    from = targets[k];
    if (t < SPIN_PAUSE) return { rot: from, done: k === targets.length - 1, step: k };
    t -= SPIN_PAUSE;
  }
  return { rot: from, done: true, step: targets.length - 1 };
}

/**
 * Echtes Glücksrad mit allen Feldern. Ohne Ergebnis ruht es (oder folgt beim Handy dem Finger),
 * mit Ergebnis dreht es ab dem Auswertungszeitpunkt und landet auf dem Ergebnisfeld.
 */
export function Wheel({
  drinkFields,
  outcome,
  spin,
  seed,
  color,
  size = 300,
  onFlick,
  onDone,
}: {
  drinkFields: boolean;
  outcome?: WheelOutcome | null;
  spin?: number | boolean | null;
  seed: string;
  color: number;
  size?: number;
  onFlick?: (strength: number) => void;
  onDone?: () => void;
}) {
  const fields = fieldsFor(drinkFields);
  const [rot, setRot] = useState(0);
  const [done, setDone] = useState(false);
  const drag = useRef<{ a: number; r: number; samples: { t: number; r: number }[] } | null>(null);
  const el = useRef<SVGSVGElement>(null);
  const flicked = useRef(false);
  const s = typeof spin === 'number' ? spin : spin ? 6 : 0;

  // Animation ab Ergebnis, sonst freies Drehen nach dem Schubs
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (outcome?.at != null) {
        const r = rotationAt(outcome, s, seed, serverNow() - outcome.at);
        setRot(r.rot);
        if (r.done) {
          setDone(true);
          onDone?.();
          return;
        }
      } else if (s && !drag.current) {
        setRot((x) => x + (s < 0 ? -1 : 1) * (6 + Math.abs(s)));
      }
      raf = requestAnimationFrame(loop);
    };
    if (outcome?.at != null || s) raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [outcome?.at, s]);

  const angleOf = (e: PointerEvent) => {
    const b = el.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180) / Math.PI;
  };
  const interactive = !!onFlick && !s && !outcome;

  const r = 100;
  const seg = (i: number) => {
    const a0 = ((i * SEG - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * SEG - 90) * Math.PI) / 180;
    return `M0 0 L${r * Math.cos(a0)} ${r * Math.sin(a0)} A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)} Z`;
  };
  const landed = done && outcome ? outcome.field : -1;
  const team = teamSolid(color);

  return (
    <div class={`wheel ${interactive ? 'grab' : ''} ${done ? 'done' : ''}`} style={{ width: `${size}px`, '--team': team } as any}>
      <svg
        ref={el}
        viewBox="-110 -110 220 220"
        onPointerDown={(e) => {
          if (!interactive) return;
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          drag.current = { a: angleOf(e), r: rot, samples: [{ t: performance.now(), r: rot }] };
        }}
        onPointerMove={(e) => {
          const g = drag.current;
          if (!g) return;
          let d = angleOf(e) - g.a;
          if (d > 180) d -= 360;
          if (d < -180) d += 360;
          g.a += d;
          g.r += d;
          setRot(g.r);
          g.samples.push({ t: performance.now(), r: g.r });
          if (g.samples.length > 8) g.samples.shift();
        }}
        onPointerUp={() => {
          const g = drag.current;
          drag.current = null;
          if (!g || flicked.current) return;
          const a = g.samples[0];
          const b = g.samples[g.samples.length - 1];
          const v = (b.r - a.r) / Math.max(1, b.t - a.t); // Grad pro ms
          if (Math.abs(v) < 0.35) return;
          flicked.current = true;
          navigator.vibrate?.(20);
          onFlick!(Math.sign(v) * Math.min(10, Math.max(2, Math.round(Math.abs(v) * 3))));
        }}
      >
        <g style={{ transform: `rotate(${rot}deg)` }}>
          {fields.map((f, i) => (
            <g key={i}>
              <path d={seg(i)} class={`wheel-seg ${i % 2 ? 'b' : 'a'} ${f.id === 'jackpot' ? 'jp' : ''} ${i === landed ? 'hit' : ''}`} />
              <g transform={`rotate(${i * SEG + SEG / 2})`}>
                <text y={-82} class="wheel-icon">{f.icon}</text>
                <text transform="translate(0 -46) rotate(90)" class="wheel-label">{SHORT[f.id] ?? f.label}</text>
              </g>
            </g>
          ))}
          <circle r={r} class="wheel-rim" />
        </g>
        <circle r={16} class="wheel-hub" />
        <path d="M-9 -112 L9 -112 L0 -92 Z" class="wheel-pointer" />
      </svg>
    </div>
  );
}
