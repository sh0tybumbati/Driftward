import Phaser from 'phaser';

export type SfxKey =
  | 'laser'
  | 'heavy'
  | 'hit'
  | 'explosion'
  | 'pickup'
  | 'dock'
  | 'click'
  | 'boost';

export class AudioController {
  private scene: Phaser.Scene | null = null;
  private bgm: Phaser.Sound.BaseSound | null = null;
  private muted = false;
  private started = false;
  private miningOsc: OscillatorNode | null = null;
  private miningGain: GainNode | null = null;

  public attach(scene: Phaser.Scene, muted: boolean): void {
    this.scene = scene;
    this.muted = muted;
    if (scene.sound) {
      scene.sound.mute = muted;
    }
  }

  public unlockAndStartBgm(): void {
    if (!this.scene || this.started) return;
    this.started = true;
    try {
      const mgr = this.scene.sound as Phaser.Sound.WebAudioSoundManager;
      if (mgr.context && mgr.context.state === 'suspended') {
        mgr.context.resume().catch(() => {});
      }
      if (!this.bgm && this.scene.cache.audio.exists('bgm_space')) {
        this.bgm = this.scene.sound.add('bgm_space', { loop: true, volume: 0.32 });
        this.bgm.play();
      }
    } catch {
      // Ignore autoplay blocks until next gesture
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.scene?.sound) {
      this.scene.sound.mute = muted;
    }
    if (muted) {
      this.setMiningHum(false);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public play(key: SfxKey, volume = 0.45): void {
    if (this.muted || !this.scene) return;
    const assetKey = `sfx_${key}`;
    try {
      if (this.scene.cache.audio.exists(assetKey)) {
        this.scene.sound.play(assetKey, { volume });
      }
    } catch {
      // Safe fallback
    }
  }

  public setMiningHum(active: boolean): void {
    if (this.muted || !this.scene) {
      active = false;
    }
    try {
      const mgr = this.scene?.sound as Phaser.Sound.WebAudioSoundManager | undefined;
      const ctx = mgr?.context;
      if (!ctx || ctx.state !== 'running') return;

      if (active) {
        if (!this.miningOsc) {
          this.miningOsc = ctx.createOscillator();
          this.miningGain = ctx.createGain();
          this.miningOsc.type = 'sawtooth';
          this.miningOsc.frequency.value = 148;
          this.miningGain.gain.value = 0.0;
          this.miningOsc.connect(this.miningGain);
          this.miningGain.connect(ctx.destination);
          this.miningOsc.start();
        }
        if (this.miningGain) {
          this.miningGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.04);
        }
      } else if (this.miningGain) {
        this.miningGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.04);
      }
    } catch {
      // Ignore WebAudio context state issues
    }
  }

  public destroy(): void {
    try {
      if (this.miningOsc) {
        this.miningOsc.stop();
        this.miningOsc.disconnect();
      }
      if (this.miningGain) {
        this.miningGain.disconnect();
      }
      if (this.bgm) {
        this.bgm.stop();
        this.bgm.destroy();
      }
    } catch {
      // Ignore
    }
    this.miningOsc = null;
    this.miningGain = null;
    this.bgm = null;
    this.started = false;
  }
}

export const audio = new AudioController();
