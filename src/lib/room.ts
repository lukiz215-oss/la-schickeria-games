import { get, ref, remove, runTransaction, serverTimestamp, set, update, onDisconnect } from 'firebase/database';
import { db, ensureUid } from './firebase';
import { memberIds, nextTeamLook } from './teams';
import type { Avatar, DrinkMode, Player, Settings, Team, Teams } from './types';

export const roomPath = (code: string, sub = '') => `rooms/${code}${sub ? '/' + sub : ''}`;

const HOST_KEY = 'schickeria.hostCode';
export const savedHostCode = () => localStorage.getItem(HOST_KEY);
export const forgetHostCode = () => localStorage.removeItem(HOST_KEY);

/** Reserviert einen freien 4-stelligen Code und legt den Raum an. */
export async function createRoom(settings: Settings): Promise<string> {
  const uid = await ensureUid();
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const res = await runTransaction(ref(db, `codes/${code}`), (cur) => {
      if (cur && Date.now() - (cur.createdAt ?? 0) < 24 * 3600 * 1000) return; // belegt
      return { hostUid: uid, createdAt: Date.now() };
    });
    if (!res.committed) continue;
    // Reihenfolge wichtig: Erst meta (macht uns zum Host), dann alles, was die Regeln nur dem Host erlauben.
    await remove(ref(db, roomPath(code))).catch(() => undefined);
    await set(ref(db, roomPath(code, 'meta')), { hostUid: uid, createdAt: serverTimestamp(), status: 'lobby' });
    await update(ref(db, roomPath(code)), {
      settings,
      state: { phase: 'lobby', round: 0 },
    });
    localStorage.setItem(HOST_KEY, code);
    return code;
  }
  throw new Error('Kein freier Code gefunden. Bitte nochmal versuchen.');
}

export async function setRoomStatus(code: string, status: 'lobby' | 'running' | 'ended') {
  await update(ref(db, roomPath(code, 'meta')), { status });
}

export async function startGame(code: string) {
  await setRoomStatus(code, 'running');
  await update(ref(db, roomPath(code, 'state')), { phase: 'intro', round: 1 });
}

/** Prüft einen Code beim Beitritt. */
export async function lookupRoom(code: string): Promise<'ok' | 'missing' | 'running'> {
  await ensureUid();
  const meta = await get(ref(db, roomPath(code, 'meta')));
  if (!meta.exists()) return 'missing';
  return meta.val().status === 'lobby' ? 'ok' : 'running';
}

/** Speichert das eigene Profil und hält den Online-Status aktuell. */
export async function saveProfile(code: string, p: { name: string; avatar: Avatar; drinkMode: DrinkMode }) {
  const uid = await ensureUid();
  const r = ref(db, roomPath(code, `players/${uid}`));
  const existing = (await get(r)).val() as Player | null;
  await set(r, {
    name: p.name.trim().slice(0, 16),
    avatar: p.avatar,
    drinkMode: p.drinkMode,
    teamId: existing?.teamId ?? null,
    online: true,
    joinedAt: existing?.joinedAt ?? Date.now(),
  });
  goOnline(code, uid);
}

export function goOnline(code: string, uid: string) {
  const r = ref(db, roomPath(code, `players/${uid}/online`));
  set(r, true).catch(() => undefined);
  onDisconnect(r).set(false);
}

/** 1er-Teams: jede Person ist ihr eigenes Team (Team-ID = Spieler-ID). */
export async function ensureSoloTeam(code: string, name: string) {
  const uid = await ensureUid();
  const teams = (await get(ref(db, roomPath(code, 'teams')))).val() as Teams | null;
  if (!teams?.[uid]) {
    const { color } = nextTeamLook(teams);
    await set(ref(db, roomPath(code, `teams/${uid}`)), { name, color, members: { [uid]: true }, score: 0 });
  } else {
    await update(ref(db, roomPath(code, `teams/${uid}`)), { name });
  }
  await update(ref(db, roomPath(code, `players/${uid}`)), { teamId: uid });
}

/** 2er-Teams: neues Team gründen. */
export async function createTeam(code: string) {
  const uid = await ensureUid();
  await leaveTeam(code, uid);
  const teams = (await get(ref(db, roomPath(code, 'teams')))).val() as Teams | null;
  const { name, color } = nextTeamLook(teams);
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  await set(ref(db, roomPath(code, `teams/${id}`)), { name, color, members: { [uid]: true }, score: 0 });
  await update(ref(db, roomPath(code, `players/${uid}`)), { teamId: id });
}

/** 2er-Teams: einem offenen Team beitreten. Liefert false, wenn es inzwischen voll ist. */
export async function joinTeam(code: string, teamId: string, maxSize: number): Promise<boolean> {
  const uid = await ensureUid();
  await leaveTeam(code, uid, teamId);
  const res = await runTransaction(ref(db, roomPath(code, `teams/${teamId}/members`)), (members) => {
    const m = members ?? {};
    if (m[uid]) return m;
    if (Object.keys(m).length >= maxSize) return; // voll
    return { ...m, [uid]: true };
  });
  if (!res.committed) return false;
  await update(ref(db, roomPath(code, `players/${uid}`)), { teamId });
  return true;
}

/** Entfernt eine Person aus ihrem Team; leere Teams verschwinden. */
export async function leaveTeam(code: string, uid: string, keepTeamId?: string) {
  const teams = (await get(ref(db, roomPath(code, 'teams')))).val() as Teams | null;
  for (const [id, t] of Object.entries(teams ?? {})) {
    if (id === keepTeamId || !t.members?.[uid]) continue;
    const rest = memberIds(t).filter((m) => m !== uid);
    if (rest.length === 0) await remove(ref(db, roomPath(code, `teams/${id}`)));
    else await remove(ref(db, roomPath(code, `teams/${id}/members/${uid}`)));
  }
}

/** Host: Spieler entfernen. */
export async function kickPlayer(code: string, uid: string) {
  await leaveTeam(code, uid);
  await remove(ref(db, roomPath(code, `players/${uid}`)));
}

/** Host: alle Spieler zufällig in Teams der gewählten Größe verteilen. */
export async function shuffleTeams(code: string, teamSize: number) {
  const snap = await get(ref(db, roomPath(code)));
  const players = Object.keys((snap.child('players').val() as Record<string, Player> | null) ?? {});
  for (let i = players.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [players[i], players[j]] = [players[j], players[i]];
  }
  const teams: Record<string, Team> = {};
  const patch: Record<string, unknown> = {};
  for (let i = 0; i < players.length; i += teamSize) {
    const group = players.slice(i, i + teamSize);
    const id = teamSize === 1 ? group[0] : `t${i.toString(36)}${Date.now().toString(36)}`;
    const look = nextTeamLook(teams);
    teams[id] = {
      name: teamSize === 1 ? (snap.child(`players/${group[0]}/name`).val() as string) : look.name,
      color: look.color,
      members: Object.fromEntries(group.map((u) => [u, true])),
      score: 0,
    };
    group.forEach((u) => (patch[`players/${u}/teamId`] = id));
  }
  await remove(ref(db, roomPath(code, 'teams')));
  await update(ref(db, roomPath(code)), { teams, ...patch });
}

export async function renameTeam(code: string, teamId: string, name: string) {
  await update(ref(db, roomPath(code, `teams/${teamId}`)), { name: name.trim().slice(0, 24) });
}
