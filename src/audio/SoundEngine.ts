export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  public muted = false;
  public volume = 0.65;
  private ambientStarted = false;
  public stepTimer = 0;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.startAmbient();
  }

  public setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private startAmbient(): void {
    if (!this.ctx || !this.master || this.ambientStarted) return;
    this.ambientStarted = true;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o1.frequency.value = 38;
    o2.type = 'triangle';
    o2.frequency.value = 57.5;
    f.type = 'lowpass';
    f.frequency.value = 105;
    g.gain.value = 0.085;
    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.master);
    o1.start();
    o2.start();
  }

  public playTone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.16,
    slideTo: number | null = null
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      o.frequency.exponentialRampToValueAtTime(Math.max(18, slideTo), now + dur);
    }
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  public playStep(sprint: boolean): void {
    this.playTone(sprint ? 120 : 90, 0.07, 'triangle', sprint ? 0.11 : 0.07, 38);
  }

  public playGorillaSlap(wall = false): void {
    this.playTone(wall ? 170 : 130, 0.11, 'triangle', 0.22, 42);
    this.playTone(wall ? 245 : 190, 0.06, 'sine', 0.12, 70);
  }

  public playMineHit(rare = false): void {
    this.playTone(rare ? 980 : 720, 0.14, 'triangle', 0.2, rare ? 1420 : 380);
    setTimeout(() => this.playTone(280, 0.08, 'square', 0.1, 120), 25);
  }

  public playCrusherGrind(): void {
    this.playTone(95, 0.42, 'sawtooth', 0.18, 62);
    setTimeout(() => this.playTone(135, 0.35, 'square', 0.12, 78), 160);
  }

  public playCash(): void {
    this.playTone(880, 0.1, 'sine', 0.18, 1175);
    setTimeout(() => this.playTone(1318, 0.22, 'triangle', 0.2, 1760), 80);
  }

  public playVaultLatch(): void {
    this.playTone(280, 0.09, 'square', 0.12, 420);
    setTimeout(() => this.playTone(520, 0.12, 'triangle', 0.14, 620), 60);
  }

  public playDoorSlam(): void {
    this.playTone(110, 0.38, 'sawtooth', 0.32, 28);
    this.playTone(68, 0.45, 'square', 0.25, 22);
    setTimeout(() => this.playTone(190, 0.18, 'triangle', 0.16, 45), 90);
  }

  public playDoorOpen(): void {
    this.playTone(95, 0.45, 'triangle', 0.16, 210);
    setTimeout(() => this.playTone(165, 0.25, 'sine', 0.12, 260), 120);
  }

  public playSeverCrunch(): void {
    this.playTone(420, 0.14, 'sawtooth', 0.28, 70);
    this.playTone(145, 0.32, 'square', 0.26, 36);
    setTimeout(() => this.playTone(290, 0.18, 'sawtooth', 0.22, 55), 55);
  }

  public playSewHeal(): void {
    this.playTone(360, 0.16, 'sine', 0.18, 540);
    setTimeout(() => this.playTone(540, 0.2, 'triangle', 0.18, 860), 90);
  }

  public playHeartbeat(intensity = 0.5): void {
    const vol = Math.min(0.28, 0.08 + intensity * 0.18);
    this.playTone(62, 0.14, 'sine', vol, 32);
    setTimeout(() => this.playTone(54, 0.16, 'sine', vol * 0.75, 28), 160);
  }

  public playMonsterRoar(): void {
    this.playTone(195, 0.65, 'sawtooth', 0.32, 55);
    this.playTone(125, 0.75, 'square', 0.26, 42);
    setTimeout(() => this.playTone(460, 0.4, 'sawtooth', 0.22, 110), 80);
  }

  public playPickup(): void {
    this.playTone(580, 0.14, 'sine', 0.2, 880);
    setTimeout(() => this.playTone(880, 0.22, 'triangle', 0.18, 1320), 70);
  }

  public playClick(): void {
    this.playTone(920, 0.045, 'square', 0.07, 420);
  }

  public playLaser(): void {
    this.playTone(860, 0.16, 'sawtooth', 0.14, 210);
  }

  public playDazzle(): void {
    this.playTone(420, 0.16, 'triangle', 0.11, 180);
  }

  public playHurt(): void {
    this.playTone(150, 0.34, 'sawtooth', 0.28, 40);
    this.playTone(95, 0.38, 'square', 0.2, 30);
  }

  public playWin(): void {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.28, 'triangle', 0.18), i * 110);
    });
  }

  public playScare(): void {
    this.playTone(320, 0.45, 'sawtooth', 0.26, 80);
    this.playTone(180, 0.65, 'square', 0.2, 60);
  }

  public playValveTurn(step = 1): void {
    this.playTone(140 + step * 35, 0.22, 'sawtooth', 0.16, 95);
    setTimeout(() => this.playTone(420 + step * 50, 0.12, 'triangle', 0.11, 210), 60);
  }

  public playReactorExplosion(): void {
    this.playTone(90, 1.4, 'sawtooth', 0.38, 22);
    this.playTone(55, 1.6, 'square', 0.34, 18);
    setTimeout(() => this.playTone(220, 0.9, 'sawtooth', 0.25, 35), 140);
  }

  public playScreamer(): void {
    this.playTone(740, 0.85, 'sawtooth', 0.4, 240);
    this.playTone(510, 0.9, 'square', 0.36, 110);
    setTimeout(() => this.playTone(960, 0.55, 'sawtooth', 0.35, 320), 60);
  }
}
