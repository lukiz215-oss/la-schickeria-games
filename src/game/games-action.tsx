import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useNow } from '../components/ui';
import { MEMORY_SYMBOLS, STROOP } from './catalog';
import { Locked, Question, TeamRows, membersOf } from './common';
import type { Ctx, GameDef, Inputs, PlayerProps } from './types';
import { personValues, rankBy } from './types';

/** Kleiner deterministischer Zufall, damit alle Handys dieselbe Folge erzeugen. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const sumOf = (ctx: Ctx, inputs: Inputs, id: string) =>
  personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).reduce((a, x) => a + Number(x.v || 0), 0);
const avgOf = (ctx: Ctx, inputs: Inputs, id: string) => {
  const vals = personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).map((x) => Number(x.v));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
};
/** Teams mit nur einer Person zählen bei Summen-Spielen doppelt, damit 1er-Reste in 2er-Runden fair bleiben. */
const fairSum = (ctx: Ctx, inputs: Inputs, id: string) => {
  const n = membersOf(ctx.teams, ctx.players, id).length;
  return sumOf(ctx, inputs, id) * (ctx.settings.teamSize === 2 && n === 1 ? 2 : 1);
};

// ---------- Schnellfinger ----------

function TapPlayer({ pub, input, uid, setMine }: PlayerProps) {
  const now = useNow(100);
  const [count, setCount] = useState<number>(input?.p?.[uid]?.v ?? 0);
  const last = useRef(0);
  const live = now >= pub.goAt && now <= pub.stopAt;
  useEffect(() => {
    if (now > pub.stopAt && count !== last.current) {
      last.current = count;
      setMine(count, true);
    }
  }, [now > pub.stopAt]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      setCount((c) => {
        if (c !== last.current) {
          last.current = c;
          setMine(c);
        }
        return c;
      });
    }, 600);
    return () => clearInterval(t);
  }, [live]);
  if (now < pub.goAt) return <div class="play-body center"><div class="countdown">{Math.ceil((pub.goAt - now) / 1000)}</div><p>Gleich so schnell wie möglich tippen!</p></div>;
  if (now > pub.stopAt) return <Locked text={`${count} Taps!`} />;
  return (
    <button class="tap-area" onPointerDown={() => setCount((c) => c + 1)}>
      <strong>{count}</strong>
      <span>TIPPEN!</span>
    </button>
  );
}

export const schnellfinger: GameDef = {
  id: 'schnellfinger',
  name: 'Schnellfinger',
  rule: '10 Sekunden so oft wie möglich tippen. Die Team-Summe zählt.',
  icon: '👆',
  kind: 'mini',
  mode: 'none',
  setup() {
    const goAt = Date.now() + 0; // wird im Engine-Start durch Server-Zeit ersetzt
    return { pub: { goAtOffset: 4000, tapSeconds: 10, goAt }, duration: 17 };
  },
  score(ctx, _p, _s, inputs) {
    const order = rankBy(ctx.teamIds, (id) => fairSum(ctx, inputs, id), false);
    return { order, reveal: { rows: order.flat().map((id) => ({ teamId: id, v: fairSum(ctx, inputs, id) })) }, summary: 'Taps gezählt' };
  },
  Player: TapPlayer,
  Screen: ({ pub }) => {
    const now = useNow(100);
    const left = now < pub.goAt ? Math.ceil((pub.goAt - now) / 1000) : Math.max(0, Math.ceil((pub.stopAt - now) / 1000));
    return (
      <div class="center">
        <Question>{now < pub.goAt ? 'Achtung …' : now <= pub.stopAt ? 'TIPPEN!' : 'Stopp!'}</Question>
        <div class="countdown">{left}</div>
      </div>
    );
  },
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: `${r.v} Taps`, good: i === 0 }))} />
    </div>
  ),
};

// ---------- Reaktion ----------

function ReactPlayer({ pub, input, uid, setMine }: PlayerProps) {
  const now = useNow(16);
  const mine = input?.p?.[uid];
  if (mine?.done) return <Locked text={mine.v >= 2000 ? 'Zu früh getippt!' : `${mine.v} ms`} />;
  const green = now >= pub.greenAt;
  return (
    <button
      class={`react-area ${green ? 'green' : 'red'}`}
      onPointerDown={() => setMine(green ? Math.max(0, Math.round(now - pub.greenAt)) : 2000, true)}
    >
      <strong>{green ? 'JETZT!' : 'Warten …'}</strong>
      <span>{green ? '' : 'Tippe, sobald es grün wird. Zu früh = Strafe.'}</span>
    </button>
  );
}

