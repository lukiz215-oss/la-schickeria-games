import { useEffect, useState } from 'preact/hooks';
import { Button, fmt } from '../components/ui';
import { ESTIMATES, HOW_MANY_HERE, YEARS, pick } from './catalog';
import { LockBar, Locked, PartnerHint, Question, TeamRows, membersOf, num } from './common';
import type { GameDef, PlayerProps, RevealProps, ScreenProps } from './types';
import { personValues, rankBy } from './types';

// ---------- Wie viel, wie hoch, wie weit? ----------

function NumberEntry({ value, onChange, unit }: { value: number | undefined; onChange: (v: number) => void; unit: string }) {
  const [text, setText] = useState(value !== undefined ? String(value) : '');
  useEffect(() => {
    if (value !== undefined && Number(text.replace(/\./g, '').replace(',', '.')) !== value) setText(String(value));
  }, [value]);
  const commit = (t: string) => {
    setText(t);
    const n = Number(t.replace(/\./g, '').replace(',', '.'));
    if (t.trim() !== '' && Number.isFinite(n)) onChange(n);
  };
  const mul = (f: number) => {
    const n = Number(text.replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(n) && n > 0) commit(String(Math.round(n * f)));
  };
  return (
    <div class="number-entry">
      <input inputMode="decimal" value={text} placeholder="0" onInput={(e) => commit((e.target as HTMLInputElement).value)} />
      <span class="unit">{unit}</span>
      <div class="mults">
        <button onClick={() => mul(1000)}>× Tsd.</button>
        <button onClick={() => mul(1_000_000)}>× Mio.</button>
        <button onClick={() => mul(1_000_000_000)}>× Mrd.</button>
      </div>
      {value !== undefined && <p class="hint">= {fmt(value)} {unit}</p>}
    </div>
  );
}

function EstimatePlayer({ pub, input, setTeam, lock, uid, players }: PlayerProps) {
  if (input?.locked) return <Locked />;
  return (
    <div class="play-body">
      <Question>{pub.q}</Question>
      <NumberEntry value={input?.v} onChange={setTeam} unit={pub.unit} />
      <PartnerHint input={input} uid={uid} players={players} />
      <LockBar input={input} lock={lock} disabled={input?.v === undefined} />
    </div>
  );
}

function EstimateScreen({ pub }: ScreenProps) {
  return <Question sub={`Antwort in ${pub.unit}`}>{pub.q}</Question>;
}

function EstimateReveal({ reveal, teams, players, teamId }: RevealProps) {
  return (
    <div class="reveal">
      <div class="answer">
        <span>Richtig</span>
        <strong>
          {reveal.note ? `${reveal.note} ` : ''}
          {fmt(reveal.a)} {reveal.unit}
        </strong>
      </div>
      <TeamRows
        teams={teams}
        players={players}
        highlight={teamId}
        rows={(reveal.rows ?? []).map((r: any) => ({
          teamId: r.teamId,
          label: r.v == null ? '–' : `${num(r.v)} ${reveal.unit}`,
          sub: r.v == null ? 'keine Antwort' : `${Math.round(r.err * 100)} % daneben`,
          good: r === reveal.rows[0],
        }))}
      />
    </div>
  );
}

export const schaetzen: GameDef = {
  id: 'schaetzen',
  name: 'Wie viel, wie hoch, wie weit?',
  rule: 'Schätzt die Zahl. Wer am nächsten dran ist, gewinnt.',
  icon: '📏',
  kind: 'estimate',
  mode: 'team',
  earlyEnd: true,
  setup() {
    const q = pick(ESTIMATES, 1)[0];
    return { pub: { q: q.q, unit: q.unit }, secret: q, duration: 60 };
  },
  score(ctx, _pub, secret, inputs) {
    const err = (id: string) => {
      const v = inputs[id]?.v;
      if (typeof v !== 'number' || v <= 0) return null;
      return Math.abs(v - secret.a) / secret.a;
    };
    const order = rankBy(ctx.teamIds, err);
    const rows = order.flat().map((id) => ({ teamId: id, v: typeof inputs[id]?.v === 'number' ? inputs[id].v : null, err: err(id) ?? 0 }));
    return { order, reveal: { a: secret.a, unit: secret.unit, note: secret.note, rows }, summary: `${fmt(secret.a)} ${secret.unit}` };
  },
  Player: EstimatePlayer,
  Screen: EstimateScreen,
  Reveal: EstimateReveal,
};

// ---------- Zeitreise ----------

