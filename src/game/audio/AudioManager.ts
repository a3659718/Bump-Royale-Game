/**
 * Procedural sound effects and music using the Web Audio API – no audio files,
 * no third-party URLs. The AudioContext is created lazily and only resumed after
 * a user gesture (browser autoplay rules).
 */
export type Sfx =
  | 'click'
  | 'countdown'
  | 'go'
  | 'dash'
  | 'bump'
  | 'pickup'
  | 'skill'
  | 'eliminated'
  | 'victory'
  | 'defeat'
  | 'warning'
  | 'bomb';

export type MusicTheme = 'menu' | 'meadow' | 'wind' | 'lava' | 'space' | 'sky';

type Ctx = AudioContext;

export class AudioManager {
  private ctx: Ctx | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;
  private theme: MusicTheme | null = null;
  private lastPlayed = new Map<Sfx, number>();
  sfxVolume = 0.8;
  musicVolume = 0.45;
  muted = false;

  get available(): boolean {
    return typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);
  }

  /** Must be called from a user gesture handler. */
  unlock(): void {
    if (!this.available) return;
    if (!this.ctx) {
      const AC: typeof AudioContext =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(sfx: number, music: number, muted: boolean): void {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfxGain || !this.musicGain) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.9, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.35, t, 0.05);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    when = 0,
    slideTo?: number,
    dest?: AudioNode | null,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest ?? this.sfxGain!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol: number, filterFreq: number, when = 0, q = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(filterFreq, t0);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain!);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  play(name: Sfx, intensity = 1): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    // Rate-limit identical sounds (8 bots bumping at once would be noise).
    const now = this.ctx.currentTime;
    const last = this.lastPlayed.get(name) ?? -1;
    const minGap = name === 'bump' ? 0.05 : 0.03;
    if (now - last < minGap) return;
    this.lastPlayed.set(name, now);
    const k = Math.min(1.5, Math.max(0.3, intensity));
    switch (name) {
      case 'click':
        this.tone(660, 0.06, 'triangle', 0.25);
        break;
      case 'countdown':
        this.tone(523, 0.18, 'square', 0.18);
        break;
      case 'go':
        this.tone(784, 0.12, 'square', 0.2);
        this.tone(1046, 0.3, 'square', 0.2, 0.1);
        break;
      case 'dash':
        this.noise(0.18, 0.35, 1800, 0, 0.8);
        this.tone(300, 0.15, 'sawtooth', 0.06, 0, 700);
        break;
      case 'bump':
        this.tone(140 + 60 * k, 0.16, 'sine', 0.45 * k, 0, 60);
        this.noise(0.08, 0.25 * k, 900);
        break;
      case 'pickup':
        this.tone(660, 0.08, 'triangle', 0.25);
        this.tone(880, 0.08, 'triangle', 0.25, 0.07);
        this.tone(1320, 0.14, 'triangle', 0.22, 0.14);
        break;
      case 'skill':
        this.tone(400, 0.25, 'triangle', 0.25, 0, 900);
        this.tone(600, 0.2, 'sine', 0.12, 0.05, 1200);
        break;
      case 'eliminated':
        this.tone(600, 0.5, 'triangle', 0.28, 0, 120);
        this.noise(0.3, 0.15, 500, 0.15);
        break;
      case 'warning':
        this.tone(880, 0.1, 'square', 0.1);
        this.tone(880, 0.1, 'square', 0.1, 0.18);
        break;
      case 'bomb':
        this.noise(0.5, 0.6, 300, 0, 0.5);
        this.tone(90, 0.4, 'sine', 0.5, 0, 40);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.25, i * 0.12));
        this.tone(1318, 0.6, 'triangle', 0.22, 0.5);
        break;
      case 'defeat':
        [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.2, i * 0.18));
        break;
    }
  }

  // ------------------------------------------------------------ music

  private static readonly SCALES: Record<
    MusicTheme,
    { root: number; notes: number[]; tempo: number; wave: OscillatorType }
  > = {
    menu: { root: 262, notes: [0, 4, 7, 9, 7, 4, 2, 4], tempo: 0.22, wave: 'triangle' },
    meadow: { root: 294, notes: [0, 2, 4, 7, 9, 7, 4, 2], tempo: 0.18, wave: 'triangle' },
    wind: { root: 330, notes: [0, 3, 7, 10, 7, 3, 5, 3], tempo: 0.2, wave: 'sine' },
    lava: { root: 196, notes: [0, 3, 5, 6, 7, 6, 5, 3], tempo: 0.16, wave: 'square' },
    space: { root: 220, notes: [0, 7, 12, 7, 3, 10, 5, 10], tempo: 0.2, wave: 'sine' },
    sky: { root: 349, notes: [0, 4, 7, 11, 9, 7, 4, 2], tempo: 0.19, wave: 'triangle' },
  };

  startMusic(theme: MusicTheme): void {
    if (!this.ctx) return;
    if (this.theme === theme && this.musicTimer) return;
    this.stopMusic();
    this.theme = theme;
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    // Lookahead scheduler: a coarse timer schedules precise Web Audio notes ahead of time.
    this.musicTimer = setInterval(() => this.scheduleMusic(), 50);
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.theme) return;
    const sc = AudioManager.SCALES[this.theme];
    while (this.nextNoteTime < ctx.currentTime + 0.2) {
      const i = this.musicStep % sc.notes.length;
      const semis = sc.notes[i] as number;
      const f = sc.root * 2 ** (semis / 12);
      const when = this.nextNoteTime - ctx.currentTime;
      this.tone(f, sc.tempo * 0.9, sc.wave, 0.12, when, undefined, this.musicGain);
      if (this.musicStep % 4 === 0)
        this.tone(sc.root / 2, sc.tempo * 3.5, 'sine', 0.2, when, undefined, this.musicGain);
      this.nextNoteTime += sc.tempo;
      this.musicStep++;
    }
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.theme = null;
  }

  dispose(): void {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}

export const audio = new AudioManager();
