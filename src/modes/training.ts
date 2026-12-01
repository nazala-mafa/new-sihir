import type { GameContext, GameMode } from '../core/types';

/** Mode Latihan: kristal aktif, gua disembunyikan, tanpa logika tambahan per frame. */
export function createTrainingMode(ctx: GameContext): GameMode {
  return {
    id: 'training',
    enter() {
      ctx.crystals.setActive(true);
      ctx.cave.setActive(false);
    },
    exit() {},
    update() {},
    hudText() {
      return null;
    },
  };
}
