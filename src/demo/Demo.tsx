import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Logo } from '../components/ui';
import { serverNow } from '../lib/firebase';
import { type ScreenData, ScreenView } from '../views/Screen';
import scenes from './demo.json';

type Scene = { title: string; text: string; ms: number; at: number; data: ScreenData };
const SCENES = scenes as unknown as Scene[];

/** Verschiebt alle Zeitstempel der Aufnahme, damit Timer und Animationen jetzt live laufen. */
function shift<T>(v: T, by: number): T {
  if (typeof v === 'number') return (v > 1.5e12 ? v + by : v) as T;
  if (Array.isArray(v)) return v.map((x) => shift(x, by)) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x, by)])) as T;
  return v;
}

function useFit(ref: { current: HTMLDivElement | null }) {
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1280);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return scale;
}

export function Demo() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [mountedAt, setMountedAt] = useState(serverNow());
  const tv = useRef<HTMLDivElement>(null);
  const scale = useFit(tv);
  const scene = SCENES[i];

  useEffect(() => setMountedAt(serverNow()), [i]);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setI((n) => (n + 1) % SCENES.length), scene.ms);
    return () => clearTimeout(t);
  }, [i, playing]);

  const data = useMemo(() => shift(scene.data, mountedAt - scene.at), [i, mountedAt]);
  const go = (n: number) => setI((n + SCENES.length) % SCENES.length);

  return (
    <main class="demo">
      <header class="demo-top">
        <Logo />
        <span class="demo-badge">Demo</span>
        <a class="demo-close" href="#/" aria-label="Demo schließen">✕</a>
      </header>
      <div class="demo-tv" ref={tv} style={{ height: `${720 * scale}px` }}>
        <div class="demo-tv-inner" style={{ transform: `scale(${scale})` }} key={i}>
          <ScreenView {...data} />
        </div>
      </div>
      <section class="demo-caption" key={`c${i}`}>
        <p class="eyebrow">{i + 1} / {SCENES.length}</p>
        <h2>{scene.title}</h2>
        <p>{scene.text}</p>
      </section>
      <div class="demo-progress">
        {SCENES.map((_, n) => (
          <button key={n} class={n === i ? 'on' : n < i ? 'done' : ''} onClick={() => go(n)} aria-label={`Szene ${n + 1}`}>
            {n === i && playing && <span style={{ animationDuration: `${scene.ms}ms` }} />}
          </button>
        ))}
      </div>
      <div class="demo-controls">
        <button class="btn grey" onClick={() => go(i - 1)}>◀</button>
        <button class="btn grey" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Abspielen'}</button>
        <button class="btn grey" onClick={() => go(i + 1)}>▶</button>
      </div>
      <a class="btn gold" href="#/host">Eigenes Spiel anlegen</a>
    </main>
  );
}
