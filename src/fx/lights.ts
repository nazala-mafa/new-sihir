import * as THREE from 'three';
import type { LightPool } from '../core/types';

interface PooledLight { l: THREE.PointLight; busy: boolean; fade: number }

/** Kolam 4 lampu titik untuk proyektil / ledakan (intensitas diubah → tanpa kompilasi ulang shader). */
export function createLightPool(scene: THREE.Scene): LightPool {
  const pool: PooledLight[] = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 10, 2);
    l.layers.enableAll();
    scene.add(l);
    pool.push({ l, busy: false, fade: 0 });
  }
  const entry = (l: THREE.PointLight): PooledLight | undefined => pool.find((x) => x.l === l);

  return {
    take(color) {
      const e = pool.find((x) => !x.busy) || pool[0];
      e.busy = true; e.fade = 0;
      e.l.color.set(color);
      return e.l;
    },
    release(l, fade = 6) {
      const e = entry(l);
      if (!e) return;
      e.busy = false; e.fade = fade;
    },
    update(dt) {
      // Lampu kolam memudar
      for (const { l, busy, fade } of pool) if (!busy && l.intensity > 0) l.intensity = Math.max(0, l.intensity - l.intensity * fade * dt - 0.2 * dt);
    },
  };
}
