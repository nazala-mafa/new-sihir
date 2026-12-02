import './ui/style.css';
import * as THREE from 'three';
import type { GameContext, GameMode, GoblinType, ModeId } from './core/types';
import { EventBus, type GameEvents } from './core/events';
import { createRenderKit } from './core/renderer';
import { createSfx } from './core/audio';
import { createInput } from './core/input';
import { createFx } from './fx/index';
import { createArena } from './world/arena';
import { createCombat } from './combat/combat';
import { createBarrierSystem } from './world/barriers';
import { createCrystalSystem } from './world/crystals';
import { createCave } from './world/cave';
import { createPlayer } from './player/player';
import { createArms } from './player/viewmodel/arms';
import { createSpellSystem } from './spells/spellSystem';
import { createGoblinSystem } from './enemies/goblin/goblinSystem';
import { createTrainingMode } from './modes/training';
import { createRaidMode } from './modes/raid';
import { createUi } from './ui/ui';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

declare global {
  interface Window {
    /** Kait debug (konsol): game.equip('KeyQ'), game.cast(), game.cancel() */
    game?: unknown;
  }
}

// Konteks dibangun bertahap; tiap factory hanya memakai field yang sudah ada saat konstruksi.
const ctx = { debugRun: false, sessionActive: false } as Mutable<GameContext>;

ctx.render = createRenderKit();
ctx.events = new EventBus<GameEvents>();
ctx.sfx = createSfx(ctx);
ctx.input = createInput(ctx);
ctx.fx = createFx(ctx);
ctx.arena = createArena(ctx);
ctx.combat = createCombat(ctx);
ctx.barriers = createBarrierSystem(ctx);
ctx.crystals = createCrystalSystem(ctx);
ctx.cave = createCave(ctx);
ctx.player = createPlayer(ctx);
ctx.arms = createArms(ctx);
ctx.spells = createSpellSystem(ctx);
ctx.goblins = createGoblinSystem(ctx);

const trainingMode = createTrainingMode(ctx);
const raidMode = createRaidMode(ctx);
const modes: Record<ModeId, GameMode> = { training: trainingMode, raid: raidMode };
ctx.raid = raidMode.state;
ctx.mode = trainingMode; // belum enter — menu yang memulai

// --- Ganti mode ---
ctx.startMode = (id: ModeId): void => {
  ctx.spells.clearWorld(); ctx.barriers.clear(); ctx.goblins.clear(); ctx.fx.clear();
  ctx.player.reset(); ctx.spells.reset(); ctx.sessionActive = true;
  ctx.mode.exit(); ctx.mode = modes[id]; ctx.mode.enter();
  ctx.events.emit('modeStart', { mode: id });
};

ctx.ui = createUi(ctx);

// --- Kontrol ---
const spellCodes = new Set(ctx.spells.defs.map((d) => d.code));
ctx.input.onKey((code) => { if (spellCodes.has(code)) ctx.spells.equip(code); });
ctx.input.onMouse((button) => {
  if (button === 0) ctx.spells.cast();
  if (button === 2) ctx.spells.cancel();
});
// Kematian: spellSystem sendiri mengatur state idle tanpa menyentuh cooldown (lihat spellSystem.ts).

ctx.arms.load()
  .then(() => ctx.ui.ready())
  .catch((e: unknown) => {
    console.error(e);
    const statusEl = document.getElementById('status');
    if (statusEl) statusEl.innerHTML = '<span class="err">Gagal memuat model tangan (butuh koneksi internet).</span>';
  });

// ================== LOOP ==================
const clock = new THREE.Clock();
const { camera } = ctx.render;

function update(t: number, dt: number): void {
  ctx.player.update(dt);
  if (ctx.arms.loaded) {
    ctx.spells.updateState(dt);
    ctx.arms.update(dt, t);
    camera.updateMatrixWorld(true);
    ctx.spells.updateHandFx(dt, t);
  }
  if (ctx.input.isLocked || ctx.debugRun || ctx.player.dead) { // jeda saat menu terbuka
    ctx.mode.update(dt, t);
    ctx.spells.updateWorld(dt, t);
    ctx.barriers.update(dt, t);
    ctx.crystals.update(dt, t);
    ctx.fx.update(dt);
  }
  ctx.ui.update(dt, t);
}

function animate(): void {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime; // dibaca setelah getDelta, sama seperti versi lama (update() lama membaca elapsedTime)
  update(t, dt);
  ctx.render.render();
  requestAnimationFrame(animate);
}
animate();

window.addEventListener('resize', () => ctx.fx.setScale(ctx.render.resize()));

// Kait debug (konsol)
window.game = {
  ctx,
  equip: (code: string) => ctx.spells.equip(code),
  cast: () => ctx.spells.cast(),
  cancel: () => ctx.spells.cancel(),
  startMode: (id: ModeId) => ctx.startMode(id),
  spawnGoblin: (type: GoblinType, at: { x: number; y: number; z: number } | null = null) => ctx.goblins.spawn(type, at),
  get goblins() { return ctx.goblins.list; },
  get raid() { return raidMode.state; },
  camera,
  get state() {
    const s = ctx.spells;
    return { state: s.state, active: s.active?.code ?? null, equipT: s.equipT, castT: s.castT };
  },
  get hp() { return ctx.player.hp; },
  get debugRun() { return ctx.debugRun; },
  set debugRun(v: boolean) { ctx.debugRun = v; },
};
