import { Avatar } from '../components/ui';
import { CATEGORIES, EMOJI_MOVIES, HIGHER, QUIZ, TIMELINES, TRUE_FALSE, WHO_OF_US, pick } from './catalog';
import { LockBar, Locked, PartnerHint, Question, TeamRows, fuzzyMatch, membersOf, normalize } from './common';
import type { GameDef, PlayerProps, RevealProps } from './types';
import { personValues, rankBy } from './types';

/** Mehrere Fragen auf einmal, pro Frage eine Auswahl. Gewertet wird die Zahl richtiger Antworten, bei Gleichstand die Schnelligkeit. */
function makeMulti(opts: {
  id: string;
  name: string;
  rule: string;
  icon: string;
  duration: number;
  build: () => { items: { text: string; options: string[] }[]; answers: number[] };
}): GameDef {
  function Player({ pub, input, setTeam, lock, uid, players }: PlayerProps) {
    const sel: Record<number, number> = input?.v ?? {};
    if (input?.locked) return <Locked />;
    const complete = pub.items.every((_: unknown, i: number) => sel[i] !== undefined);
    return (
      <div class="play-body">
        {pub.items.map((it: any, i: number) => (
          <div key={i} class="card">
            <p class="label">
              {i + 1}. {it.text}
            </p>
            <div class={`options ${it.options.length > 2 ? 'grid' : ''}`}>
              {it.options.map((o: string, j: number) => (
                <button key={j} class={sel[i] === j ? 'on' : ''} onClick={() => setTeam({ ...sel, [i]: j })}>
                  {o}
                </button>
              ))}
            </div>
          </div>
        ))}
        <PartnerHint input={input} uid={uid} players={players} />
        <LockBar input={input} lock={lock} disabled={!complete} />
      </div>
    );
  }
  function Reveal({ reveal, pub, teams, players, teamId }: RevealProps) {
    return (
      <div class="reveal">
        <div class="solutions">
          {pub.items.map((it: any, i: number) => (
            <div key={i} class="solution">
              <span>{it.text}</span>
              <strong>{it.options[reveal.answers[i]]}</strong>
            </div>
          ))}
        </div>
        <TeamRows
          teams={teams}
          players={players}
          highlight={teamId}
          rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: `${r.correct}/${pub.items.length}`, good: i === 0 }))}
        />
      </div>
    );
  }
  return {
    id: opts.id,
    name: opts.name,
    rule: opts.rule,
    icon: opts.icon,
    kind: 'mini',
    mode: 'team',
    earlyEnd: true,
    setup() {
      const { items, answers } = opts.build();
      return { pub: { items }, secret: { answers }, duration: opts.duration };
    },
    score(ctx, pub, secret, inputs) {
      const correct = (id: string) => {
        const v = inputs[id]?.v;
        if (!v) return null;
        return pub.items.reduce((n: number, _: unknown, i: number) => n + (v[i] === secret.answers[i] ? 1 : 0), 0);
      };
      // Mehr Richtige besser; Gleichstand teilt sich den Platz.
      const order = rankBy(ctx.teamIds, (id) => {
        const c = correct(id);
        return c === null ? null : -c;
      });
      const rows = order.flat().map((id) => ({ teamId: id, correct: correct(id) ?? 0 }));
      return { order, reveal: { answers: secret.answers, rows }, summary: secret.answers.map((a: number, i: number) => pub.items[i].options[a]).join(' · ') };
    },
    Player,
    Screen: ({ pub }) => (
      <div class="screen-list">
        {pub.items.map((it: any, i: number) => (
          <div key={i} class="screen-item">
            <span>{i + 1}</span>
            <div>
              <strong>{it.text}</strong>
              <small>{it.options.join('  ·  ')}</small>
            </div>
          </div>
        ))}
      </div>
    ),
    Reveal,
  };
}

export const wahr = makeMulti({
  id: 'wahr',
  name: 'Wahr oder erfunden',
  rule: 'Fünf Aussagen. Stimmt das oder ist es erfunden?',
  icon: '🤥',
  duration: 60,
  build() {
    const s = pick(TRUE_FALSE, 5);
    return { items: s.map((x) => ({ text: x.s, options: ['Wahr', 'Erfunden'] })), answers: s.map((x) => (x.t ? 0 : 1)) };
  },
});