export const reaktion: GameDef = {
  id: 'reaktion',
  name: 'Reaktion',
  rule: 'Tippe, sobald dein Handy grün wird. Wer zu früh tippt, bekommt eine Strafe.',
  icon: '⚡',
  kind: 'mini',
  mode: 'person',
  earlyEnd: true,
  setup() {
    return { pub: { greenDelay: 3000 + Math.floor(Math.random() * 5000) }, duration: 14 };
  },
  score(ctx, _p, _s, inputs) {
    const order = rankBy(ctx.teamIds, (id) => avgOf(ctx, inputs, id));
    const slow: { u: string; v: number } = { u: '', v: -1 };
    for (const id of ctx.teamIds)
      for (const u of membersOf(ctx.teams, ctx.players, id)) {
        const v = Number(inputs[id]?.p?.[u]?.v ?? 3000);
        if (v > slow.v) Object.assign(slow, { u, v });
      }
    return {
      order,
      reveal: { rows: order.flat().map((id) => ({ teamId: id, v: avgOf(ctx, inputs, id) })), slowest: slow.u },
      extraDrinkers: slow.u ? [slow.u] : [],
      summary: 'Reaktion gemessen',
    };
  },
  Player: ReactPlayer,
  Screen: () => <Question sub="Alle Handys werden gleichzeitig grün. Die langsamste Person trinkt.">Reaktionstest</Question>,
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: r.v == null ? '–' : `${Math.round(r.v)} ms`, good: i === 0 }))} />
      {reveal.slowest && <p class="hint">Am langsamsten: {players[reveal.slowest]?.name}</p>}
    </div>
  ),
};

// ---------- Zielsumme ----------

export const zielsumme: GameDef = {
  id: 'zielsumme',
  name: 'Zielsumme',
  rule: 'Jede Person wählt heimlich eine Zahl von 1 bis 10. Die Team-Summe soll die Zielzahl treffen.',
  icon: '🎯',
  kind: 'mini',
  mode: 'person',
  earlyEnd: true,
  setup(ctx) {
    const target = ctx.settings.teamSize === 2 ? 6 + Math.floor(Math.random() * 11) : 2 + Math.floor(Math.random() * 8);
    return { pub: { target }, duration: 30 };
  },
  score(ctx, pub, _s, inputs) {
    const sum = (id: string) => (personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).length ? fairSum(ctx, inputs, id) : null);
    const order = rankBy(ctx.teamIds, (id) => (sum(id) === null ? null : Math.abs((sum(id) as number) - pub.target)));
    return { order, reveal: { target: pub.target, rows: order.flat().map((id) => ({ teamId: id, v: sum(id) })) }, summary: `Ziel ${pub.target}` };
  },
  Player: ({ pub, input, uid, setMine }) =>
    input?.p?.[uid]?.done ? (
      <Locked text={`Du hast ${input.p[uid].v} gewählt.`} />
    ) : (
      <div class="play-body">
        <Question sub="Ohne Absprache!">Zielsumme {pub.target}</Question>
        <div class="numpad">
          {Array.from({ length: 10 }, (_, i) => (
            <button key={i} onClick={() => setMine(i + 1, true)}>
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    ),
  Screen: ({ pub }) => (
    <div class="center">
      <Question sub="Jede Person wählt heimlich 1 bis 10, ohne Absprache.">Zielsumme</Question>
      <div class="countdown gold">{pub.target}</div>
    </div>
  ),
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <div class="answer">
        <span>Ziel</span>
        <strong>{reveal.target}</strong>
      </div>
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: r.v ?? '–', good: i === 0 }))} />
    </div>
  ),
};

// ---------- Merk dir das ----------

