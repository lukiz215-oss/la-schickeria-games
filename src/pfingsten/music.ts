/**
 * Marschmusik des Spielmannszugs, live im Browser erzeugt (WebAudio, keine Audiodateien):
 * Querflöte, Lyra, kleine Trommel und Pauke. Eigene, schlichte Marschmelodie.
 * Die Lautstärke regelt das Spiel nach dem Abstand zum Zug.
 */

const BPM = 116;
const EIGHTH = 60 / BPM / 2;

// Melodie in Achteln: [MIDI-Ton, Länge in Achteln]; 0 = Pause
const MELODY: [number, number][] = [
  [67, 1], [71, 1], [74, 1], [71, 1],
  [72, 1], [76, 1], [74, 1], [71, 1],
  [69, 1], [72, 1], [71, 1], [67, 1],
  [69, 2], [62, 2],
  [67, 1], [71, 1], [74, 1], [79, 1],
  [76, 1], [72, 1], [74, 1], [71, 1],
  [69, 1], [66, 1], [69, 1], [72, 1],
  [71, 2], [67, 2],
];
const LOOP = MELODY.reduce((a, [, l]) => a + l, 0); // Achtel je Durchgang

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class March {
  /** Leiser während eines Video-Gesprächs (1 = normal). */
  duckFactor = 1;
  duck(f: number) {
    if (f === this.duckFactor) return;
    this.duckFactor = f;
    this.setVolume(this.vol);
  }

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private next = 0; // Zeit des nächsten Achtels
  private step = 0; // Achtel-Zähler
  private noteAt = 0; // Achtel, an dem der nächste Melodieton beginnt
  private noteIdx = 0;
  private vol = 0;
  muted = localStorage.getItem('gildehausen.musik') === 'aus';

  /** Nach einer Berührung aufrufen: Handys geben Ton erst dann frei. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const n = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.25, this.ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
  }

  setMuted(m: boolean) {
    this.muted = m;
    localStorage.setItem('gildehausen.musik', m ? 'aus' : 'an');
    this.setVolume(this.vol);
  }

  /** 0 … 1; bei 0 ruht der Taktgeber. */
  setVolume(v: number) {
    this.vol = v;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const target = this.muted ? 0 : v * 0.55 * this.duckFactor;
    this.master.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
    if (target > 0 && !this.timer) {
      this.next = ctx.currentTime + 0.05;
      this.timer = window.setInterval(() => this.schedule(), 80);
    }
    if (target === 0 && this.timer && this.master.gain.value < 0.01) {
      clearInterval(this.timer);
      this.timer = 0;
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  private schedule() {
    const ctx = this.ctx!;
    while (this.next < ctx.currentTime + 0.3) {
      const pos = this.step % LOOP;
      if (pos === 0) {
        this.noteAt = this.step;
        this.noteIdx = 0;
      }
      if (this.step === this.noteAt) {
        const [m, len] = MELODY[this.noteIdx % MELODY.length];
        if (m) {
          this.fife(hz(m), this.next, len * EIGHTH * 0.92);
          this.lyra(hz(m + 12), this.next, len * EIGHTH);
        }
        this.noteAt += len;
        this.noteIdx++;
      }
      // Trommeln: Pauke auf 1 und 3, kleine Trommel jedes Achtel, Wirbel am Ende jeder zweiten Zeile
      if (pos % 2 === 0) this.bass(this.next, pos % 4 === 0 ? 1 : 0.6);
      this.snare(this.next, pos % 2 === 0 ? 0.9 : 0.45);
      if (pos % 8 >= 6) this.snare(this.next + EIGHTH / 2, 0.4);
      this.next += EIGHTH;
      this.step++;
    }
  }

  private fife(f: number, t: number, d: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f * 2;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.5;
    const vg = ctx.createGain();
    vg.gain.value = f * 0.012;
    vib.connect(vg).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.setValueAtTime(0.14, t + d - 0.03);
    g.gain.linearRampToValueAtTime(0, t + d);
    o.connect(g).connect(this.master!);
    o.start(t);
    vib.start(t);
    o.stop(t + d + 0.02);
    vib.stop(t + d + 0.02);
  }

  private lyra(f: number, t: number, d: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.25, d));
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + Math.max(0.25, d) + 0.02);
  }

  private snare(t: number, v: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(hp).connect(g).connect(this.master!);
    s.start(t);
    s.stop(t + 0.1);
  }

  private bass(t: number, v: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.27);
  }
}

/** Lieder, die in den Lokalen laufen (Dateien in public/musik/). */
export const ROOM_SONGS: Partial<Record<string, string[]>> = {
  brasserie: ['thunsi.mp3', 'la-schickeria-ist-schoen.mp3', 'zapfhahntherapie.mp3'],
  zelt: ['wildeshausen-unsere-heimat.mp3'],
  /** läuft, solange man vapt und kein Lokal eigene Musik hat */
  vape: ['vapinator.mp3'],
};

/** Spielt die Lieder des Raums, in dem man gerade ist, nacheinander in Schleife. */
export class RoomMusic {
  private audio: HTMLAudioElement | null = null;
  private primed = false;
  private room = '';
  private idx: Record<string, number> = {};
  private duckFactor = 1;
  muted = false;

  /** Leiser während eines Video-Gesprächs (1 = normal). */
  duck(f: number) {
    if (f === this.duckFactor) return;
    this.duckFactor = f;
    if (this.audio) this.audio.volume = 0.7 * f;
  }

  private el() {
    if (!this.audio) {
      const a = new Audio();
      a.preload = 'auto';
      a.addEventListener('ended', () => {
        const list = ROOM_SONGS[this.room];
        if (!list) return;
        this.idx[this.room] = ((this.idx[this.room] ?? 0) + 1) % list.length;
        this.load(a);
        a.play().catch(() => undefined);
      });
      this.audio = a;
    }
    return this.audio;
  }

  private load(a: HTMLAudioElement) {
    const list = ROOM_SONGS[this.room];
    if (!list) return;
    a.src = `${import.meta.env.BASE_URL}musik/${list[(this.idx[this.room] ?? 0) % list.length]}`;
  }

  /** Nach einer Berührung aufrufen: Handys geben Ton erst dann frei. */
  unlock() {
    if (this.primed) return;
    this.primed = true;
    const a = this.el();
    if (ROOM_SONGS[this.room] && !this.muted) return void a.play().catch(() => undefined);
    // leeres Abspielen, damit spätere play()-Aufrufe ohne Berührung erlaubt sind
    a.src = `${import.meta.env.BASE_URL}musik/${ROOM_SONGS.brasserie![0]}`;
    a.muted = true;
    a.play()
      .then(() => {
        if (!ROOM_SONGS[this.room] || this.muted) a.pause();
        a.muted = false;
      })
      .catch(() => {
        this.primed = false;
        a.muted = false;
      });
  }

  /** Raum, in dem der Spieler gerade ist; vapt er, läuft außerhalb der Lokale mit Musik der Vapinator. */
  set(map: string, muted: boolean, vaping = false) {
    const room = map !== 'vape' && ROOM_SONGS[map] ? map : vaping ? 'vape' : map;
    if (room === this.room && muted === this.muted) return;
    const changed = room !== this.room;
    this.room = room;
    this.muted = muted;
    const a = this.el();
    if (ROOM_SONGS[room] && !muted) {
      if (changed || !a.src.includes('/musik/')) this.load(a);
      a.volume = 0.7 * this.duckFactor;
      a.play().catch(() => undefined);
    } else a.pause();
  }

  stop() {
    this.audio?.pause();
    this.audio = null;
  }
}