export const quiz = makeMulti({
  id: 'quiz',
  name: 'Quiz-Blitz',
  rule: 'Fünf schnelle Quizfragen. Die meisten Richtigen gewinnen.',
  icon: '❓',
  duration: 60,
  build() {
    const s = pick(QUIZ, 5);
    return { items: s.map((x) => ({ text: x.q, options: x.o })), answers: s.map((x) => x.a) };
  },
});

export const hoeher = makeMulti({
  id: 'hoeher',
  name: 'Höher oder tiefer',
  rule: 'Fünf Vergleiche. Was ist mehr, höher oder größer?',
  icon: '⚖️',
  duration: 50,
  build() {
    const s = pick(HIGHER, 5);
    return { items: s.map((x) => ({ text: x.q, options: [x.a, x.b] })), answers: s.map((x) => (x.win === 'a' ? 0 : 1)) };
  },
});

// ---------- Emoji-Kino ----------

function EmojiPlayer({ pub, input, setTeam, lock, uid, players }: PlayerProps) {
  const v: Record<number, string> = input?.v ?? {};
  if (input?.locked) return <Locked />;
  return (
    <div class="play-body">
      {pub.items.map((e: string, i: number) => (
        <div key={i} class="card">
          <div class="emoji-big">{e}</div>
          <input class="text-input" placeholder="Filmtitel" value={v[i] ?? ''} onInput={(ev) => setTeam({ ...v, [i]: (ev.target as HTMLInputElement).value })} />
        </div>
      ))}
      <PartnerHint input={input} uid={uid} players={players} />
      <LockBar input={input} lock={lock} />
    </div>
  );
}

export const emoji: GameDef = {
  id: 'emoji',
  name: 'Emoji-Kino',
  rule: 'Drei Filme als Emojis. Erratet die Titel, Tippfehler sind erlaubt.',
  icon: '🍿',
  kind: 'mini',
  mode: 'team',
  earlyEnd: true,
  setup() {
    const s = pick(EMOJI_MOVIES, 3);
    return { pub: { items: s.map((x) => x.e) }, secret: { answers: s.map((x) => x.a) }, duration: 75 };
  },
  score(ctx, _pub, secret, inputs) {
    const correct = (id: string) => {
      const v = inputs[id]?.v;
      if (!v) return null;
      return secret.answers.reduce((n: number, a: string[], i: number) => n + (fuzzyMatch(v[i] ?? '', a) ? 1 : 0), 0);
    };
    const order = rankBy(ctx.teamIds, (id) => (correct(id) === null ? null : -(correct(id) as number)));
    const rows = order.flat().map((id) => ({ teamId: id, correct: correct(id) ?? 0, v: inputs[id]?.v ?? {} }));
    const titles = secret.answers.map((a: string[]) => a[0].replace(/\b\w/g, (c) => c.toUpperCase()));
    return { order, reveal: { titles, rows }, summary: titles.join(' · ') };
  },
  Player: EmojiPlayer,
  Screen: ({ pub }) => (
    <div class="emoji-wall">
      {pub.items.map((e: string, i: number) => (
        <div key={i} class="emoji-big">
          {e}
        </div>
      ))}
    </div>
  ),
  Reveal: ({ pub, reveal, teams, players, teamId }) => (
    <div class="reveal">
      <div class="solutions">
        {pub.items.map((e: string, i: number) => (
          <div key={i} class="solution">
            <span>{e}</span>
            <strong>{reveal.titles[i]}</strong>
          </div>
        ))}
      </div>
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: `${r.correct}/3`, good: i === 0 }))} />
    </div>
  ),
};

// ---------- Zeitstrahl sortieren ----------

