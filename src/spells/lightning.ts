import * as THREE from 'three';
import type { Damageable, GameContext } from '../core/types';
import { C, rvec, worldPos } from '../core/math';
import { Ribbon, boltPath } from '../fx/ribbon';

interface Beam {
  /** Titik awal tetap (petir berantai); tanpa ini dari jari telunjuk kiri. */
  fixedFrom?: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  life: number;
  thin?: boolean;
}

export interface LightningSystem {
  /** Sambaran petir ke titik bidik (maks 60 m), berantai ke goblin terdekat. */
  strike(from: THREE.Vector3): void;
  /** Gambar sinar petir di dunia (pool 16 pita). */
  update(dt: number): void;
  clear(): void;
}

export function createLightning(ctx: GameContext): LightningSystem {
  const { scene, camera } = ctx.render;
  const beams: Beam[] = [];
  const worldRibbons = Array.from({ length: 16 }, (_, i) => new Ribbon(18, i % 2 ? 0xffffff : 0x5ec8ff, scene, 0));

  // `from` tidak dipakai (sama seperti versi lama; sinar digambar dari jari tiap frame).
  function strike(_from: THREE.Vector3): void {
    const fx = ctx.fx;
    const hit = ctx.combat.aim(60);
    beams.push({ to: hit.point.clone(), t: 0, life: 0.28 });
    const l = fx.lights.take(0x5ec8ff);
    l.position.copy(hit.point).addScaledVector(hit.normal, 0.4);
    l.intensity = 40; l.distance = 10;
    fx.lights.release(l, 4);
    for (let i = 0; i < 50; i++) {
      const v = rvec(1).add(hit.normal).normalize().multiplyScalar(4 + Math.random() * 7);
      fx.world.emit(hit.point, v, C(0xffffff), C(0x2a7bff), 0.07, 0.02, 0.3 + Math.random() * 0.5, 1, 8);
    }
    fx.world.emit(hit.point, new THREE.Vector3(), C(0xbfe8ff), C(0x2a7bff), 1.2, 2.2, 0.2);
    fx.addDecal(hit.point, hit.normal, 0.5);
    const target = hit.target;
    if (target && target.kind === 'crystal') target.damage(0, null); // kristal pecah
    else if (target && target.chainable) { // petir berantai ke goblin terdekat
      target.damage(45, ctx.combat.ray.direction.clone().setY(0).normalize().multiplyScalar(3));
      let src: Damageable = target;
      const done = new Set<Damageable>([src]);
      for (let n = 0; n < 2; n++) {
        const best = ctx.combat.nearestChainable(src, done, 6);
        if (!best) break;
        done.add(best);
        beams.push({ fixedFrom: src.center(new THREE.Vector3()), to: best.center(new THREE.Vector3()), t: 0, life: 0.3, thin: true });
        best.damage(30, null);
        src = best;
      }
    }
    ctx.player.shake(0.2);
    ctx.sfx.zap();
  }

  function update(dt: number): void {
    worldRibbons.forEach((r) => (r.mesh.visible = false));
    let ri = 0;
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t += dt;
      if (b.t >= b.life) { beams.splice(i, 1); continue; }
      const fade = 1 - b.t / b.life;
      const from = b.fixedFrom || worldPos(ctx.arms.L.anchors.index);
      const pts = boltPath(from, b.to, 16, b.thin ? 0.12 : 0.08);
      const eye = camera.position;
      if (b.thin && ri + 2 <= worldRibbons.length) {
        worldRibbons[ri].set(pts, eye, 0.08 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
        worldRibbons[ri].set(pts, eye, 0.02 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
      } else if (!b.thin && ri + 4 <= worldRibbons.length) {
        worldRibbons[ri].set(pts, eye, 0.12 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
        worldRibbons[ri].set(pts, eye, 0.03 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
        const mid = pts[4 + Math.floor(Math.random() * 6)];
        const end = mid.clone().add(rvec(1.2));
        const br = boltPath(mid, end, 6, 0.3);
        worldRibbons[ri].set(br, eye, 0.05 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
        worldRibbons[ri].set(br, eye, 0.012 * fade); worldRibbons[ri].mat.opacity = fade; ri++;
      }
    }
  }

  function clear(): void {
    beams.length = 0;
  }

  return { strike, update, clear };
}