function MemoryPlayer({ pub, input, uid, setMine }: PlayerProps) {
  const now = useNow(100);
  const [seq, setSeq] = useState<number[]>([]);
  const mine = input?.p?.[uid];
  if (mine?.done) return <Locked text={`${mine.v} von ${pub.seq.length} richtig in Folge.`} />;
  if (now < pub.hideAt) return <div class="play-body center"><Question>Schau auf den Screen!</Question><div class="countdown">{Math.ceil((pub.hideAt - now) / 1000)}</div></div>;
  const tap = (i: number) => {
    const next = [...seq, i];
    setSeq(next);
    if (next.length === pub.seq.length) {
      let ok = 0;
      while (ok < next.length && next[ok] === pub.seq[ok]) ok++;
      setMine(ok, true);
    }
  };
  return (
    <div class="play-body">
      <Question sub={`${seq.length} von ${pub.seq.length}`}>Tippe die Folge nach</Question>
      <div class="sym-row">
        {seq.map((s, i) => (
          <span key={i}>{MEMORY_SYMBOLS[s]}</span>
        ))}
      </div>
      <div class="sympad">
        {MEMORY_SYMBOLS.map((s, i) => (
          <button key={i} onClick={() => tap(i)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export const merk: GameDef = {
  id: 'merk',
  name: 'Merk dir das',
  rule: 'Der Screen zeigt kurz eine Symbolfolge. Tippt sie danach am Handy nach.',
  icon: '🧠',
  kind: 'mini',
  mode: 'person',
  earlyEnd: true,
  setup() {
    const len = 6 + Math.floor(Math.random() * 3);
    const seq = Array.from({ length: len }, () => Math.floor(Math.random() * MEMORY_SYMBOLS.length));
    return { pub: { seq, showMs: 6000 }, duration: 35 };
  },
  score(ctx, pub, _s, inputs) {
    const order = rankBy(ctx.teamIds, (id) => avgOf(ctx, inputs, id), false);
    return { order, reveal: { seq: pub.seq, rows: order.flat().map((id) => ({ teamId: id, v: avgOf(ctx, inputs, id) })) }, summary: 'Folge gemerkt' };
  },
  Player: MemoryPlayer,
  Screen: ({ pub }) => {
    const now = useNow(100);
    return now < pub.hideAt ? (
      <div class="center">
        <Question>Merkt euch die Folge!</Question>
        <div class="sym-row big">
          {pub.seq.map((s: number, i: number) => (
            <span key={i} style={{ animationDelay: `${i * 150}ms` }}>
              {MEMORY_SYMBOLS[s]}
            </span>
          ))}
        </div>
      </div>
    ) : (
      <Question sub="Jetzt am Handy nachtippen.">Weg ist sie!</Question>
    );
  },
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <div class="sym-row">
        {(reveal.seq ?? []).map((s: number, i: number) => (
          <span key={i}>{MEMORY_SYMBOLS[s]}</span>
        ))}
      </div>
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: r.v == null ? '–' : `${r.v.toFixed(1)} richtig`, good: i === 0 }))} />
    </div>
  ),
};

// ---------- Farbfalle ----------

function StroopPlayer({ pub, input, uid, setMine }: PlayerProps) {
  const now = useNow(100);
  const rnd = useMemo(() => seeded(pub.seed), [pub.seed]);
  const items = useMemo(() => Array.from({ length: 60 }, () => ({ w: Math.floor(rnd() * 4), c: Math.floor(rnd() * 4) })), [rnd]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const mine = input?.p?.[uid];
  useEffect(() => {
    if (now > pub.stopAt && !mine?.done) setMine(score, true);
  }, [now > pub.stopAt]);
  if (mine?.done || now > pub.stopAt) return <Locked text={`${mine?.v ?? score} Punkte`} />;
  if (now < pub.goAt) return <div class="play-body center"><Question sub="Tippe die SCHRIFTFARBE, nicht das Wort.">Farbfalle</Question><div class="countdown">{Math.ceil((pub.goAt - now) / 1000)}</div></div>;
  const it = items[idx % items.length];
  const answer = (c: number) => {
    setScore((s) => s + (c === it.c ? 1 : -1));
    setIdx((i) => i + 1);
  };
  return (
    <div class="play-body center">
      <div class="stroop-word" style={{ color: STROOP[it.c].color }}>
        {STROOP[it.w].word}
      </div>
      <div class="stroop-pad">
        {STROOP.map((s, i) => (
          <button key={i} style={{ background: s.color }} onClick={() => answer(i)} aria-label={s.word} />
        ))}
      </div>
      <p class="hint">{score} Punkte</p>
    </div>
  );
}

export const farbfalle: GameDef = {
  id: 'farbfalle',
  name: 'Farbfalle',
  rule: 'Tippt die Schriftfarbe, nicht das Wort. Richtig +1, falsch −1, 20 Sekunden.',
  icon: '🎨',
  kind: 'mini',
  mode: 'none',
  setup() {
    return { pub: { seed: Math.floor(Math.random() * 1e9), goAtOffset: 4000, tapSeconds: 20 }, duration: 27 };
  },
  score(ctx, _p, _s, inputs) {
    const order = rankBy(ctx.teamIds, (id) => avgOf(ctx, inputs, id), false);
    return { order, reveal: { rows: order.flat().map((id) => ({ teamId: id, v: avgOf(ctx, inputs, id) })) }, summary: 'Farben getippt' };
  },
  Player: StroopPlayer,
  Screen: ({ pub }) => {
    const now = useNow(100);
    return (
      <div class="center">
        <Question sub="Die Schriftfarbe zählt, nicht das Wort.">Farbfalle</Question>
        <div class="countdown">{now < pub.goAt ? Math.ceil((pub.goAt - now) / 1000) : Math.max(0, Math.ceil((pub.stopAt - now) / 1000))}</div>
      </div>
    );
  },
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: r.v == null ? '–' : `${r.v.toFixed(1)} Pkt.`, good: i === 0 }))} />
    </div>
  ),
};
