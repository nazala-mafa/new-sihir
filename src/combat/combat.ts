import * as THREE from 'three';
import type { AimHit, Combat, Damageable, GameContext } from '../core/types';
import { rand } from '../core/math';

/**
 * Ekstensi opsional untuk target yang punya permukaan nyata (kristal): normal
 * tumbukan dari wajah mesh, sama seperti versi lama yang me-raycast kristal
 * bersama lantai/dinding. Target tanpa ini memakai normal = -arah ray.
 */
export interface SurfaceNormalTarget extends Damageable {
  /** Normal dunia dari hasil raycast terakhir target ini (null = pakai -arah ray). */
  hitNormal(): THREE.Vector3 | null;
}

const hasSurfaceNormal = (t: Damageable): t is SurfaceNormalTarget =>
  typeof (t as Partial<SurfaceNormalTarget>).hitNormal === 'function';

export function createCombat(ctx: GameContext): Combat {
  const providers: (() => Iterable<Damageable>)[] = [];
  const raycaster = new THREE.Raycaster();
  const screenCenter = new THREE.Vector2(0, 0);
  const _c = new THREE.Vector3();

  function targets(): Damageable[] {
    const out: Damageable[] = [];
    for (const p of providers) for (const t of p()) if (t.alive) out.push(t);
    return out;
  }

  function aim(maxDist = 80): AimHit {
    const { camera } = ctx.render;
    const { floor, wall, ceiling } = ctx.arena;
    raycaster.setFromCamera(screenCenter, camera);
    raycaster.far = maxDist;
    const ray = raycaster.ray;
    const hit = raycaster.intersectObjects([floor, wall, ceiling, ...ctx.barriers.meshes()], false)[0];

    // Target (goblin, kristal): ambil yang lebih dekat dari permukaan
    let target: Damageable | null = null;
    let gd = hit ? hit.distance : maxDist;
    for (const t of targets()) {
      const tt = t.raycast(ray);
      if (tt !== null && tt < gd) { gd = tt; target = t; }
    }
    if (target) {
      const n = (hasSurfaceNormal(target) && target.hitNormal()) || ray.direction.clone().negate();
      if (n.dot(ray.direction) > 0) n.negate();
      return { point: ray.at(gd, new THREE.Vector3()), normal: n, surface: 'target', target };
    }
    if (hit) {
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      if (hit.object === wall) n.set(-hit.point.x, 0, -hit.point.z).normalize();
      if (n.dot(ray.direction) > 0) n.negate();
      const surface: AimHit['surface'] =
        hit.object === floor ? 'floor' : hit.object === wall ? 'wall' : hit.object === ceiling ? 'ceiling' : 'barrier';
      return { point: hit.point.clone(), normal: n, surface, target: null };
    }
    return { point: ray.at(maxDist, new THREE.Vector3()), normal: ray.direction.clone().negate(), surface: 'none', target: null };
  }

  function damageRadius(point: THREE.Vector3, radius: number, dmg: number, knock: number): void {
    for (const t of targets()) {
      if (!t.splash || !t.alive) continue;
      const c = t.center(_c);
      // Lama: radius + 0.35 * g.scale; hitRadius goblin = 0.3 * scale
      const R2 = radius + (t.hitRadius / 0.3) * 0.35, d = c.distanceTo(point);
      if (d > R2) continue;
      const f = 1 - 0.6 * (d / R2);
      const dir = c.clone().sub(point).setY(0);
      if (dir.lengthSq() < 1e-4) dir.set(rand(1), 0, rand(1));
      t.damage(dmg * f, dir.normalize().multiplyScalar(knock * f));
    }
  }

  function projectileHit(p: THREE.Vector3, r: number): Damageable | null {
    for (const t of targets()) if (t.hitDistance(p) < t.hitRadius + r) return t;
    return null;
  }

  function nearestChainable(from: Damageable, exclude: Set<Damageable>, maxDist: number): Damageable | null {
    let best: Damageable | null = null, bd = maxDist;
    for (const t of targets()) {
      if (!t.chainable || exclude.has(t)) continue;
      const d = t.position.distanceTo(from.position);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  return {
    register(provider) { providers.push(provider); },
    targets,
    aim,
    get ray() { return raycaster.ray; },
    damageRadius,
    projectileHit,
    nearestChainable,
  };
}
