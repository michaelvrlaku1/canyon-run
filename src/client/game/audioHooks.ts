/// <reference types="vite/client" />

export type EffectSound =
  | 'boost'
  | 'scrape'
  | 'crash'
  | 'repair'
  | 'finish'
  | 'landStick'
  | 'gatePass'
  | 'forkCommit'
  | 'ice'
  | 'uiTap'
  | 'nemesisDown'
  | 'nearMiss';
type GameSound = EffectSound | 'music';

const discoveredAudio = import.meta.glob('/assets/audio/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const FILE_NAMES: Record<GameSound, string> = {
  boost: 'boost.mp3',
  scrape: 'scrape.mp3',
  crash: 'crash.mp3',
  repair: 'repair.mp3',
  finish: 'finish.mp3',
  landStick: 'land_stick.mp3',
  gatePass: 'gate_pass.mp3',
  forkCommit: 'fork_commit.mp3',
  ice: 'ice.mp3',
  uiTap: 'ui_tap.mp3',
  nemesisDown: 'nemesis_down.mp3',
  nearMiss: 'near_miss.mp3',
  music: 'music.mp3',
};

const VOLUMES: Record<GameSound, number> = {
  music: 0.15,
  uiTap: 0.18,
  ice: 0.2,
  repair: 0.22,
  forkCommit: 0.22,
  gatePass: 0.24,
  nearMiss: 0.24,
  boost: 0.26,
  scrape: 0.26,
  finish: 0.28,
  landStick: 0.28,
  nemesisDown: 0.28,
  crash: 0.3,
};

/** Optional session audio: absent or unplayable files always degrade to a silent no-op. */
export class AudioHooks {
  private readonly sounds = new Map<GameSound, HTMLAudioElement>();
  private muted = false;
  private musicStartRequested = false;

  preload(): void {
    for (const sound of Object.keys(FILE_NAMES) as GameSound[]) {
      if (this.sounds.has(sound)) continue;
      const suffix = `/assets/audio/${FILE_NAMES[sound]}`;
      const url = Object.entries(discoveredAudio).find(([path]) => path.endsWith(suffix))?.[1];
      if (!url) continue;

      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.volume = VOLUMES[sound];
      audio.loop = sound === 'music';
      audio.muted = this.muted;
      audio.addEventListener('error', () => this.sounds.delete(sound), { once: true });
      this.sounds.set(sound, audio);
      audio.load();
    }
  }

  play(sound: EffectSound): void {
    const audio = this.sounds.get(sound);
    if (!audio || this.muted) return;
    audio.currentTime = 0;
    try {
      void Promise.resolve(audio.play()).catch(() => undefined);
    } catch {
      // Optional audio must never interrupt gameplay.
    }
  }

  startMusic(): void {
    if (this.musicStartRequested) return;
    const music = this.sounds.get('music');
    if (!music) return;
    this.musicStartRequested = true;
    try {
      void Promise.resolve(music.play()).catch(() => {
        this.musicStartRequested = false;
      });
    } catch {
      this.musicStartRequested = false;
    }
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    for (const audio of this.sounds.values()) audio.muted = this.muted;
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }
}

/** One audio session shared by entry, race, debrief, mute, and instant retry. */
export const sessionAudio = new AudioHooks();
