import * as THREE from 'three';
import type { Arena, GameContext } from '../core/types';
import { ROOM_HEIGHT, ROOM_RADIUS } from '../config';

/** Ruang lingkaran (lantai, cincin, dinding, langit-langit) + cahaya utama. */
export function createArena(ctx: GameContext): Arena {
  const { scene } = ctx.render;

  // ================== CAHAYA ==================
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a3328, 0.6);
  hemi.layers.enableAll();
  scene.add(hemi);

  const mainLight = new THREE.PointLight(0xfff2dd, 120, 40, 1.6);
  mainLight.position.set(0, ROOM_HEIGHT - 1, 0);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(1024, 1024);
  mainLight.shadow.bias = -0.002;
  mainLight.layers.enableAll();
  scene.add(mainLight);

  // ================== RUANG LINGKARAN ==================
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x6b6f78, roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(ROOM_RADIUS, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  for (let r = 4; r < ROOM_RADIUS; r += 4) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.03, r + 0.03, 96),
      new THREE.MeshBasicMaterial({ color: 0x8a8f99 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);
  }

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(ROOM_RADIUS, ROOM_RADIUS, ROOM_HEIGHT, 64, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x9aa0ab, roughness: 0.95, side: THREE.BackSide }),
  );
  wall.position.y = ROOM_HEIGHT / 2;
  wall.receiveShadow = true;
  scene.add(wall);

  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(ROOM_RADIUS, 64),
    new THREE.MeshStandardMaterial({ color: 0x50545c, roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM_HEIGHT;
  scene.add(ceiling);

  return { floor, wall, ceiling };
}
