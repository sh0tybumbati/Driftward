import Phaser from 'phaser';
import { SpaceScene } from './game/SpaceScene';

async function boot(): Promise<void> {
  if (document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 80)),
      ]);
    } catch {
      // Proceed if fonts fail
    }
  }

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-root',
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#050814',
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [SpaceScene],
  };

  const game = new Phaser.Game(config);
  (window as unknown as { __phaserGame?: Phaser.Game }).__phaserGame = game;

  const canvas = game.canvas;
  if (canvas) {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  }
}

boot();
