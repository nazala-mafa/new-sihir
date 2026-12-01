import * as THREE from 'three';
import type { Cave, GameContext } from '../core/types';
import { CAVE_Z } from '../config';
import { C, rand } from '../core/math';

/** Gua di dinding utara: sumber goblin di mode Serbuan Goblin. */
export function createCave(ctx: GameContext): Cave {
  const { scene } = ctx.render;

  const cave = new THREE.Group();
  cave.visible = false;
  scene.add(cave);
  const caveLight = new THREE.PointLight(0x7dff4a, 0, 9, 2);
  caveLight.position.set(0, 1.0, CAVE_Z + 0.4);
  scene.add(caveLight);
  let caveFlash = 0;
  const caveEyes: { pair: THREE.Group; blink: number }[] = [];
  const caveGlow = ctx.fx.glowSprite(0x3dff3a, 2.6, 0);
  {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5d574e, roughness: 0.95, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x46572c, roughness: 1, flatShading: true });
    const v = new THREE.Vector3();
    const rock = (x: number, y: number, z: number, s: number, sc: [number, number, number] = [1, 1, 1], mat = rockMat): void => {
      const geo = new THREE.IcosahedronGeometry(1, 1);
      const p = geo.attributes.position, sd = Math.random() * 100;
      for (let i = 0; i < p.count; i++) { // deformasi deterministik per posisi → tanpa retakan
        v.fromBufferAttribute(p, i);
        const n = 1 + 0.22 * Math.sin(v.x * 3.1 + sd) * Math.sin(v.y * 2.3 + sd * 1.7) + 0.12 * Math.sin(v.z * 5.3 + sd * 0.3);
        p.setXYZ(i, v.x * n, v.y * n, v.z * n);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.scale.set(s * sc[0], s * sc[1], s * sc[2]);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.castShadow = true; m.receiveShadow = true;
      cave.add(m);
    };
    for (let i = 0; i <= 8; i++) { // lengkung mulut gua
      const a = (i / 8) * Math.PI;
      rock(Math.cos(a) * 1.75, Math.sin(a) * 2.05 + 0.15, CAVE_Z + 0.1 * Math.random(), 0.55 + Math.random() * 0.25);
    }
    rock(0, 3.3, CAVE_Z - 0.9, 1.9, [1.6, 1, 1]);
    rock(-2.9, 1.2, CAVE_Z - 0.6, 1.5);
    rock(2.9, 1.3, CAVE_Z - 0.5, 1.6);
    rock(-2.1, 2.9, CAVE_Z - 0.9, 1.3);
    rock(2.2, 3.0, CAVE_Z - 0.9, 1.3);
    rock(0, 4.4, CAVE_Z - 0.6, 1.1, [1.8, 0.45, 1], mossMat);
    rock(-1.5, 3.5, CAVE_Z - 0.2, 0.6, [1.4, 0.4, 1], mossMat);
    for (let i = 0; i < 9; i++) rock(rand(3.5), 0.05, CAVE_Z + 0.7 + Math.random() * 1.8, 0.1 + Math.random() * 0.16);
    // lubang gelap — goblin muncul dari baliknya
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x020302 }));
    hole.scale.set(1.55, 2.05, 1); hole.position.set(0, 0.1, CAVE_Z - 0.35);
    cave.add(hole);
    caveGlow.position.set(0, 0.5, CAVE_Z - 0.3); caveGlow.material.opacity = 0.2;
    cave.add(caveGlow);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe14a });
    for (let i = 0; i < 4; i++) {
      const pair = new THREE.Group();
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMat);
        e.position.x = s * 0.07; e.scale.y = 0.6; pair.add(e);
      }
      pair.position.set(rand(0.9), 0.4 + Math.random() * 1.1, CAVE_Z - 0.3);
      const blink = Math.random() * 3;
      cave.add(pair); caveEyes.push({ pair, blink });
    }
  }

  return {
    setActive(on) {
      cave.visible = on;
      caveLight.intensity = 0;
    },
    spawnPoint(out) {
      return out.set(rand(0.6), 0, CAVE_Z - 0.6); // di balik lubang gelap
    },
    onSpawn() {
      caveFlash = 1;
      for (let i = 0; i < 20; i++) {
        ctx.fx.world.emit(new THREE.Vector3(rand(1.2), Math.random() * 0.4, CAVE_Z + 0.3), new THREE.Vector3(rand(1), Math.random() * 1.2, 0.5 + Math.random()),
          C(0x5a5448), C(0x151310), 0.25, 0.6, 0.8 + Math.random() * 0.5, 2, -0.2);
      }
    },
    update(dt, t) {
      // Cahaya berdenyut, kilatan saat goblin keluar, mata berkedip
      caveFlash = Math.max(0, caveFlash - dt * 1.5);
      caveLight.intensity = 2 + Math.sin(t * 2) * 0.5 + caveFlash * 20;
      caveGlow.material.opacity = 0.2 + caveFlash * 0.5;
      for (const e of caveEyes) {
        e.blink -= dt;
        if (e.blink < 0) { e.pair.visible = !e.pair.visible; e.blink = e.pair.visible ? 1 + Math.random() * 3 : 0.12 + Math.random() * 0.6; }
      }
    },
  };
}