function YearPlayer({ pub, input, setTeam, lock, uid, players }: PlayerProps) {
  const v: number = input?.v ?? 1950;
  if (input?.locked) return <Locked />;
  return (
    <div class="play-body">
      <Question>{pub.q}</Question>
      <div class="year">{v}</div>
      <input class="slider" type="range" min={1400} max={2025} value={v} onInput={(e) => setTeam(Number((e.target as HTMLInputElement).value))} />
      <div class="steppers">
        {[-10, -1, +1, +10].map((d) => (
          <button key={d} onClick={() => setTeam(Math.min(2025, Math.max(1400, v + d)))}>
            {d > 0 ? `+${d}` : d}
          </button>
        ))}
      </div>
      <PartnerHint input={input} uid={uid} players={players} />
      <LockBar input={input} lock={() => (input?.v === undefined ? setTeam(v) : null, lock())} />
    </div>
  );
}

function YearReveal({ reveal, teams, players, teamId }: RevealProps) {
  return (
    <div class="reveal">
      <div class="answer">
        <span>Richtig</span>
        <strong>{reveal.a}</strong>
      </div>
      <TeamRows
        teams={teams}
        players={players}
        highlight={teamId}
        rows={(reveal.rows ?? []).map((r: any, i: number) => ({
          teamId: r.teamId,
          label: r.v ?? '–',
          sub: r.v == null ? 'keine Antwort' : `${Math.abs(r.v - reveal.a)} Jahre daneben`,
          good: i === 0,
        }))}
      />
    </div>
  );
}

export const zeitreise: GameDef = {
  id: 'zeitreise',
  name: 'Zeitreise',
  rule: 'In welchem Jahr war das? Am nächsten dran gewinnt.',
  icon: '⏳',
  kind: 'estimate',
  mode: 'team',
  earlyEnd: true,
  setup() {
    const q = pick(YEARS, 1)[0];
    return { pub: { q: q.q }, secret: q, duration: 45 };
  },
  score(ctx, _pub, secret, inputs) {
    const err = (id: string) => (typeof inputs[id]?.v === 'number' ? Math.abs(inputs[id].v - secret.a) : null);
    const order = rankBy(ctx.teamIds, err);
    const rows = order.flat().map((id) => ({ teamId: id, v: typeof inputs[id]?.v === 'number' ? inputs[id].v : null }));
    return { order, reveal: { a: secret.a, rows }, summary: String(secret.a) };
  },
  Player: YearPlayer,
  Screen: ({ pub }) => <Question sub="In welchem Jahr?">{pub.q}</Question>,
  Reveal: YearReveal,
};

// ---------- Zeitgefühl ----------

const fmtSec = (v: number) => v.toFixed(2).replace('.', ',');

function StopwatchPlayer({ pub, input, uid, setMine }: PlayerProps) {
  const mine = input?.p?.[uid];
  const from: number = pub.from ?? 10;
  const target: number = pub.target ?? 5;
  const [start, setStart] = useState<number | null>(null);
  const [left, setLeft] = useState(from);
  useEffect(() => {
    if (start === null) return;
    let raf = 0;
    const loop = () => {
      const l = Math.max(0, from - (performance.now() - start) / 1000);
      setLeft(l);
      if (l <= 0) setMine(0, true);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start]);
  if (mine?.done) return <Locked text={`Gestoppt bei ${fmtSec(Number(mine.v))} s. Ziel: ${fmtSec(target)} s.`} />;
  return (
    <div class="play-body center">
      <Question sub="Die Uhr läuft runter. Stoppe sie so genau wie möglich.">Stopp bei genau {fmtSec(target)}</Question>
      <div class={`stopclock ${start !== null ? 'running' : ''}`}>{fmtSec(left)}</div>
      {start === null ? (
        <button class="big-round go" onClick={() => setStart(performance.now())}>
          Start
        </button>
      ) : (
        <button
          class="big-round stop"
          onClick={() => {
            const l = Math.max(0, from - (performance.now() - start) / 1000);
            setMine(Math.round(l * 100) / 100, true);
          }}
        >
          Stopp
        </button>
      )}
    </div>
  );
}

function StopwatchReveal({ reveal, teams, players, teamId }: RevealProps) {
  return (
    <div class="reveal">
      <div class="answer">
        <span>Ziel</span>
        <strong>{fmtSec(reveal.target ?? 5)} s</strong>
      </div>
      <TeamRows
        teams={teams}
        players={players}
        highlight={teamId}
        rows={(reveal.rows ?? []).map((r: any, i: number) => ({
          teamId: r.teamId,
          label: r.dev == null ? '–' : `± ${fmtSec(r.dev)} s`,
          sub: (r.times ?? []).map((t: number) => `${fmtSec(t)} s`).join(' · '),
          good: i === 0,
        }))}
      />
    </div>
  );
}

export const zeitgefuehl: GameDef = {
  id: 'zeitgefuehl',
  name: 'Punktlandung',
  rule: 'Die Uhr läuft von 10,00 runter. Jede Person stoppt sie möglichst genau bei 5,00. Die kleinste Team-Abweichung gewinnt.',
  icon: '⏱️',
  kind: 'estimate',
  mode: 'person',
  earlyEnd: true,
  setup() {
    return { pub: { from: 10, target: 5 }, duration: 30 };
  },
  score(ctx, pub, _s, inputs) {
    const target = pub.target ?? 5;
    const times = (id: string) => personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).map((x) => Number(x.v));
    const dev = (id: string) => {
      const t = times(id);
      return t.length ? Math.round((t.reduce((a, b) => a + Math.abs(b - target), 0) / t.length) * 100) / 100 : null;
    };
    const order = rankBy(ctx.teamIds, dev);
    const rows = order.flat().map((id) => ({ teamId: id, dev: dev(id), times: times(id) }));
    return { order, reveal: { target, rows }, summary: `Ziel ${fmtSec(target)} s` };
  },
  Player: StopwatchPlayer,
  Screen: ({ pub }) => <Question sub="Die Uhr läuft auf jedem Handy von 10,00 runter.">Stopp bei genau {fmtSec(pub.target ?? 5)}</Question>,
  Reveal: StopwatchReveal,
};

