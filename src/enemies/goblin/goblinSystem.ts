import { C, rvec } from '../../core/math';
import type { GameContext, GoblinSystem, GoblinType } from '../../core/types';
import { GoblinActor } from './goblin';
import type { LooseClub } from './goblin';

/** Daftar goblin aktif, saling dorong, pembersihan mayat, dan fisika pentungan lepas. */
export function createGoblinSystem(ctx: GameContext): GoblinSystem {
  const goblins: GoblinActor[] = [];
  const looseClubs: LooseClub[] = [];
  const dropClub = (c: LooseClub): void => { looseClubs.push(c); };

  function removeGoblin(g: GoblinActor, i: number, silent = false): void {
    if (!silent) {
      const c = g.center();
      for (let k = 0; k < 25; k++) ctx.fx.world.emit(c.setY(0.2), rvec(1).setY(Math.random() * 1.2), C(0x6a6a50), C(0x151510), 0.3, 0.7, 0.8, 2, -0.3);
    }
    g.dispose();
    goblins.splice(i, 1);
    for (let k = looseClubs.length - 1; k >= 0; k--) if (looseClubs[k].owner === g) looseClubs.splice(k, 1);
  }

  function spawn(type: GoblinType, at: { x: number; y: number; z: number } | null = null): GoblinActor {
    const g = new GoblinActor(ctx, type, dropClub);
    if (at) { g.root.position.set(at.x, at.y, at.z); g.setState('chase'); }
    else {
      ctx.cave.spawnPoint(g.root.position); // di balik lubang gelap
      ctx.cave.onSpawn();
    }
    goblins.push(g);
    return g;
  }

  function update(dt: number, t: number): void {
    for (const g of goblins) g.update(dt, t);
    for (let i = 0; i < goblins.length; i++) { // saling dorong agar tidak menumpuk
      for (let k = i + 1; k < goblins.length; k++) {
        const a = goblins[i], b = goblins[k];
        if (a.state === 'dead' || b.state === 'dead') continue;
        const dx = b.root.position.x - a.root.position.x, dz = b.root.position.z - a.root.position.z;
        const d = Math.hypot(dx, dz), min = 0.32 * (a.scale + b.scale);
        if (d < min && d > 1e-4) {
          const p = (min - d) / 2 / d;
          a.root.position.x -= dx * p; a.root.position.z -= dz * p;
          b.root.position.x += dx * p; b.root.position.z += dz * p;
        }
      }
    }
    for (let i = goblins.length - 1; i >= 0; i--) if (goblins[i].state === 'dead' && goblins[i].t > 3.8) removeGoblin(goblins[i], i);
    for (const c of looseClubs) { // pentungan jatuh, memantul, lalu diam
      if (c.rest) continue;
      const o = c.obj;
      c.vel.y -= 9.8 * dt;
      o.position.addScaledVector(c.vel, dt);
      o.rotation.x += c.spin.x * dt; o.rotation.y += c.spin.y * dt; o.rotation.z += c.spin.z * dt;
      const floorY = 0.07 * c.owner.scale;
      if (o.position.y < floorY) {
        o.position.y = floorY;
        c.vel.multiplyScalar(0.45); c.vel.y = Math.abs(c.vel.y) * 0.35; c.spin.multiplyScalar(0.5);
        if (c.vel.length() < 0.5) { c.rest = true; o.rotation.set(0, o.rotation.y, 0); }
      }
    }
  }

  /** Hapus semua goblin tanpa partikel (ganti mode). */
  function clear(): void {
    while (goblins.length) removeGoblin(goblins[goblins.length - 1], goblins.length - 1, true);
  }

  ctx.combat.register(() => goblins);

  return {
    get list() { return goblins; },
    aliveCount: () => goblins.filter((g) => g.state !== 'dead').length,
    spawn,
    update,
    clear,
  };
}
