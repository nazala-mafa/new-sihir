import * as THREE from 'three';
import type { GameContext } from '../core/types';
import { ROOM_HEIGHT, ROOM_RADIUS } from '../config';
import { C, rvec } from '../core/math';

export type ProjectileKind = 'fire' | 'nova';

interface Projectile {
  kind: ProjectileKind;
  g: THREE.Group;
  l: THREE.PointLight;
  vel: THREE.Vector3;
  r: number;
  life: number;
}

export interface ProjectileSystem {
  spawn(kind: ProjectileKind, from: THREE.Vector3, to: THREE.Vector3): void;
  update(dt: number, t: number): void;
  clear(): void;
}

/** Bola api & nova yang terbang di dunia lalu meledak saat menabrak. */
export function createProjectiles(ctx: GameContext): ProjectileSystem {
  const scene = ctx.render.scene;
  const projectiles: Projectile[] = [];
  const _v1 = new THREE.Vector3(), _c = new THREE.Vector3();

  function spawn(kind: ProjectileKind, from: THREE.Vector3, to: THREE.Vector3): void {
    const big = kind === 'nova';
    const g = new THREE.Group();
    const col = big ? 0xc06bff : 0xff7a2a;
    g.add(ctx.fx.glowSprite(col, big ? 1.6 : 0.8, 0), ctx.fx.glowSprite(big ? 0xf3e0ff : 0xfff1c0, big ? 0.5 : 0.25, 0));
    g.position.copy(from);
    scene.add(g);
    const dir = _v1.subVectors(to, from).normalize();
    const l = ctx.fx.lights.take(col);
    l.intensity = big ? 25 : 12; l.distance = big ? 12 : 7;
    projectiles.push({ kind, g, l, vel: dir.clone().multiplyScalar(big ? 16 : 26), r: big ? 0.45 : 0.18, life: 4 });
  }

  function update(dt: number, t: number): void {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i], g = p.g;
      const prev = g.position.clone();
      g.position.addScaledVector(p.vel, dt);
      p.life -= dt;
      p.l.position.copy(g.position);
      const big = p.kind === 'nova';
      for (let k = 0; k < (big ? 6 : 4); k++) {
        const q = _v1.lerpVectors(prev, g.position, Math.random()).add(rvec(p.r * 0.5));
        ctx.fx.world.emit(q, rvec(0.4), big ? C(0xe6c8ff) : C(0xffd27a), big ? C(0x5a10c0) : C(0xff2a00), p.r * 1.6, p.r * 0.4, 0.35 + Math.random() * 0.25, 2, -0.5);
      }
      g.children[0].scale.setScalar((big ? 1.6 : 0.8) * (1 + Math.sin(t * 30) * 0.08));

      // Tabrakan: lantai, langit-langit, dinding
      let hitN: THREE.Vector3 | null = null;
      const P = g.position;
      const rr = Math.hypot(P.x, P.z);
      if (P.y < p.r) hitN = new THREE.Vector3(0, 1, 0);
      else if (P.y > ROOM_HEIGHT - p.r) hitN = new THREE.Vector3(0, -1, 0);
      else if (rr > ROOM_RADIUS - p.r) hitN = new THREE.Vector3(-P.x, 0, -P.z).normalize();
      // Target (kristal lalu goblin, sesuai urutan registrasi); kristal langsung pecah.
      for (const tg of ctx.combat.targets()) {
        if (!tg.alive || tg.hitDistance(P) >= tg.hitRadius + p.r) continue;
        if (tg.kind === 'crystal') tg.damage(0, null);
        hitN = P.clone().sub(tg.center(_c)).normalize();
      }
      // Perisai
      const bn = ctx.barriers.projectileCross(prev, P);
      if (bn) hitN = bn;

      if (hitN || p.life <= 0) {
        const pt = P.clone();
        if (hitN) {
          if (hitN.y === 1) pt.y = 0; else if (hitN.y === -1) pt.y = ROOM_HEIGHT;
          else if (rr > ROOM_RADIUS - p.r) pt.multiplyScalar(ROOM_RADIUS / rr).setY(P.y);
        }
        ctx.fx.explode(pt, hitN || new THREE.Vector3(0, 1, 0), big
          ? { scale: 2.6, c0: C(0xf3dcff), c1: C(0x6a0fd0), spark: C(0xe0b0ff), light: 0xb04dff, ring: 0xc06bff, dmg: 150, radius: 7 }
          : { scale: 1, dmg: 40, radius: 2.5 });
        ctx.fx.lights.release(p.l, 10);
        scene.remove(g);
        g.children.forEach((s) => (s as THREE.Sprite).material.dispose());
        projectiles.splice(i, 1);
      }
    }
  }

  function clear(): void {
    for (const p of projectiles) { scene.remove(p.g); ctx.fx.lights.release(p.l, 10); }
    projectiles.length = 0;
  }

  return { spawn, update, clear };
}
