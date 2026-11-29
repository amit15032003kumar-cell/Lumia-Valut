// Pure Web Audio API Sound Effects & Multi-Track Peaceful Background Music Engine
// Zero external audio dependencies — includes Japanese Zen Koto, Sakura Pentatonic,
// Moonlit Temple Bowls, Midnight Felt Piano, and Lumina Ambient Drift.

type AudioContextCtor = typeof AudioContext;

export type MusicTrackId =
  | 'kyoto-peace'
  | 'sakura-melody'
  | 'temple-moon'
  | 'midnight-piano'
  | 'lumina-drift';

export interface MusicTrackInfo {
  id: MusicTrackId;
  name: string;
  subtitle: string;
}

export const MUSIC_TRACKS: MusicTrackInfo[] = [
  { id: 'kyoto-peace', name: 'Kyoto Zen', subtitle: 'Japanese Peace · Koto & Flute' },
  { id: 'sakura-melody', name: 'Sakura Breeze', subtitle: 'Japanese Melody · Pentatonic' },
  { id: 'temple-moon', name: 'Moonlit Temple', subtitle: 'Zen Singing Bowl & Chimes' },
  { id: 'midnight-piano', name: 'Midnight Piano', subtitle: 'Calm Felt Piano Melody' },
  { id: 'lumina-drift', name: 'Lumina Drift', subtitle: 'Warm Ambient Synth Pad' },
];

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext ||
    null
  );
}

// 1. Kyoto Zen — Japanese Hirajoshi & In-Sen Pentatonic (D, Eb/E, F/G, A, Bb/C)
const KYOTO_DRONES = [146.83, 110.0, 130.81, 146.83]; // D3, A2, C3, D3
const KYOTO_KOTO_PHRASE = [
  293.66, // D4
  329.63, // E4
  349.23, // F4
  440.0, // A4
  466.16, // Bb4
  587.33, // D5
  440.0, // A4
  349.23, // F4
  329.63, // E4
  293.66, // D4
  440.0, // A4
  587.33, // D5
  659.25, // E5
  698.46, // F5
  587.33, // D5
  440.0, // A4
];
const KYOTO_FLUTE_NOTES = [587.33, 440.0, 698.46, 587.33, 466.16, 440.0]; // D5 A4 F5 D5 Bb4 A4

// 2. Sakura Breeze — Japanese Yo Pentatonic (G, A, B, D, E) — bright nostalgic peace
const SAKURA_CHORDS: { root: number; notes: number[] }[] = [
  { root: 98.0, notes: [196.0, 246.94, 293.66, 329.63] }, // G6
  { root: 82.41, notes: [164.81, 246.94, 293.66, 392.0] }, // Em7
  { root: 130.81, notes: [261.63, 293.66, 329.63, 392.0] }, // Cadd9
  { root: 146.83, notes: [220.0, 293.66, 329.63, 392.0] }, // D6sus4
];
const SAKURA_MELODY = [
  392.0, 440.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0,
  392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 392.0,
];

// 3. Moonlit Temple — Miyako-bushi Zen Scale (E, F, A, B, C, E)
const TEMPLE_BOWLS = [
  { fundamental: 164.81, fifth: 246.94 }, // E3 + B3
  { fundamental: 146.83, fifth: 220.0 }, // D3 + A3
  { fundamental: 130.81, fifth: 196.0 }, // C3 + G3
  { fundamental: 110.0, fifth: 164.81 }, // A2 + E3
];
const TEMPLE_CHIMES = [659.25, 698.46, 880.0, 987.77, 1046.5, 1318.51, 987.77, 880.0];

// 4. Midnight Piano — Soft Felt Piano (Em9 -> Cmaj7 -> Gmaj9 -> D6add9)
const PIANO_CHORDS: { root: number; notes: number[]; melody: number[] }[] = [
  { root: 82.41, notes: [196.0, 246.94, 293.66, 369.99], melody: [587.33, 659.25, 739.99, 493.88] },
  { root: 130.81, notes: [196.0, 246.94, 329.63, 392.0], melody: [659.25, 587.33, 493.88, 523.25] },
  { root: 98.0, notes: [196.0, 246.94, 293.66, 369.99], melody: [587.33, 739.99, 783.99, 659.25] },
  { root: 146.83, notes: [220.0, 246.94, 329.63, 369.99], melody: [587.33, 493.88, 440.0, 587.33] },
];

