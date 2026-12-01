import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HAND_URL, LAYER_VIEW } from '../../config';
import type { Arms, GameContext } from '../../core/types';
import { createViewmodelMaterials } from './materials';
import { POSES, POSE_LEN } from './poses';
import { applyArm, buildForearm, rigHand } from './handRig';
import type { ArmOffset, ArmRig } from './handRig';

const _c = new THREE.Color();

export function createArms(ctx: GameContext): Arms {
  const { camera, viewRoot, envMap } = ctx.render;
  const mats = createViewmodelMaterials(envMap);

  // Cahaya lembut dari arah kamera supaya tangan selalu terbaca jelas
  const rimLight = new THREE.DirectionalLight(0xffe6d0, 0.9);
  rimLight.position.set(0.6, 1, 0.4);
  rimLight.layers.set(LAYER_VIEW);
  camera.add(rimLight, rimLight.target);

  let arms: [ArmRig, ArmRig] | null = null;
  const sway = new THREE.Vector2();
  const off: ArmOffset = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, fidget: 1, t: 0 };

  function createArm(side: 1 | -1, gltf: GLTF): ArmRig {
    const runeMat = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x3ad7ff, emissiveIntensity: 0.6, roughness: 0.4 });
    const arm = new THREE.Group();          // posisi = pergelangan, orientasi = lengan bawah
    arm.rotation.order = 'YXZ';
    const wristPivot = new THREE.Group();
    arm.add(buildForearm(mats, runeMat), wristPivot);
    const hand = rigHand(gltf, side, mats.skin);
    hand.root.scale.multiplyScalar(1.06);
    hand.root.position.multiplyScalar(1.06);
    wristPivot.add(hand.root);

    // Titik jangkar: tengah telapak & ujung jari
    wristPivot.updateMatrixWorld(true);
    const mid = hand.chains.middle[1].getWorldPosition(new THREE.Vector3());
    const palm = new THREE.Object3D();
    palm.position.copy(mid).multiplyScalar(0.55);
    const orb = new THREE.Object3D();
    orb.position.copy(palm.position).add(new THREE.Vector3(0, -0.06, 0));
    wristPivot.add(palm, orb);

    arm.traverse((o) => o.layers.set(LAYER_VIEW));
    viewRoot.add(arm);
    const key = side > 0 ? 'R' : 'L';
    const cur = new Float32Array(POSES.lowered[key]);
    return {
      side, key, group: arm, wristPivot, hand, runeMat, cur,
      anchors: { palm, orb, index: hand.chains.index[4], middle: hand.chains.middle[4], thumb: hand.chains.thumb[3] },
    };
  }

  function need(): [ArmRig, ArmRig] {
    if (!arms) throw new Error('Tangan belum dimuat (panggil arms.load() dulu)');
    return arms;
  }

  return {
    get loaded() { return arms !== null; },
    get R() { return need()[0]; },
    get L() { return need()[1]; },

    async load() {
      const loader = new GLTFLoader();
      const [r, l] = await Promise.all(['right', 'left'].map((s) => loader.loadAsync(HAND_URL + s + '.glb')));
      arms = [createArm(1, r), createArm(-1, l)];
    },

    update(dt, t) {
      if (!arms) return;
      const { spells, player } = ctx;
      const state = spells.state;
      const sp = spells.active;
      // Sway mengikuti gerak mouse (efek inersia)
      const k = 1 - Math.exp(-dt * 10);
      const mouse = ctx.input.consumeMouse();
      sway.x += (THREE.MathUtils.clamp(-mouse.dx * 0.0005, -0.05, 0.05) - sway.x) * k;
      sway.y += (THREE.MathUtils.clamp(mouse.dy * 0.0005, -0.05, 0.05) - sway.y) * k;

      const { walkCycle, moveAmount, landKick, onGround } = player;
      for (const a of arms) {
        const { pose, speed } = spells.poseFor(a.key);
        const tgt = POSES[pose][a.key], kk = 1 - Math.exp(-speed * dt);
        for (let i = 0; i < POSE_LEN; i++) a.cur[i] += (tgt[i] - a.cur[i]) * kk;

        const s = a.side;
        const swing = Math.sin(walkCycle + (s > 0 ? 0 : Math.PI)) * moveAmount;
        const breathe = Math.sin(t * 1.5 + s) * 0.004;
        off.px = sway.x + Math.cos(walkCycle) * 0.008 * moveAmount;
        off.py = breathe - Math.abs(Math.sin(walkCycle)) * 0.012 * moveAmount - landKick * 0.04 + (onGround ? 0 : -0.03) + sway.y;
        off.pz = swing * 0.012;
        off.rx = swing * 0.04 + sway.y * 1.5 + (onGround ? 0 : 0.12);
        off.ry = sway.x * 1.5;
        off.fidget = state === 'idle' ? 1 : 0.3;
        off.t = t;
        applyArm(a, off);

        // Rune di bracer bersinar sesuai warna sihir aktif
        const glow = state !== 'idle' && sp ? 3 + Math.sin(t * 10) * 0.5 : 0.6 + Math.sin(t * 2 + s) * 0.2;
        a.runeMat.emissive.lerp(_c.set(sp ? sp.color : 0x3ad7ff), k);
        a.runeMat.emissiveIntensity += (glow - a.runeMat.emissiveIntensity) * k;
      }
    },
  };
}
