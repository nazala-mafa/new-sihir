import type { GameContext, GameMode, GoblinType, RaidStats } from '../core/types';
import { MAX_ALIVE_GOBLINS } from '../config';

export interface RaidState extends RaidStats {
  queue: GoblinType[];
  spawnT: number;
  interT: number;
  phase: 'inter' | 'fight';
}

/** Mode Serbuan Goblin: gelombang goblin keluar dari gua. */
export function createRaidMode(ctx: GameContext): GameMode & { readonly state: RaidState } {
  const state: RaidState = { wave: 0, queue: [], spawnT: 0, interT: 0, phase: 'inter', kills: 0 };

  // Kode lama menghitung kill di killGoblin tanpa melihat mode aktif.
  ctx.events.on('goblinKilled', () => {
    state.kills++;
  });

  const reset = (): void => {
    Object.assign(state, { wave: 0, queue: [], spawnT: 0, interT: 3, phase: 'inter', kills: 0 });
  };

  function startWave(): void {
    state.wave++;
    const n = state.wave, count = 3 + n * 2;
    const runners = n >= 2 ? Math.floor(count * 0.3) : 0;
    const brutes = n >= 3 ? 1 + Math.floor((n - 3) / 2) : 0;
    const q: GoblinType[] = [];
    for (let i = 0; i < count; i++) q.push(i < runners ? 'runner' : i < runners + brutes ? 'brute' : 'grunt');
    q.sort(() => Math.random() - 0.5);
    Object.assign(state, { queue: q, spawnT: 0.6, phase: 'fight' });
    ctx.events.emit('waveStart', { wave: n, count });
    ctx.sfx.horn();
  }

  function updateRaid(dt: number): void {
    if (ctx.player.dead) return;
    const alive = ctx.goblins.aliveCount();
    if (state.phase === 'inter') {
      state.interT -= dt;
      if (state.interT <= 0) startWave();
    } else if (state.queue.length) {
      state.spawnT -= dt;
      if (state.spawnT <= 0 && alive < MAX_ALIVE_GOBLINS) {
        ctx.goblins.spawn(state.queue.pop()!);
        state.spawnT = Math.max(0.6, 1.7 - state.wave * 0.12);
      }
    } else if (alive === 0) {
      state.phase = 'inter'; state.interT = 5;
      ctx.player.heal(25);
      ctx.events.emit('waveCleared', { wave: state.wave });
    }
  }

  return {
    id: 'raid',
    state,
    enter() {
      ctx.crystals.setActive(false);
      ctx.cave.setActive(true);
      reset();
    },
    // startMode lama mereset state gelombang di setiap pergantian mode (juga ke Latihan).
    exit() {
      reset();
    },
    update(dt, t) {
      updateRaid(dt);
      ctx.goblins.update(dt, t);
      ctx.cave.update(dt, t);
    },
    hudText() {
      const left = ctx.goblins.aliveCount() + state.queue.length;
      return `Gelombang ${state.wave}  ·  Goblin tersisa: ${left}  ·  Dikalahkan: ${state.kills}`;
    },
  };
}