// 5. Lumina Drift — Lush cinematic ambient chord progression (Cmaj9 -> Am9 -> Fmaj9 -> G6sus4)
const AMBIENT_CHORDS: { root: number; notes: number[]; arp: number[] }[] = [
  {
    root: 130.81,
    notes: [261.63, 329.63, 392.0, 493.88, 587.33],
    arp: [523.25, 659.25, 783.99, 987.77, 1174.66],
  },
  {
    root: 110.0,
    notes: [220.0, 261.63, 329.63, 392.0, 493.88],
    arp: [440.0, 523.25, 659.25, 783.99, 987.77],
  },
  {
    root: 87.31,
    notes: [174.61, 220.0, 261.63, 329.63, 392.0],
    arp: [349.23, 440.0, 523.25, 659.25, 783.99],
  },
  {
    root: 98.0,
    notes: [196.0, 261.63, 293.66, 329.63, 392.0],
    arp: [392.0, 523.25, 587.33, 659.25, 783.99],
  },
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private melodyTimer: number | null = null;
  private accentTimer: number | null = null;
  private chordIndex = 0;
  private melodyStep = 0;
  private accentStep = 0;
  private isMusicRunning = false;
  private sfxEnabled = true;
  private currentTrack: MusicTrackId = 'kyoto-peace';

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      this.ctx = ctx;

      // Dedicated SFX bus
      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.55;
      sfxGain.connect(ctx.destination);
      this.sfxBus = sfxGain;

      // Dedicated Music bus with warm lowpass filter & dreamy stereo echo
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0001;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1450;
      filter.Q.value = 0.75;

      // Gentle slow LFO breathing filter
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      lfoGain.gain.value = 280;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      // Atmospheric echo delay line for koto/chimes/melody resonance
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.44;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.36;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.3;

      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(delayWet);
      delayWet.connect(musicGain);

      filter.connect(musicGain);
      musicGain.connect(ctx.destination);

      // Soft pink-ish breath buffer for bamboo shakuhachi flute whisper
      const bufferSize = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        output[i] = (b0 + b1 + b2) * 0.35;
      }
      this.noiseBuffer = buffer;

      this.musicBus = musicGain;
      this.musicFilter = filter;
      this.delayNode = delay;

      return ctx;
    } catch {
      return null;
    }
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public getTrack(): MusicTrackId {
    return this.currentTrack;
  }

  public setTrack(trackId: MusicTrackId): void {
    if (this.currentTrack === trackId) return;
    this.currentTrack = trackId;
    this.chordIndex = 0;
    this.melodyStep = 0;
    this.accentStep = 0;

    if (this.isMusicRunning) {
      this.clearMusicTimers();
      this.scheduleCurrentTrack();
    }
  }

  public isAudioUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  private clearMusicTimers(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.melodyTimer !== null) {
      window.clearInterval(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.accentTimer !== null) {
      window.clearInterval(this.accentTimer);
      this.accentTimer = null;
    }
  }

  // --- Multi-Track Peaceful Background Music ---

  public async startMusic(trackId?: MusicTrackId): Promise<boolean> {
    if (trackId) {
      this.currentTrack = trackId;
    }
    const unlocked = await this.unlock();
    if (!unlocked || !this.ctx || !this.musicBus) {
      return false;
    }

    const now = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setValueAtTime(Math.max(this.musicBus.gain.value, 0.0001), now);
    this.musicBus.gain.linearRampToValueAtTime(0.24, now + 1.2);

    if (this.isMusicRunning) {
      if (trackId) {
        this.clearMusicTimers();
        this.chordIndex = 0;
        this.melodyStep = 0;
        this.accentStep = 0;
        this.scheduleCurrentTrack();
      }
      return true;
    }

    this.isMusicRunning = true;
    this.scheduleCurrentTrack();
    return true;
  }

  public stopMusic(): void {
    this.isMusicRunning = false;
    this.clearMusicTimers();
    if (this.ctx && this.musicBus) {
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setValueAtTime(Math.max(this.musicBus.gain.value, 0.0001), now);
      this.musicBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    }
  }

  private scheduleCurrentTrack(): void {
    switch (this.currentTrack) {
      case 'kyoto-peace':
        this.triggerKyotoDrone();
        this.triggerKyotoKoto();
        this.musicTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerKyotoDrone();
        }, 6200);
        this.melodyTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerKyotoKoto();
        }, 1050);
        this.accentTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerShakuhachiFlute();
        }, 4400);
        break;

      case 'sakura-melody':
        this.triggerSakuraPad();
        this.triggerSakuraBell();
        this.musicTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerSakuraPad();
        }, 4800);
        this.melodyTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerSakuraBell();
        }, 900);
        break;

      case 'temple-moon':
        this.triggerTempleBowl();
        this.triggerTempleChime();
        this.musicTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerTempleBowl();
        }, 7200);
        this.melodyTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerTempleChime();
        }, 1900);
        break;

      case 'midnight-piano':
        this.triggerPianoChord();
        this.triggerPianoLead();
        this.musicTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerPianoChord();
        }, 4600);
        this.melodyTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerPianoLead();
        }, 1150);
        break;

      case 'lumina-drift':
      default:
        this.triggerPadChord();
        this.triggerArpNote();
        this.musicTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerPadChord();
        }, 5200);
        this.melodyTimer = window.setInterval(() => {
          if (!document.hidden && this.isMusicRunning) this.triggerArpNote();
        }, 1300);
        break;
    }
  }

  // --- Track 1: Kyoto Zen (Japanese Koto + Shakuhachi Bamboo Flute) ---

  private triggerKyotoDrone(): void {
    if (!this.ctx || !this.musicFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const root = KYOTO_DRONES[this.chordIndex % KYOTO_DRONES.length];
    this.chordIndex = (this.chordIndex + 1) % KYOTO_DRONES.length;

    // Warm resonant low bamboo fifth drone
    [root, root * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx === 0 ? 0 : 2.5, now);

      const peak = idx === 0 ? 0.1 : 0.045;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 2.0);
      gain.gain.linearRampToValueAtTime(peak * 0.7, now + 5.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 7.2);

      osc.connect(gain);
      gain.connect(this.musicFilter!);
      osc.start(now);
      osc.stop(now + 7.3);
    });
  }

  private triggerKyotoKoto(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    // Peaceful breathing rests (ma — Japanese negative space)
    if (this.melodyStep % 5 === 4) {
      this.melodyStep++;
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = KYOTO_KOTO_PHRASE[this.melodyStep % KYOTO_KOTO_PHRASE.length];
    this.melodyStep++;

    // Plucked koto string: crisp attack + woody body + shimmering 2nd harmonic
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    // Subtle Japanese string pitch bend (oshide) on expressive notes
    if (this.melodyStep % 4 === 0) {
      osc.frequency.setValueAtTime(freq * 0.985, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.14);
    }

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, now);
    harmGain.gain.value = 0.22;

    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(freq * 4.5, now);
    bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), now + 1.4);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.082, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.018, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

    osc.connect(bodyFilter);
    harmonic.connect(harmGain);
    harmGain.connect(bodyFilter);
    bodyFilter.connect(gain);
    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 2.4);
    harmonic.stop(now + 2.4);
  }

  private triggerShakuhachiFlute(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = KYOTO_FLUTE_NOTES[this.accentStep % KYOTO_FLUTE_NOTES.length];
    this.accentStep++;

    // Pure breathy bamboo flute tone with gentle vibrato
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.99, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.35);

    vib.type = 'sine';
    vib.frequency.value = 4.4;
    vibGain.gain.value = 3.2;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.95);
    gain.gain.linearRampToValueAtTime(0.032, now + 2.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);

    // Whisper-soft bamboo air breath layer
    if (this.noiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2;
      bp.Q.value = 4.5;
      const breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.0001, now);
      breathGain.gain.linearRampToValueAtTime(0.014, now + 0.85);
      breathGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);

      breath.connect(bp);
      bp.connect(breathGain);
      breathGain.connect(this.musicFilter);
      breath.start(now);
      breath.stop(now + 3.2);
    }

    osc.start(now);
    vib.start(now);
    osc.stop(now + 3.5);
    vib.stop(now + 3.5);
  }

  // --- Track 2: Sakura Breeze (Japanese Yo Pentatonic Melody) ---

  private triggerSakuraPad(): void {
    if (!this.ctx || !this.musicFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = SAKURA_CHORDS[this.chordIndex % SAKURA_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % SAKURA_CHORDS.length;

    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(chord.root, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.11, now + 1.1);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.4);
    bass.connect(bassGain);
    bassGain.connect(this.musicFilter);
    bass.start(now);
    bass.stop(now + 5.5);

    chord.notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.032, now + idx * 0.08 + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);

      osc.connect(gain);
      gain.connect(this.musicFilter!);
      osc.start(now + idx * 0.08);
      osc.stop(now + 5.3);
    });
  }

  private triggerSakuraBell(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    if (this.melodyStep % 6 === 5) {
      this.melodyStep++;
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = SAKURA_MELODY[this.melodyStep % SAKURA_MELODY.length];
    this.melodyStep++;

    const osc = ctx.createOscillator();
    const bell = ctx.createOscillator();
    const gain = ctx.createGain();
    const bellGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    bell.type = 'sine';
    bell.frequency.setValueAtTime(freq * 3, now);
    bellGain.gain.value = 0.08;

    bell.connect(bellGain);
    bellGain.connect(gain);
    osc.connect(gain);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.062, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);
    osc.start(now);
    bell.start(now);
    osc.stop(now + 2.3);
    bell.stop(now + 2.3);
  }

  // --- Track 3: Moonlit Temple (Zen Singing Bowls & Wind Chimes) ---

  private triggerTempleBowl(): void {
    if (!this.ctx || !this.musicFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bowl = TEMPLE_BOWLS[this.chordIndex % TEMPLE_BOWLS.length];
    this.chordIndex = (this.chordIndex + 1) % TEMPLE_BOWLS.length;

    // Dual detuned singing bowl partials creating gentle meditative beating
    [
      { freq: bowl.fundamental, detune: -3, amp: 0.075 },
      { freq: bowl.fundamental, detune: 3, amp: 0.068 },
      { freq: bowl.fifth, detune: 0, amp: 0.036 },
      { freq: bowl.fundamental * 2.756, detune: 0, amp: 0.014 },
    ].forEach((p) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      osc.detune.setValueAtTime(p.detune, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 1.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 8.0);

      osc.connect(gain);
      gain.connect(this.musicFilter!);
      osc.start(now);
      osc.stop(now + 8.1);
    });
  }

  private triggerTempleChime(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    if (this.melodyStep % 3 === 2) {
      this.melodyStep++;
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = TEMPLE_CHIMES[this.melodyStep % TEMPLE_CHIMES.length];
    this.melodyStep++;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);
    osc.start(now);
    osc.stop(now + 3.3);
  }

  // --- Track 4: Midnight Felt Piano ---

  private triggerPianoChord(): void {
    if (!this.ctx || !this.musicFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = PIANO_CHORDS[this.chordIndex % PIANO_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % PIANO_CHORDS.length;

    const allNotes = [chord.root, ...chord.notes];
    allNotes.forEach((freq, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const peak = idx === 0 ? 0.095 : 0.036;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(peak * 0.4, start + 1.4);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 4.9);

      osc.connect(gain);
      gain.connect(this.musicFilter!);
      osc.start(start);
      osc.stop(start + 5.0);
    });
  }

  private triggerPianoLead(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    if (this.melodyStep % 4 === 3) {
      this.melodyStep++;
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const activeChord =
      PIANO_CHORDS[(this.chordIndex + PIANO_CHORDS.length - 1) % PIANO_CHORDS.length];
    const freq = activeChord.melody[this.melodyStep % activeChord.melody.length];
    this.melodyStep++;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);
    osc.start(now);
    osc.stop(now + 2.5);
  }

  // --- Track 5: Lumina Drift (Warm Ambient Synth Pad) ---

  private triggerPadChord(): void {
    if (!this.ctx || !this.musicFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = AMBIENT_CHORDS[this.chordIndex % AMBIENT_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORDS.length;

    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(chord.root, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.14, now + 1.5);
    bassGain.gain.linearRampToValueAtTime(0.09, now + 4.2);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 6.2);
    bassOsc.connect(bassGain);
    bassGain.connect(this.musicFilter);
    bassOsc.start(now);
    bassOsc.stop(now + 6.3);

    chord.notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const peak = 0.048 / Math.sqrt(chord.notes.length);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 1.6 + idx * 0.12);
      gain.gain.linearRampToValueAtTime(peak * 0.72, now + 4.4);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);

      osc.connect(gain);
      gain.connect(this.musicFilter!);
      osc.start(now);
      osc.stop(now + 6.5);
    });
  }

  private triggerArpNote(): void {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    if (this.melodyStep % 4 === 3) {
      this.melodyStep++;
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const activeChord =
      AMBIENT_CHORDS[(this.chordIndex + AMBIENT_CHORDS.length - 1) % AMBIENT_CHORDS.length];
    const pattern = [0, 2, 4, 1, 3, 2, 4, 0];
    const noteFreq =
      activeChord.arp[pattern[this.melodyStep % pattern.length] % activeChord.arp.length];
    this.melodyStep++;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(noteFreq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(noteFreq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.12;
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    osc.connect(gain);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    gain.connect(this.musicFilter);
    gain.connect(this.delayNode);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 2.2);
    overtone.stop(now + 2.2);
  }

  // --- Tactile UI Sound Effects ---

  public playClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.048);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playHoverTick(): void {
    if (!this.sfxEnabled || !this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.025);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playTabSwitch(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const freqs = [523.25, 659.25];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.032;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  public playThemeToggle(toLight: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    if (toLight) {
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.13);
    } else {
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.14);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playLogoChime(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const gain = ctx.createGain();
      const shimmerGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, start);
      shimmerGain.gain.value = 0.14;

      shimmer.connect(shimmerGain);
      shimmerGain.connect(gain);
      osc.connect(gain);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      gain.connect(this.sfxBus!);
      if (this.delayNode) {
        gain.connect(this.delayNode);
      }

      osc.start(start);
      shimmer.start(start);
      osc.stop(start + 0.45);
      shimmer.stop(start + 0.45);
    });
  }

  public playUploadOpen(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }
}

export const soundEngine = new SoundEngine();