// ---------- Wie viele hier? ----------

function HowManyPlayer({ pub, input, uid, setTeam, setMine, lock, players }: PlayerProps) {
  const mine = input?.p?.[uid];
  const v: number = input?.v ?? 50;
  return (
    <div class="play-body">
      <Question>{pub.q}</Question>
      {!mine?.done ? (
        <div class="card">
          <p class="label">1. Anonym abstimmen: Trifft das auf dich zu?</p>
          <div class="choice-row">
            <Button onClick={() => setMine(true, true)}>Ja</Button>
            <Button variant="grey" onClick={() => setMine(false, true)}>
              Nein
            </Button>
          </div>
        </div>
      ) : (
        <p class="hint">Deine Stimme ist abgegeben.</p>
      )}
      {!input?.locked ? (
        <div class="card">
          <p class="label">2. Team-Schätzung: Wie viel Prozent sagen Ja?</p>
          <div class="year">{v} %</div>
          <input class="slider" type="range" min={0} max={100} value={v} onInput={(e) => setTeam(Number((e.target as HTMLInputElement).value))} />
          <PartnerHint input={input} uid={uid} players={players} />
          <Button onClick={() => (input?.v === undefined && setTeam(v), lock())}>Schätzung einloggen</Button>
        </div>
      ) : (
        <p class="hint">Team-Schätzung: {input.v} % ist eingeloggt.</p>
      )}
    </div>
  );
}

function HowManyReveal({ reveal, teams, players, teamId }: RevealProps) {
  return (
    <div class="reveal">
      <div class="answer">
        <span>Echtes Ergebnis</span>
        <strong>{reveal.actual} %</strong>
        <small>
          {reveal.yes} von {reveal.total} sagen Ja
        </small>
      </div>
      <TeamRows
        teams={teams}
        players={players}
        highlight={teamId}
        rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: r.v == null ? '–' : `${r.v} %`, good: i === 0 }))}
      />
    </div>
  );
}

export const wievielehier: GameDef = {
  id: 'wievielehier',
  name: 'Wie viele hier?',
  rule: 'Alle stimmen anonym ab, jedes Team schätzt das Ergebnis in Prozent.',
  icon: '🙋',
  kind: 'estimate',
  mode: 'mixed',
  earlyEnd: true,
  setup() {
    return { pub: { q: pick(HOW_MANY_HERE, 1)[0] }, duration: 50 };
  },
  score(ctx, pub, _s, inputs) {
    let yes = 0;
    let total = 0;
    for (const id of ctx.teamIds) for (const x of personValues(inputs[id], membersOf(ctx.teams, ctx.players, id))) {
      total++;
      if (x.v === true) yes++;
    }
    const actual = total ? Math.round((yes / total) * 100) : 0;
    const order = rankBy(ctx.teamIds, (id) => (typeof inputs[id]?.v === 'number' ? Math.abs(inputs[id].v - actual) : null));
    const rows = order.flat().map((id) => ({ teamId: id, v: typeof inputs[id]?.v === 'number' ? inputs[id].v : null }));
    return { order, reveal: { actual, yes, total, rows }, summary: `${actual} % (${yes}/${total})` };
  },
  Player: HowManyPlayer,
  Screen: ({ pub }) => <Question sub="Erst anonym abstimmen, dann als Team schätzen.">{pub.q}</Question>,
  Reveal: HowManyReveal,
};

