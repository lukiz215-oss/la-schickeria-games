import { useState } from 'preact/hooks';
import { Avatar } from '../components/ui';
import { teamSolid } from '../lib/teams';
import { Question, membersOf } from './common';
import type { Ctx, GameDef, PlayerProps, ScreenProps, Step } from './types';

const activePlayers = (ctx: Ctx, active: string[]) => active.flatMap((t) => membersOf(ctx.teams, ctx.players, t));

/** Firebase speichert leere Listen nicht, deshalb hier wieder auffüllen. */
const norm = (pub: any) => ({ ...pub, active: pub?.active ?? [], out: pub?.out ?? [] });

function callStep(ctx: Ctx, pubIn: any): Step {
  const pub = norm(pubIn);
  const turn = pub.active[pub.turnIdx % pub.active.length];
  const turnNo = (pub.turnNo ?? 0) + 1;
  return {
    pub: { ...pub, sub: 'call', turn, turnNo, max: activePlayers(ctx, pub.active).length },
    duration: pub.sudden ? 8 : 15,
    inputKey: `r${ctx.round}_t${turnNo}`,
  };
}

/** Ein Glasrand: Daumen drauf halten = Finger zählt. */
function Glass({ on, onChange, color }: { on: boolean; onChange?: (v: boolean) => void; color: string }) {
  return (
    <div
      class={`glass ${on ? 'on' : ''}`}
      style={{ '--glow': color } as any}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        onChange?.(true);
      }}
      onPointerUp={() => onChange?.(false)}
      onPointerCancel={() => onChange?.(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span>{on ? 'Finger drauf' : 'Daumen auf den Rand halten'}</span>
    </div>
  );
}

function DreiPlayer({ pub: pubIn, input, uid, teamId, teams, players, setTeam, setMine }: PlayerProps) {
  const pub = norm(pubIn);
  const [held, setHeld] = useState(false);
  const myTeamActive = pub.active.includes(teamId);
  const isCaller = pub.turn === teamId;
  if (!myTeamActive) return <div class="play-body center"><div class="locked-icon">✓</div><Question sub="Ihr legt keine Finger mehr.">Ihr seid raus und sicher!</Question></div>;
  if (pub.sub === 'result') {
    const l = pub.last;
    return (
      <div class="play-body center">
        <Question sub={`Angesagt: ${l.call ?? 'nichts'}`}>{l.count} Finger</Question>
        <p class="hint">{l.hit ? `${teams[l.team]?.name} ist raus!` : 'Daneben, es geht weiter.'}</p>
      </div>
    );
  }
  const change = (v: boolean) => {
    setHeld(v);
    setMine(v);
  };
  return (
    <div class="play-body center">
      {isCaller ? (
        <div class="card">
          <p class="label">Ihr sagt an: Wie viele Finger sind drauf?</p>
          <div class="numpad small">
            {Array.from({ length: pub.max + 1 }, (_, i) => (
              <button key={i} class={input?.v === i ? 'on' : ''} onClick={() => setTeam(i)}>
                {i}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p class="hint">{teams[pub.turn]?.name} sagt an.</p>
      )}
      <Glass on={held} onChange={change} color={teamSolid(teams[teamId]?.color ?? 0)} />
      <p class="hint">{membersOf(teams, players, teamId).length > 1 ? 'Jede Person entscheidet selbst.' : ''}</p>
    </div>
  );
}

function DreiScreen({ pub: pubIn, teams, players }: ScreenProps) {
  const pub = norm(pubIn);
  const caller = teams[pub.turn];
  if (pub.sub === 'result') {
    const l = pub.last;
    return (
      <div class="center">
        <div class={`glass xl ${l.count > 0 ? 'on' : ''}`} style={{ '--glow': 'var(--gold)' } as any}>
          <strong>{l.count}</strong>
        </div>
        <Question sub={`${teams[l.team]?.name} hat ${l.call ?? 'nichts'} angesagt`}>{l.hit ? 'Treffer! Raus und sicher.' : 'Daneben!'}</Question>
      </div>
    );
  }
  return (
    <div class="center">
      <p class="eyebrow">Ansage</p>
      <h2 class="huge" style={{ color: caller ? teamSolid(caller.color) : undefined }}>
        {caller?.name}
      </h2>
      <div class="glass xl" />
      <div class="in-glass">
        {pub.active.map((t: string) =>
          membersOf(teams, players, t).map((u) => <Avatar key={u} avatar={players[u].avatar} size={40} color={teams[t].color} />),
        )}
      </div>
      <p class="hint">0 bis {pub.max} Finger möglich. Bei 0 frieren alle Eingaben ein.</p>
    </div>
  );
}

export const drei: GameDef = {
  id: 'drei',
  name: 'Drei, Zwei, Eins',
  rule: 'Daumen auf den Glasrand oder nicht? Ein Team sagt die Fingerzahl an. Treffer = raus und sicher. Wer übrig bleibt, verliert.',
  icon: '🥃',
  kind: 'drei',
  mode: 'none',
  setup(ctx) {
    const active = [...ctx.teamIds].sort(() => Math.random() - 0.5);
    return callStep(ctx, { active, out: [], turnIdx: 0, turnNo: 0, sudden: !!ctx.sudden });
  },
  step(ctx, pubIn, _secret, inputs) {
    const pub = norm(pubIn);
    if (pub.sub === 'call') {
      let count = 0;
      for (const t of pub.active) for (const u of membersOf(ctx.teams, ctx.players, t)) if (inputs[t]?.p?.[u]?.v === true) count++;
      const call = typeof inputs[pub.turn]?.v === 'number' ? inputs[pub.turn].v : null;
      const hit = call === count;
      const active = hit ? pub.active.filter((t: string) => t !== pub.turn) : pub.active;
      const idx = pub.active.indexOf(pub.turn);
      return {
        pub: { ...pub, sub: 'result', active, out: hit ? [...pub.out, pub.turn] : pub.out, turnIdx: hit ? idx : idx + 1, last: { count, call, hit, team: pub.turn } },
        duration: 5,
        inputKey: null,
      };
    }
    // Sicherheitsnetz: nach 30 Ansagen ist Schluss, alle noch aktiven Teams verlieren gemeinsam.
    if (pub.active.length <= 1 || (pub.turnNo ?? 0) >= 30) return null;
    return callStep(ctx, pub);
  },
  score(ctx, pubIn) {
    const pub = norm(pubIn);
    const order = [...pub.out.map((t: string) => [t]), pub.active].filter((g: string[]) => g.length);
    const missing = ctx.teamIds.filter((t) => !order.flat().includes(t));
    if (missing.length) order.push(missing);
    return { order, reveal: { order }, summary: `${ctx.teams[pub.active[0]]?.name ?? '?'} verliert` };
  },
  Player: DreiPlayer,
  Screen: DreiScreen,
  Reveal: ({ reveal, teams }) => (
    <div class="reveal">
      <div class="rows">
        {(reveal.order ?? []).flat().map((t: string, i: number, all: string[]) => (
          <div key={t} class="row" style={{ animationDelay: `${i * 120}ms` }}>
            <span class="row-place">{i + 1}</span>
            <span class="row-name">{teams[t]?.name}</span>
            <span class={`row-value ${i === all.length - 1 ? 'bad' : 'good'}`}>{i === all.length - 1 ? 'trinkt' : 'sicher'}</span>
          </div>
        ))}
      </div>
    </div>
  ),
};
