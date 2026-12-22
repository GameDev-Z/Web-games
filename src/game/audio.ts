// ─────────────────────────────────────────────────────────────────────────────
//  СУМРАК — процедурный звук и музыка на Web Audio API (без внешних файлов)
// ─────────────────────────────────────────────────────────────────────────────

export type MusicTrack = 'none' | 'menu' | 'battle' | 'boss';

interface TrackDef {
  bpm: number;
  /** Аккорды по одному на такт (MIDI-ноты) */
  chords: number[][];
  /** Нота баса для каждого такта */
  bassRoots: number[];
  /** Паттерн баса: 16 шагов, -1 = пауза, иначе смещение в полутонах от корня */
  bassPattern: number[];
  /** Паттерн арпеджио: 16 шагов, -1 = пауза, иначе индекс ноты в аккорде */
  arpPattern: number[];
  /** Мелодия: [шаг в такте (0..63), MIDI-нота, длительность в шагах] */
  melody: Array<[number, number, number]>;
  bassType: OscillatorType;
  arpType: OscillatorType;
  bassGain: number;
  arpGain: number;
  padGain: number;
  drums: 'none' | 'soft' | 'battle' | 'boss';
  arpOctave: number;
}

const TRACKS: Record<Exclude<MusicTrack, 'none'>, TrackDef> = {
  menu: {
    bpm: 74,
    chords: [
      [62, 65, 69], // Dm
      [58, 62, 65], // Bb
      [55, 58, 62], // Gm
      [57, 61, 64], // A
    ],
    bassRoots: [38, 34, 31, 33],
    bassPattern: [0, -1, -1, -1, -1, -1, 7, -1, -1, -1, -1, -1, 0, -1, -1, -1],
    arpPattern: [0, -1, 1, -1, 2, -1, 1, -1, 0, -1, 2, -1, 1, -1, 2, -1],
    melody: [
      [4, 74, 6],
      [20, 77, 4],
      [28, 76, 4],
      [36, 74, 8],
      [52, 72, 4],
      [68, 77, 6],
      [84, 81, 6],
      [96, 79, 8],
      [116, 76, 6],
      [132, 72, 8],
      [148, 69, 6],
      [160, 73, 10],
      [180, 76, 6],
      [196, 69, 8],
    ],
    bassType: 'sine',
    arpType: 'triangle',
    bassGain: 0.09,
    arpGain: 0.045,
    padGain: 0.03,
    drums: 'none',
    arpOctave: 12,
  },
  battle: {
    bpm: 112,
    chords: [
      [62, 65, 69], // Dm
      [58, 62, 65], // Bb
      [60, 64, 67], // C
      [57, 61, 64], // A
    ],
    bassRoots: [38, 34, 36, 33],
    bassPattern: [0, -1, 0, 12, -1, 0, 7, -1, 0, -1, 0, 12, -1, 0, 7, 12],
    arpPattern: [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 2, 0, 1, 2],
    melody: [
      [0, 74, 3],
      [6, 77, 2],
      [8, 81, 4],
      [16, 79, 2],
      [20, 77, 2],
      [24, 74, 4],
      [32, 72, 2],
      [36, 76, 2],
      [40, 79, 4],
      [48, 77, 3],
      [54, 76, 2],
      [56, 73, 4],
      [64, 74, 3],
      [70, 77, 2],
      [72, 81, 4],
      [80, 84, 2],
      [84, 81, 2],
      [88, 77, 4],
      [96, 79, 2],
      [100, 76, 2],
      [104, 72, 4],
      [112, 76, 2],
      [116, 74, 2],
      [120, 73, 4],
      [128, 74, 3],
      [134, 77, 2],
      [136, 81, 4],
      [144, 79, 2],
      [148, 77, 2],
      [152, 74, 4],
      [160, 72, 2],
      [164, 76, 2],
      [168, 79, 4],
      [176, 77, 2],
      [180, 76, 2],
      [184, 73, 4],
      [192, 74, 6],
      [200, 69, 6],
      [208, 73, 6],
      [216, 76, 6],
      [224, 81, 6],
      [232, 77, 6],
      [240, 74, 8],
      [252, 73, 8],
    ],
    bassType: 'triangle',
    arpType: 'triangle',
    bassGain: 0.1,
    arpGain: 0.04,
    padGain: 0.022,
    drums: 'battle',
    arpOctave: 12,
  },
  boss: {
    bpm: 128,
    chords: [
      [62, 65, 69], // Dm
      [58, 62, 65], // Bb
      [55, 58, 62], // Gm
      [57, 61, 64], // A
    ],
    bassRoots: [38, 34, 31, 33],
    bassPattern: [0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 7, 0, 10, 12],
    arpPattern: [2, 1, 0, 1, 2, 1, 0, 2, 2, 1, 0, 1, 2, 1, 2, 1],
    melody: [
      [0, 86, 4],
      [8, 84, 2],
      [12, 81, 4],
      [24, 77, 4],
      [32, 82, 4],
      [40, 81, 2],
      [44, 77, 4],
      [56, 74, 4],
      [64, 79, 4],
      [72, 82, 2],
      [76, 86, 4],
      [88, 84, 4],
      [96, 85, 4],
      [104, 81, 2],
      [108, 76, 4],
      [120, 73, 4],
      [128, 86, 6],
      [140, 88, 4],
      [148, 86, 4],
      [160, 82, 4],
      [168, 81, 2],
      [172, 77, 4],
      [184, 74, 4],
      [192, 79, 4],
      [200, 82, 2],
      [204, 86, 4],
      [216, 84, 4],
      [224, 85, 4],
      [232, 88, 2],
      [236, 86, 4],
      [248, 81, 4],
    ],
    bassType: 'sawtooth',
    arpType: 'square',
    bassGain: 0.075,
    arpGain: 0.028,
    padGain: 0.024,
    drums: 'boss',
    arpOctave: 12,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Лёгкий синтезатор: SFX + процедурная фоновая музыка.
 * Контекст создаётся только после жеста пользователя (unlock).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private track: MusicTrack = 'none';
  private lastPlayed: Record<string, number> = {};
  private unlocked = false;

  sfxEnabled = true;
  musicEnabled = true;
  private ducked = false;

  constructor() {
    // Контекст отложен до первого жеста
  }

  /** Вызывается при первом клике/нажатии. */
  unlock(): void {
    // В headless-автоматизации (navigator.webdriver) инициализация аудиоустройства
    // в Edge может блокировать главный поток на ~0.5–1 с и ломать тайминги e2e.
    // Для живых игроков звук работает как обычно; ?audio=1 позволяет включить его и в тестах.
    if (typeof navigator !== 'undefined' && navigator.webdriver && !window.location.search.includes('audio=1')) {
      return;
    }
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 1 : 0;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 1 : 0;
      this.sfxGain.connect(this.master);
      // Буфер белого шума
      const len = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
      this.unlocked = true;
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.track !== 'none') {
        this.startScheduler();
      }
    } catch {
      // Аудио не критично для игры
    }
  }

  setSfxEnabled(on: boolean): void {
    this.sfxEnabled = on;
    if (this.sfxGain && this.ctx) this.sfxGain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  setDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.musicGain && this.ctx && this.musicEnabled) {
      this.musicGain.gain.setTargetAtTime(ducked ? 0.35 : 1, this.ctx.currentTime, 0.15);
    }
  }

  playMusic(track: MusicTrack): void {
    if (this.track === track) return;
    this.track = track;
    this.currentStep = 0;
    if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.08;
    if (track === 'none') {
      this.stopScheduler();
    } else if (this.unlocked) {
      this.startScheduler();
    }
  }

  get currentTrack(): MusicTrack {
    return this.track;
  }

  stopMusic(): void {
    this.playMusic('none');
  }

  private startScheduler(): void {
    this.stopScheduler();
    if (!this.ctx || this.track === 'none') return;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(() => this.schedulerTick(), 30);
  }

  private stopScheduler(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.musicGain || this.track === 'none') return;
    const def = TRACKS[this.track];
    const stepDur = 60 / def.bpm / 4; // 16-е доли
    // Планируем чуть вперёд
    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.scheduleStep(def, this.currentStep, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.currentStep++;
    }
  }

  private scheduleStep(def: TrackDef, step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(step / 16) % def.chords.length;
    const s = step % 16;
    const globalStep = step % 64;
    const chord = def.chords[bar];

    // Пад в начале такта
    if (s === 0 && def.padGain > 0) {
      for (const note of chord) {
        this.tone(midiToFreq(note), time, stepDur * 16, 'sine', def.padGain, this.musicGain, undefined, 0.35);
      }
    }
    // Бас
    const bassOffset = def.bassPattern[s];
    if (bassOffset >= 0) {
      const midi = def.bassRoots[bar] + bassOffset;
      this.tone(midiToFreq(midi), time, stepDur * (def.drums === 'none' ? 5 : 1.6), def.bassType, def.bassGain, this.musicGain, undefined, 0.02, 400);
    }
    // Арпеджио
    const arpIdx = def.arpPattern[s];
    if (arpIdx >= 0) {
      const midi = chord[arpIdx % chord.length] + def.arpOctave;
      this.tone(midiToFreq(midi), time, stepDur * 1.3, def.arpType, def.arpGain, this.musicGain, undefined, 0.01);
    }
    // Мелодия (по шагам внутри 64-шагового цикла)
    for (const [mStep, midi, len] of def.melody) {
      if (mStep === globalStep) {
        this.tone(midiToFreq(midi), time, stepDur * len, def.arpType === 'square' ? 'triangle' : 'triangle', 0.055, this.musicGain, undefined, 0.02);
        this.tone(midiToFreq(midi - 12), time, stepDur * len, 'sine', 0.025, this.musicGain, undefined, 0.02);
      }
    }
    // Барабаны
    if (def.drums === 'soft') {
      if (s % 4 === 2) this.noise(time, 0.04, 0.02, 6000, 'highpass', this.musicGain);
    } else if (def.drums === 'battle') {
      if (s === 0 || s === 8 || s === 10) this.kick(time, 0.07, this.musicGain!);
      if (s === 4 || s === 12) this.noise(time, 0.09, 0.045, 1800, 'bandpass', this.musicGain);
      if (s % 2 === 0) this.noise(time, 0.025, 0.018, 7500, 'highpass', this.musicGain);
    } else if (def.drums === 'boss') {
      if (s === 0 || s === 3 || s === 8 || s === 11) this.kick(time, 0.095, this.musicGain);
      if (s === 4 || s === 12) this.noise(time, 0.11, 0.065, 1600, 'bandpass', this.musicGain);
      if (s % 2 === 0) this.noise(time, 0.03, 0.028, 8000, 'highpass', this.musicGain);
    }
  }

  // ── Примитивы синтеза ──────────────────────────────────────────────────────

  private tone(
    freq: number,
    start: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    dest: AudioNode,
    slideTo?: number,
    attack = 0.01,
    lowpass?: number,
  ): void {
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
      }
      const g = this.ctx.createGain();
      const a = Math.min(attack, dur * 0.4);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + a);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      if (lowpass) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(lowpass, start);
        osc.connect(filter);
        filter.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    } catch {
      // ignore
    }
  }

  private noise(start: number, dur: number, gain: number, freq: number, filterType: BiquadFilterType, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, start);
      if (filterType === 'bandpass') filter.Q.value = 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start(start);
      src.stop(start + dur + 0.03);
    } catch {
      // ignore
    }
  }

  private kick(start: number, gain: number, dest: AudioNode): void {
    if (!this.ctx) return;
    this.tone(150, start, 0.16, 'sine', gain, dest, 42, 0.004);
  }

  // ── Звуковые эффекты ───────────────────────────────────────────────────────

  private throttled(name: string, minInterval: number): boolean {
    const now = performance.now();
    const last = this.lastPlayed[name] ?? -9999;
    if (now - last < minInterval) return true;
    this.lastPlayed[name] = now;
    return false;
  }

  play(name: string): void {
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const ctx = this.ctx;
    const out = this.sfxGain;
    const t = ctx.currentTime + 0.004;

    switch (name) {
      case 'uiClick':
        this.tone(660, t, 0.06, 'sine', 0.05, out, 880);
        break;
      case 'uiBack':
        this.tone(440, t, 0.08, 'sine', 0.045, out, 320);
        break;
      case 'uiStart':
        this.tone(523, t, 0.12, 'triangle', 0.06, out);
        this.tone(659, t + 0.09, 0.12, 'triangle', 0.06, out);
        this.tone(784, t + 0.18, 0.2, 'triangle', 0.07, out);
        break;
      case 'shoot_bolt':
      case 'shoot_shard':
      case 'shoot_chain': {
        if (this.throttled('shoot', 70)) return;
        const base = name === 'shoot_bolt' ? 720 : name === 'shoot_shard' ? 1080 : 380;
        this.tone(base, t, 0.09, name === 'shoot_chain' ? 'sawtooth' : 'triangle', 0.035, out, base * 1.7);
        if (name === 'shoot_chain') this.noise(t, 0.09, 0.025, 2600, 'bandpass', out);
        break;
      }
      case 'shoot_bomb':
        if (this.throttled('shoot', 70)) return;
        this.tone(190, t, 0.18, 'sine', 0.07, out, 75);
        this.noise(t, 0.1, 0.03, 900, 'bandpass', out);
        break;
      case 'shoot_slash':
        if (this.throttled('shoot', 70)) return;
        this.noise(t, 0.11, 0.055, 1900, 'bandpass', out);
        this.tone(420, t, 0.09, 'triangle', 0.03, out, 180);
        break;
      case 'hit':
        if (this.throttled('hit', 55)) return;
        this.tone(240, t, 0.045, 'square', 0.028, out, 150);
        break;
      case 'crit':
        if (this.throttled('crit', 120)) return;
        this.tone(880, t, 0.08, 'triangle', 0.045, out, 1320);
        break;
      case 'kill':
        if (this.throttled('kill', 85)) return;
        this.tone(520, t, 0.1, 'triangle', 0.045, out, 780);
        this.noise(t, 0.07, 0.03, 1400, 'bandpass', out);
        break;
      case 'pickup':
        if (this.throttled('pickup', 65)) return;
        this.tone(920, t, 0.055, 'sine', 0.03, out, 1380);
        break;
      case 'hurt':
        if (this.throttled('hurt', 140)) return;
        this.tone(190, t, 0.2, 'sawtooth', 0.085, out, 70, 0.005, 900);
        this.noise(t, 0.14, 0.05, 700, 'lowpass', out);
        break;
      case 'dash':
        if (this.throttled('dash', 160)) return;
        this.noise(t, 0.15, 0.055, 2200, 'highpass', out);
        this.tone(480, t, 0.12, 'sine', 0.035, out, 900);
        break;
      case 'explosion':
        if (this.throttled('explosion', 110)) return;
        this.noise(t, 0.36, 0.13, 520, 'lowpass', out);
        this.tone(100, t, 0.32, 'sine', 0.12, out, 38);
        break;
      case 'levelup':
        this.tone(523, t, 0.14, 'triangle', 0.07, out);
        this.tone(659, t + 0.1, 0.14, 'triangle', 0.07, out);
        this.tone(784, t + 0.2, 0.16, 'triangle', 0.075, out);
        this.tone(1047, t + 0.3, 0.3, 'triangle', 0.085, out);
        break;
      case 'ability':
        this.tone(659, t, 0.14, 'triangle', 0.07, out);
        this.tone(880, t + 0.09, 0.14, 'triangle', 0.07, out);
        this.tone(1175, t + 0.18, 0.28, 'triangle', 0.08, out);
        this.noise(t + 0.18, 0.25, 0.03, 6000, 'highpass', out);
        break;
      case 'artifact':
        this.tone(784, t, 0.16, 'triangle', 0.06, out);
        this.tone(988, t + 0.08, 0.16, 'triangle', 0.065, out);
        this.tone(1319, t + 0.16, 0.18, 'triangle', 0.07, out);
        this.tone(1568, t + 0.26, 0.34, 'sine', 0.06, out);
        this.noise(t + 0.16, 0.3, 0.025, 7000, 'highpass', out);
        break;
      case 'artifactOffer':
        // Торжественное появление даров: низкий гул, восходящее трезвучие и звёздный звон
        this.tone(130.81, t, 0.55, 'sawtooth', 0.03, out);
        this.tone(196, t + 0.02, 0.48, 'triangle', 0.045, out);
        this.tone(261.63, t + 0.09, 0.42, 'triangle', 0.055, out);
        this.tone(329.63, t + 0.17, 0.44, 'triangle', 0.06, out);
        this.tone(392, t + 0.25, 0.52, 'triangle', 0.065, out);
        this.tone(523.25, t + 0.35, 0.66, 'sine', 0.065, out);
        this.tone(1046.5, t + 0.43, 0.56, 'sine', 0.035, out);
        this.noise(t + 0.1, 0.72, 0.028, 8000, 'highpass', out);
        break;
      case 'artifactPick':
        // Подтверждение выбора: яркое мажорное арпеджио с искристым хвостом
        this.tone(523.25, t, 0.14, 'triangle', 0.07, out);
        this.tone(659.25, t + 0.07, 0.16, 'triangle', 0.075, out);
        this.tone(783.99, t + 0.14, 0.2, 'triangle', 0.08, out);
        this.tone(1046.5, t + 0.22, 0.36, 'sine', 0.07, out);
        this.tone(1567.98, t + 0.3, 0.42, 'sine', 0.044, out);
        this.noise(t + 0.2, 0.4, 0.032, 7500, 'highpass', out);
        break;
      case 'artifactReroll':
        // Шорох и переворот карточек: короткий свуш и восходящий звон
        this.noise(t, 0.3, 0.05, 1400, 'bandpass', out);
        this.tone(392, t + 0.04, 0.12, 'triangle', 0.05, out);
        this.tone(523.25, t + 0.13, 0.12, 'triangle', 0.055, out);
        this.tone(783.99, t + 0.23, 0.24, 'sine', 0.05, out);
        break;
      case 'meteor':
        if (this.throttled('meteor', 200)) return;
        this.noise(t, 0.45, 0.04, 900, 'bandpass', out);
        this.tone(900, t, 0.4, 'sine', 0.035, out, 180);
        break;
      case 'eclipse':
        if (this.throttled('eclipse', 250)) return;
        this.tone(72, t, 0.8, 'sawtooth', 0.07, out, 45, 0.02, 380);
        this.tone(145, t, 0.7, 'triangle', 0.04, out, 110, 0.02);
        this.noise(t, 0.7, 0.045, 600, 'lowpass', out);
        break;
      case 'phoenix':
        this.tone(392, t, 0.2, 'triangle', 0.08, out, 523);
        this.tone(523, t + 0.12, 0.2, 'triangle', 0.085, out, 659);
        this.tone(784, t + 0.24, 0.35, 'triangle', 0.09, out, 1047);
        this.noise(t, 0.5, 0.08, 1200, 'bandpass', out);
        break;
      case 'bossRoar':
        this.tone(95, t, 0.85, 'sawtooth', 0.11, out, 42, 0.03, 520);
        this.tone(142, t, 0.7, 'square', 0.04, out, 60, 0.03, 600);
        this.noise(t, 0.8, 0.075, 320, 'lowpass', out);
        break;
      case 'bossDefeat':
        this.tone(220, t, 0.3, 'sawtooth', 0.075, out, 440, 0.01, 900);
        this.tone(330, t + 0.18, 0.3, 'triangle', 0.07, out, 660);
        this.tone(440, t + 0.36, 0.5, 'triangle', 0.085, out, 880);
        this.noise(t, 0.7, 0.09, 800, 'lowpass', out);
        break;
      case 'victory':
        this.tone(523, t, 0.2, 'triangle', 0.08, out);
        this.tone(659, t + 0.16, 0.2, 'triangle', 0.08, out);
        this.tone(784, t + 0.32, 0.24, 'triangle', 0.085, out);
        this.tone(1047, t + 0.5, 0.3, 'triangle', 0.09, out);
        this.tone(1319, t + 0.72, 0.5, 'triangle', 0.09, out);
        this.tone(1047, t + 0.72, 0.5, 'sine', 0.05, out);
        break;
      case 'defeat':
        this.tone(392, t, 0.26, 'triangle', 0.07, out, 330);
        this.tone(330, t + 0.22, 0.26, 'triangle', 0.065, out, 262);
        this.tone(262, t + 0.44, 0.34, 'triangle', 0.07, out, 196);
        this.tone(131, t + 0.7, 0.6, 'sine', 0.07, out, 98);
        break;
      default:
        break;
    }
  }
}
