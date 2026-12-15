import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from './engine';

type Phase = 'board' | 'aim' | 'hit';

/** Boxautomat: Bestenliste der Runde, dann zuschlagen. Kraft hängt vom richtigen Moment ab. */
export function Boxautomat({ game, onDone, onClose }: { game: Game; onDone: (won: boolean) => void; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('aim');
  const [power, setPower] = useState(0);
  const [shown, setShown] = useState(0);
  const [score, setScore] = useState(0);
  const [rekord, setRekord] = useState(false);
  const t0 = useRef(performance.now());
  const done = useRef(false);

  // Kraftanzeige pendelt immer schneller
  useEffect(() => {
    if (phase !== 'aim') return;
    let raf = 0;
    const loop = (t: number) => {
      const s = (t - t0.current) / 1000;
      const speed = 2.2 + s * 0.6;
      setPower(Math.abs(Math.sin(s * speed)));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  // Punkte zählen hoch
  useEffect(() => {
    if (phase !== 'hit') return;
    let raf = 0;
    const start = performance.now();
    const loop = (t: number) => {
      const f = Math.min(1, (t - start) / 1200);
      setShown(Math.round(score * (1 - Math.pow(1 - f, 3))));
      if (f < 1) raf = requestAnimationFrame(loop);
      else if (!done.current) {
        done.current = true;
        setTimeout(() => onDone(score >= WIN), 1400);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, score]);

  const punch = () => {
    if (phase !== 'aim') return;
    const s = Math.max(0, Math.min(999, Math.round(Math.pow(power, 1.6) * 990 + (Math.random() - 0.5) * 40)));
    setScore(s);
    setRekord(game.boxPunch(s));
    setPhase('hit');
  };

  const board = game.boxBoard();
  const me = game.self.id;
  return (
    <div class="pf-mini" onClick={phase === 'aim' ? undefined : onClose}>
      <div class="pf-box" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>🥊 Boxautomat</b>
          {phase !== 'hit' && (
            <button class="pf-box-x" onClick={onClose} aria-label="Schließen">
              ✕
            </button>
          )}
        </header>
        <div class={`pf-box-display ${phase === 'hit' && shown === score && score >= WIN ? 'win' : ''}`}>{String(phase === 'hit' ? shown : 0).padStart(3, '0')}</div>
        {phase === 'aim' && (
          <>
            <div class="pf-box-meter">
              <i style={{ height: `${Math.round(power * 100)}%` }} />
              <span style={{ bottom: `${Math.round(Math.pow(WIN / 990, 1 / 1.6) * 100)}%` }} />
            </div>
            <button class="pf-box-punch" onPointerDown={punch}>
              BAM! 👊
            </button>
            <p class="pf-box-hint">Hau zu, wenn der Balken oben ist. Ab {WIN} Punkten gibt es Taler.</p>
          </>
        )}
        {phase === 'hit' && shown === score && <p class="pf-box-hint">{rekord ? '🏆 Neuer Rundenrekord!' : score >= WIN ? 'Stark!' : 'Da geht noch was.'}</p>}
        <div class="pf-box-board">
          <b>Bestenliste dieser Runde</b>
          {board.length === 0 && <small>Noch hat keiner zugeschlagen.</small>}
          <ol>
            {board.map((r, i) => (
              <li key={r.name + i} class={game.boxScores_has(me, r) ? 'me' : ''}>
                <span>
                  {i + 1}. {r.name}
                </span>
                <b>{r.score}</b>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

export const WIN = 700;
