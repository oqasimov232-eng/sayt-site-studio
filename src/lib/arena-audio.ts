import type { ArenaState, CardId } from "./arena-sim";

export type ArenaSound = { kind: "spawn" | "attack" | "death" | "step" | "blast" | "collapse"; card: CardId | null };

/** Observe presentation snapshots only: never mutate the shared combat replay. */
export class ArenaSoundCursor {
  private tick = 0;
  private units = new Set<number>();
  private buildings = new Map<number, number>();
  private fx = 0;

  read(state: ArenaState): ArenaSound[] {
    const recent = state.tick > this.tick && state.tick - this.tick <= 2;
    const sounds: ArenaSound[] = [];
    if (recent) {
      for (const b of state.buildings) if (b.hp <= 0 && (this.buildings.get(b.id) ?? 0) > 0) sounds.push({ kind: "collapse", card: null });
      for (const f of state.fx) {
        if (f.id <= this.fx || f.tick <= this.tick || f.tick < state.tick - 1) continue;
        if (f.kind === "die") sounds.push({ kind: "death", card: f.card });
        else if (f.kind !== "num") sounds.push({ kind: "attack", card: f.card });
      }
      for (const b of state.blasts) if (b.tick > this.tick && b.tick <= state.tick) sounds.push({ kind: "blast", card: "fireball" });
      const spawned = new Set<CardId>();
      for (const u of state.units) if (!this.units.has(u.id) && !spawned.has(u.card)) { spawned.add(u.card); sounds.push({ kind: "spawn", card: u.card }); }
      if (Math.floor(state.tick / 7) > Math.floor(this.tick / 7)) {
        const walking = new Set<CardId>();
        for (const u of state.units) if (u.mv === state.tick && !walking.has(u.card)) { walking.add(u.card); sounds.push({ kind: "step", card: u.card }); }
      }
    }
    this.tick = Math.max(this.tick, state.tick);
    this.fx = Math.max(this.fx, state.fxId);
    this.units = new Set(state.units.map((u) => u.id));
    this.buildings = new Map(state.buildings.map((b) => [b.id, b.hp]));
    return sounds.slice(0, 10);
  }
}

const voices: Record<CardId, { hz: number; end: number; wave: OscillatorType; noise: number }> = {
  knight: { hz: 740, end: 190, wave: "triangle", noise: 0.65 },
  archer: { hz: 1500, end: 380, wave: "sine", noise: 0.4 },
  skeleton: { hz: 430, end: 130, wave: "square", noise: 0.8 },
  vampire: { hz: 330, end: 90, wave: "sawtooth", noise: 0.25 },
  golem: { hz: 95, end: 35, wave: "triangle", noise: 0.9 },
  fireball: { hz: 170, end: 30, wave: "sawtooth", noise: 1 },
};

/** Lazy, bounded browser synthesizer: no downloads, polling, or combat dependencies. */
export class ArenaAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private enabled = true;
  private visible = true;
  private sources = new Set<AudioScheduledSourceNode>();
  private disposed = false;

  async unlock(): Promise<boolean> {
    if (this.disposed || !this.enabled) return false;
    try {
      if (!this.context) {
        const Constructor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Constructor) return false;
        const ctx = new Constructor();
        this.context = ctx;
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);
        this.volume();
        this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.8), ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.context.state === "suspended") await this.context.resume();
      return this.context.state === "running";
    } catch { return false; }
  }

  setEnabled(enabled: boolean) { this.enabled = enabled; this.volume(); }
  setVisible(visible: boolean) { this.visible = visible; this.volume(); }
  private volume() {
    if (!this.master || !this.context) return;
    this.master.gain.setValueAtTime(this.enabled && this.visible ? 0.2 : 0, this.context.currentTime);
    if (!this.enabled || !this.visible) for (const source of this.sources) { try { source.stop(); } catch { /* already ended */ } }
  }

  play(sound: ArenaSound) {
    const ctx = this.context, master = this.master, noise = this.noise;
    if (!ctx || !master || !noise || !this.enabled || !this.visible || ctx.state !== "running" || this.sources.size >= 24) return;
    const voice = voices[sound.card ?? "golem"], time = ctx.currentTime;
    const death = sound.kind === "death", heavy = sound.kind === "collapse" || sound.kind === "blast", step = sound.kind === "step";
    const duration = heavy ? 0.65 : death ? 0.34 : step ? 0.065 : sound.kind === "spawn" ? 0.22 : 0.15;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(step ? 0.07 : death ? 0.24 : 0.36, time + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
    envelope.connect(master);
    const oscillator = ctx.createOscillator();
    oscillator.type = death ? "sawtooth" : voice.wave;
    const hz = heavy ? 75 : death ? voice.hz * 0.4 : step ? voice.end : voice.hz;
    oscillator.frequency.setValueAtTime(hz, time);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, heavy ? 22 : death ? 30 : sound.kind === "spawn" ? voice.hz * 1.2 : voice.end), time + duration);
    oscillator.connect(envelope);
    const hiss = ctx.createBufferSource();
    hiss.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(heavy ? 180 : sound.card === "archer" ? 2600 : death ? 600 : 1200, time);
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = heavy ? 1 : voice.noise;
    hiss.connect(filter); filter.connect(noiseGain); noiseGain.connect(envelope);
    let ended = 0;
    for (const source of [oscillator, hiss]) {
      this.sources.add(source);
      source.onended = () => {
        this.sources.delete(source); source.disconnect();
        if (++ended === 2) { envelope.disconnect(); filter.disconnect(); noiseGain.disconnect(); }
      };
      source.start(time); source.stop(time + duration + 0.02);
    }
  }

  dispose() {
    this.disposed = true;
    this.setEnabled(false);
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null; this.master = null; this.noise = null;
  }
}