function SortPlayer({ pub, input, setTeam, lock, uid, players }: PlayerProps) {
  const order: number[] = input?.v ?? [];
  if (input?.locked) return <Locked />;
  return (
    <div class="play-body">
      <Question sub="Tippe die Ereignisse in der richtigen Reihenfolge an.">{pub.title}</Question>
      <div class="sort-list">
        {pub.items.map((t: string, i: number) => {
          const pos = order.indexOf(i);
          return (
            <button key={i} class={pos >= 0 ? 'on' : ''} onClick={() => setTeam(pos >= 0 ? order.filter((x) => x !== i) : [...order, i])}>
              <span class="badge">{pos >= 0 ? pos + 1 : ''}</span>
              {t}
            </button>
          );
        })}
      </div>
      <PartnerHint input={input} uid={uid} players={players} />
      <LockBar input={input} lock={lock} disabled={order.length !== pub.items.length} />
    </div>
  );
}

export const zeitstrahl: GameDef = {
  id: 'zeitstrahl',
  name: 'Zeitstrahl sortieren',
  rule: 'Bringt vier Ereignisse in die richtige Reihenfolge.',
  icon: '📅',
  kind: 'mini',
  mode: 'team',
  earlyEnd: true,
  setup() {
    const set = pick(TIMELINES, 1)[0];
    const shuffled = pick(set.items, set.items.length);
    const correct = [...shuffled].map((x, i) => ({ ...x, i })).sort((a, b) => a.y - b.y).map((x) => x.i);
    return { pub: { title: set.title, items: shuffled.map((x) => x.t) }, secret: { correct, years: shuffled.map((x) => x.y) }, duration: 45 };
  },
  score(ctx, _pub, secret, inputs) {
    const right = (id: string) => {
      const v: number[] | undefined = inputs[id]?.v;
      if (!v || v.length !== secret.correct.length) return null;
      return v.reduce((n, x, i) => n + (x === secret.correct[i] ? 1 : 0), 0);
    };
    const order = rankBy(ctx.teamIds, (id) => (right(id) === null ? null : -(right(id) as number)));
    return {
      order,
      reveal: { correct: secret.correct, years: secret.years, rows: order.flat().map((id) => ({ teamId: id, right: right(id) ?? 0 })) },
      summary: secret.correct.map((i: number) => secret.years[i]).join(' → '),
    };
  },
  Player: SortPlayer,
  Screen: ({ pub }) => (
    <div>
      <Question>{pub.title}</Question>
      <div class="chips">
        {pub.items.map((t: string, i: number) => (
          <span key={i} class="chip">
            {t}
          </span>
        ))}
      </div>
    </div>
  ),
  Reveal: ({ pub, reveal, teams, players, teamId }) => (
    <div class="reveal">
      <div class="timeline">
        {(reveal.correct ?? []).map((i: number) => (
          <div key={i} class="tl-item">
            <strong>{reveal.years[i]}</strong>
            <span>{pub.items[i]}</span>
          </div>
        ))}
      </div>
      <TeamRows teams={teams} players={players} highlight={teamId} rows={(reveal.rows ?? []).map((r: any, i: number) => ({ teamId: r.teamId, label: `${r.right}/4 richtig`, good: i === 0 }))} />
    </div>
  ),
};

// ---------- Bloß nicht gleich ----------

export const blossnicht: GameDef = {
  id: 'blossnicht',
  name: 'Bloß nicht gleich',
  rule: 'Nennt etwas aus der Kategorie, das kein anderes Team nennt.',
  icon: '🦄',
  kind: 'mini',
  mode: 'team',
  earlyEnd: true,
  setup() {
    return { pub: { cat: pick(CATEGORIES, 1)[0] }, duration: 40 };
  },
  score(ctx, _pub, _s, inputs) {
    const ans = (id: string) => normalize(inputs[id]?.v ?? '');
    const counts: Record<string, number> = {};
    for (const id of ctx.teamIds) if (ans(id)) counts[ans(id)] = (counts[ans(id)] ?? 0) + 1;
    const unique = ctx.teamIds.filter((id) => ans(id) && counts[ans(id)] === 1);
    const dup = ctx.teamIds.filter((id) => ans(id) && counts[ans(id)] > 1);
    const none = ctx.teamIds.filter((id) => !ans(id));
    const order = [unique, dup, none].filter((g) => g.length);
    const rows = [...unique, ...dup, ...none].map((id) => ({ teamId: id, text: inputs[id]?.v ?? '', ok: unique.includes(id) }));
    return { order, reveal: { rows }, summary: `${unique.length} einzigartig` };
  },
  Player: ({ pub, input, setTeam, lock, uid, players }) =>
    input?.locked ? (
      <Locked />
    ) : (
      <div class="play-body">
        <Question sub="Etwas, das kein anderes Team schreibt">{pub.cat}</Question>
        <input class="text-input" value={input?.v ?? ''} placeholder="Eure Antwort" onInput={(e) => setTeam((e.target as HTMLInputElement).value)} />
        <PartnerHint input={input} uid={uid} players={players} />
        <LockBar input={input} lock={lock} disabled={!input?.v} />
      </div>
    ),
  Screen: ({ pub }) => <Question sub="Nennt etwas, das kein anderes Team nennt.">{pub.cat}</Question>,
  Reveal: ({ reveal, teams, players, teamId }) => (
    <div class="reveal">
      <TeamRows
        teams={teams}
        players={players}
        highlight={teamId}
        rows={(reveal.rows ?? []).map((r: any) => ({ teamId: r.teamId, label: r.ok ? r.text : <s>{r.text || '–'}</s>, good: r.ok }))}
      />
    </div>
  ),
};

