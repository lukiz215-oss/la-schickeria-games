/**
 * Video-Chat bei Nähe: Alle in einer Welt sind im selben LiveKit-Raum, aber man sieht und hört nur,
 * wer gerade nah bei einem steht. Weiter weg wird es leiser, dann ist die Verbindung zu.
 */
import { type LocalVideoTrack, type RemoteParticipant, type RemoteTrack, Room, RoomEvent, Track } from 'livekit-client';
import { LIVEKIT_TOKEN_URL } from './livekit-config';

export const VOICE_NEAR = 2.5; // Kacheln: ab hier verbunden

/** Gesprächsräume: Wer drin steht, spricht mit allen anderen im selben Raum, egal wie weit weg. */
export const TALK_ROOMS: { id: string; name: string; map: string; x0: number; y0: number; x1: number; y1: number }[] = [
  { id: 'brasserie-raum', name: 'Brasserie-Nebenraum', map: 'brasserie', x0: 8, y0: 23, x1: 19, y1: 26 },
];
export const talkRoomAt = (map: string, x: number, y: number) =>
  TALK_ROOMS.find((r) => r.map === map && x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1);
export const VOICE_FAR = 3.5; // Kacheln: ab hier wieder getrennt

export interface Bubble {
  id: string;
  name: string;
  video: RemoteTrack | LocalVideoTrack | null;
  me: boolean;
  speaking: boolean;
}

export class Voice {
  static available = () => !!LIVEKIT_TOKEN_URL;
  room: Room | null = null;
  mic = true;
  cam = true;
  onChange: (() => void) | null = null;
  private near = new Set<string>();
  private audioEls = new Map<string, HTMLMediaElement[]>();

  async start(code: string, uid: string, name: string) {
    const res = await fetch(LIVEKIT_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: `gildehausen-${code}`, identity: uid, name }),
    });
    if (!res.ok) throw new Error('Kein Zugang zum Video-Chat (' + res.status + ')');
    const { token, url } = (await res.json()) as { token: string; url: string };
    const room = new Room({ adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: { width: 320, height: 240, frameRate: 20 } } });
    this.room = room;
    const changed = () => this.onChange?.();
    room
      .on(RoomEvent.TrackSubscribed, (track, _pub, p) => {
        if (track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.style.display = 'none';
          document.body.appendChild(el);
          this.audioEls.set(p.identity, [...(this.audioEls.get(p.identity) ?? []), el]);
        }
        changed();
      })
      .on(RoomEvent.TrackUnsubscribed, (track, _pub, p) => {
        track.detach().forEach((el) => el.remove());
        this.audioEls.delete(p.identity);
        changed();
      })
      .on(RoomEvent.ParticipantConnected, changed)
      .on(RoomEvent.ParticipantDisconnected, changed)
      .on(RoomEvent.ActiveSpeakersChanged, changed)
      .on(RoomEvent.LocalTrackPublished, changed)
      .on(RoomEvent.Disconnected, changed);
    room.on(RoomEvent.AudioPlaybackStatusChanged, changed);
    await room.connect(url, token, { autoSubscribe: false });
    // Kamera und Mikro in einem Schritt anfragen (eine Freigabe statt zwei, wichtig auf dem iPhone)
    try {
      await room.localParticipant.enableCameraAndMicrophone();
    } catch (e) {
      if (e instanceof Error && e.name === 'NotAllowedError') throw e;
      await room.localParticipant.setMicrophoneEnabled(true);
      await room.localParticipant.setCameraEnabled(true).catch(() => (this.cam = false));
    }
    // Kamera klemmt manchmal beim ersten Start: einmal neu anstoßen, falls kein Bild kommt
    if (this.cam && !room.localParticipant.getTrackPublication(Track.Source.Camera)?.track) {
      await room.localParticipant.setCameraEnabled(false).catch(() => undefined);
      await room.localParticipant.setCameraEnabled(true).catch(() => (this.cam = false));
    }
    room.startAudio().catch(() => undefined);
    changed();
  }

  /** Mit den Abständen zu den anderen Spielern (gleicher Raum) aufrufen, z. B. 4× pro Sekunde. */
  update(dist: Map<string, number>) {
    const room = this.room;
    if (!room) return;
    let dirty = false;
    for (const p of room.remoteParticipants.values()) {
      const d = dist.get(p.identity);
      const was = this.near.has(p.identity);
      const now = d !== undefined && (d <= VOICE_NEAR || (was && d <= VOICE_FAR));
      if (now !== was) {
        dirty = true;
        if (now) this.near.add(p.identity);
        else this.near.delete(p.identity);
      }
      for (const pub of p.trackPublications.values()) if (pub.isSubscribed !== now) pub.setSubscribed(now);
      if (now && d !== undefined) p.setVolume(Math.max(0.25, Math.min(1, 1 - (d - 1) / (VOICE_FAR - 1))));
    }
    if (dirty) this.onChange?.();
  }

  /** Gerade mit jemandem im Gespräch (mindestens ein anderer in Hörweite). */
  get inCall() {
    return !!this.room && this.near.size > 0;
  }

  bubbles(): Bubble[] {
    const room = this.room;
    if (!room) return [];
    const speaking = new Set(room.activeSpeakers.map((p) => p.identity));
    const me = room.localParticipant;
    const own = me.getTrackPublication(Track.Source.Camera)?.track as LocalVideoTrack | undefined;
    const out: Bubble[] = [{ id: me.identity, name: 'Du', video: this.cam ? own ?? null : null, me: true, speaking: speaking.has(me.identity) }];
    for (const p of room.remoteParticipants.values() as IterableIterator<RemoteParticipant>) {
      if (!this.near.has(p.identity)) continue;
      const v = p.getTrackPublication(Track.Source.Camera);
      out.push({ id: p.identity, name: p.name || '?', video: v?.isSubscribed && !v.isMuted ? v.track ?? null : null, me: false, speaking: speaking.has(p.identity) });
    }
    return out;
  }

  async setMic(on: boolean) {
    this.mic = on;
    await this.room?.localParticipant.setMicrophoneEnabled(on);
    this.onChange?.();
  }
  async setCam(on: boolean) {
    this.cam = on;
    await this.room?.localParticipant.setCameraEnabled(on);
    this.onChange?.();
  }
  stop() {
    this.audioEls.forEach((els) => els.forEach((e) => e.remove()));
    this.audioEls.clear();
    this.near.clear();
    this.room?.disconnect();
    this.room = null;
    this.onChange?.();
  }
}
