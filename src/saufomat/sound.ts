/** Kleine, synthetische Automatenklänge (keine Audiodateien nötig). */
let ctx: AudioContext | null = null;

function ton(freq: number, start: number, dauer: number, typ: OscillatorType, laut: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = typ;
  o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dauer + 0.02);
}

export const klang = {
  /** Muss bei einer Nutzeraktion aufgerufen werden (iOS). */
  wecken() {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
    } catch {
      ctx = null;
    }
  },
  tick() {
    ton(1900, 0, 0.03, 'square', 0.04);
  },
  /** Glöckchen-Arpeggio */
  gewinn() {
    [1318.5, 1568, 2093, 2637].forEach((f, i) => {
      ton(f, i * 0.09, 0.6, 'sine', 0.18);
      ton(f * 2.01, i * 0.09, 0.25, 'sine', 0.05);
    });
  },
};