// ---------- Wer von uns …? ----------

function WhoPlayer({ pub, input, uid, setMine, players }: PlayerProps) {
  const mine = input?.p?.[uid];
  if (mine?.done) return <Locked text={`Du hast für ${players[mine.v]?.name ?? '…'} gestimmt.`} />;
  return (
    <div class="play-body">
      <Question sub="Tippe auf eine Person.">{pub.q}</Question>
      <div class="people">
        {Object.entries(players).map(([id, p]) => (
          <button key={id} onClick={() => setMine(id, true)}>
            <Avatar avatar={p.avatar} size={56} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export const wervonuns: GameDef = {
  id: 'wervonuns',
  name: 'Wer von uns …?',
  rule: 'Alle stimmen für eine Person. Teams, die die Mehrheit treffen, punkten. Die meistgewählte Person trinkt.',
  icon: '👉',
  kind: 'mini',
  mode: 'person',
  earlyEnd: true,
  setup() {
    return { pub: { q: pick(WHO_OF_US, 1)[0] }, duration: 40 };
  },
  score(ctx, _pub, _s, inputs) {
    const votes: Record<string, number> = {};
    const teamPick: Record<string, string | null> = {};
    for (const id of ctx.teamIds) {
      const vals = personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).map((x) => x.v as string);
      vals.forEach((v) => (votes[v] = (votes[v] ?? 0) + 1));
      teamPick[id] = vals[0] ?? null;
    }
    const max = Math.max(0, ...Object.values(votes));
    const winners = Object.keys(votes).filter((u) => votes[u] === max);
    const hit = ctx.teamIds.filter((id) => {
      const vals = personValues(inputs[id], membersOf(ctx.teams, ctx.players, id)).map((x) => x.v as string);
      return vals.some((v) => winners.includes(v));
    });
    const miss = ctx.teamIds.filter((id) => !hit.includes(id));
    const ranking = Object.entries(votes)
      .sort((a, b) => b[1] - a[1])
      .map(([u, n]) => ({ u, n }));
    return {
      order: [hit, miss].filter((g) => g.length),
      reveal: { ranking, winners },
      extraDrinkers: max > 0 ? winners : [],
      summary: winners.map((u) => ctx.players[u]?.name).join(', ') || 'keine Stimmen',
    };
  },
  Player: WhoPlayer,
  Screen: ({ pub }) => <Question sub="Jede Person stimmt am Handy ab.">{pub.q}</Question>,
  Reveal: ({ reveal, players }) => (
    <div class="reveal">
      <div class="votes">
        {(reveal.ranking ?? []).slice(0, 6).map((r: any, i: number) => (
          <div key={r.u} class={`vote ${i === 0 ? 'top' : ''}`}>
            <Avatar avatar={players[r.u]?.avatar} size={i === 0 ? 72 : 44} />
            <span>{players[r.u]?.name ?? '?'}</span>
            <strong>{r.n}</strong>
          </div>
        ))}
      </div>
      <p class="hint">Die meistgewählte Person trinkt. Teams, die richtig lagen, punkten.</p>
    </div>
  ),
};

