class ProceduralAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump(superJump = false): void {
    const pitch = 0.94 + Math.random() * 0.12;
    this.playTone((superJump ? 320 : 250) * pitch, (superJump ? 680 : 480) * pitch, 0.16, 'triangle', 0.13);
  }

  playLand(): void {
    const pitch = 0.92 + Math.random() * 0.16;
    this.playTone(130 * pitch, 65 * pitch, 0.08, 'sine', 0.08);
  }

  playCoin(): void {
    const pitch = 0.95 + Math.random() * 0.1;
    this.playTone(880 * pitch, 1175 * pitch, 0.09, 'sine', 0.11);
    this.playTone(1318 * pitch, 1480 * pitch, 0.11, 'triangle', 0.09, 0.05);
  }

  playCrystal(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.03, 0.18, 'triangle', 0.12, idx * 0.06);
    });
  }

  playSpeedPad(): void {
    this.playTone(340, 880, 0.22, 'sawtooth', 0.07);
    this.playTone(520, 1080, 0.22, 'sine', 0.09, 0.04);
  }

  playJumpPad(): void {
    this.playTone(220, 820, 0.28, 'triangle', 0.14);
  }

  playBeaconLit(): void {
    const chord = [392, 493.88, 587.33, 783.99];
    chord.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.45, 'triangle', 0.12, idx * 0.07);
    });
  }

  playTalk(): void {
    const pitch = 0.9 + Math.random() * 0.2;
    this.playTone(440 * pitch, 560 * pitch, 0.08, 'sine', 0.08);
  }

  playBump(): void {
    this.playTone(190, 75, 0.22, 'sawtooth', 0.11);
  }

  playMystery(): void {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this.playTone(f, f * 1.05, 0.14, 'sine', 0.1, i * 0.055);
    });
  }

  playVictoryFanfare(): void {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((f, i) => {
      this.playTone(f, f * 1.01, 0.42, 'triangle', 0.13, i * 0.1);
    });
  }
}

export const gameAudio = new ProceduralAudio();
