import * as THREE from 'three';
import type { CrystalSystem, GameContext } from '../core/types';
import type { SurfaceNormalTarget } from '../combat/combat';
import { C, rvec } from '../core/math';

const crystalGeo = new THREE.OctahedronGeometry(0.45, 0).scale(0.8, 1.4, 0.8);

/** Kristal target untuk mode latihan: pecah saat dikenai, muncul lagi setelah 4 dtk. */
class Crystal implements SurfaceNormalTarget {
  readonly kind = 'crystal' as const;
  readonly chainable = false;
  readonly splash = false;
  readonly bodyRadius = 0;
  readonly hitRadius = 0.6;
  alive = true;
  respawn = 0;
  readonly mesh: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshStandardMaterial>;
  private readonly raycaster = new THREE.Raycaster();
  private lastNormal: THREE.Vector3 | null = null;

  constructor(
    private readonly ctx: GameContext,
    readonly home: THREE.Vector3,
    readonly color: THREE.Color,
    readonly phase: number,
  ) {
    this.mesh = new THREE.Mesh(crystalGeo, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.1, flatShading: true,
    }));
    this.mesh.castShadow = true;
    this.mesh.position.copy(home);
  }

  get position(): THREE.Vector3 { return this.mesh.position; }

  center(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.mesh.position); }

  hitDistance(p: THREE.Vector3): number { return this.mesh.position.distanceTo(p); }

  raycast(ray: THREE.Ray): number | null {
    this.raycaster.ray.copy(ray);
    const hit = this.raycaster.intersectObject(this.mesh, false)[0];
    if (!hit) { this.lastNormal = null; return null; }
    // Normal wajah mesh → dunia (sama seperti raycast permukaan lama)
    this.lastNormal = hit.face ? hit.face.normal.clone().transformDirection(this.mesh.matrixWorld) : new THREE.Vector3(0, 1, 0);
    return hit.distance;
  }

  hitNormal(): THREE.Vector3 | null { return this.lastNormal ? this.lastNormal.clone() : null; }

  /** = breakCrystal lama (jumlah damage diabaikan). */
  damage(): void {
    if (!this.alive) return;
    this.alive = false; this.respawn = 4; this.mesh.visible = false;
    const col = this.color;
    for (let i = 0; i < 60; i++) this.ctx.fx.world.emit(this.mesh.position, rvec(5), C(0xffffff), col, 0.25, 0.05, 0.6 + Math.random() * 0.6, 1.5, 6);
  }
}

export function createCrystalSystem(ctx: GameContext): CrystalSystem {
  const { scene } = ctx.render;
  const crystals: Crystal[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, r = 11 + (i % 2) * 4;
    const color = new THREE.Color().setHSL(0.5 + i * 0.07, 0.8, 0.55);
    const home = new THREE.Vector3(Math.cos(a) * r, 1.6, Math.sin(a) * r);
    const c = new Crystal(ctx, home, color, i);
    scene.add(c.mesh);
    crystals.push(c);
  }
  ctx.combat.register(() => crystals);

  return {
    setActive(on) {
      for (const c of crystals) {
        c.alive = on; c.mesh.visible = on;
        c.respawn = on ? 0 : Infinity;
      }
    },
    update(dt, t) {
      for (const c of crystals) {
        const m = c.mesh;
        if (!c.alive) {
          c.respawn -= dt;
          if (c.respawn <= 0) { c.alive = true; m.visible = true; m.scale.setScalar(0.01); }
          continue;
        }
        m.scale.setScalar(Math.min(1, m.scale.x + dt * 3));
        m.rotation.y += dt * 0.8;
        m.position.y = c.home.y + Math.sin(t * 1.5 + c.phase) * 0.15;
      }
    },
  };
}
