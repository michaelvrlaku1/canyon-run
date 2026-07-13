/// <reference types="vite/client" />

export type EffectSound = 'boost' | 'scrape' | 'finish';
type GameSound = EffectSound | 'music';

const discoveredAudio = import.meta.glob('/assets/audio/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const FILE_NAMES: Record<GameSound, string> = {
  boost: 'boost.mp3',
  scrape: 'scrape.mp3',
  finish: 'finish.mp3',
  music: 'music.mp3',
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
      audio.volume = sound === 'music' ? 0.15 : sound === 'finish' ? 0.32 : 0.26;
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
