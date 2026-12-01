import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Arm } from '../../core/types';
import type { ViewmodelMaterials } from './materials';

// ================== RIG LENGAN + TANGAN ==================

export type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export const FINGER_JOINTS: Readonly<Record<Finger, readonly string[]>> = {
  thumb: ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'],
  index: ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'],
  middle: ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'],
  ring: ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'],
  pinky: ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'],
};

const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
/** Quaternion istirahat tiap tulang jari (pengganti userData.rest lama). */
const restOf = new WeakMap<THREE.Object3D, THREE.Quaternion>();

export interface HandRig {
  readonly root: THREE.Group;
  readonly wrist: THREE.Object3D;
  readonly chains: Readonly<Record<Finger, THREE.Object3D[]>>;
  readonly prefix: 'r' | 'l';
}

/** Lengan lengkap: kelompok (pergelangan + orientasi lengan bawah), pivot pergelangan, rig tangan, rune. */
export interface ArmRig extends Arm {
  readonly group: THREE.Group;
  readonly wristPivot: THREE.Group;
  readonly hand: HandRig;
  readonly runeMat: THREE.MeshStandardMaterial;
  /** Vektor pose saat ini (POSE_LEN float), di-lerp menuju pose target. */
  readonly cur: Float32Array;
}

/** Offset tambahan per frame (sway, ayunan jalan, napas) + jentik jari saat diam. */
export interface ArmOffset {
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  fidget: number;
  t: number;
}

function ellipseScale<G extends THREE.BufferGeometry>(geo: G): G { geo.scale(1.22, 0.86, 1); return geo; }

export function buildForearm(mats: ViewmodelMaterials, runeMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Lengan bawah (kulit) dari pergelangan (z=0) ke arah siku (+z)
  const prof = ([[0.0255, -0.01], [0.027, 0.02], [0.031, 0.07], [0.037, 0.14], [0.042, 0.21], [0.045, 0.28], [0.045, 0.36], [0.043, 0.5]] as const)
    .map(([r, y]) => new THREE.Vector2(r, y));
  const skinGeo = ellipseScale(new THREE.LatheGeometry(prof, 32).rotateX(Math.PI / 2));
  g.add(new THREE.Mesh(skinGeo, mats.skin));
  // Bracer kulit dengan cincin logam dan rune bercahaya
  const brGeo = ellipseScale(new THREE.CylinderGeometry(0.0375, 0.0315, 0.095, 32, 1, true).rotateX(Math.PI / 2));
  const bracer = new THREE.Mesh(brGeo, mats.leather);
  bracer.position.z = 0.055;
  g.add(bracer);
  for (const [z, r] of [[0.009, 0.0318], [0.101, 0.0378]] as const) {
    const ring = new THREE.Mesh(ellipseScale(new THREE.TorusGeometry(r, 0.0026, 8, 40)), mats.metal);
    ring.position.z = z; g.add(ring);
  }
  const rune = new THREE.Mesh(ellipseScale(new THREE.CylinderGeometry(0.0352, 0.0345, 0.01, 40, 1, true).rotateX(Math.PI / 2)), runeMat);
  rune.position.z = 0.05; g.add(rune);
  // Lengan baju
  const sleeve = new THREE.Mesh(ellipseScale(new THREE.CylinderGeometry(0.052, 0.049, 0.42, 28, 1, true).rotateX(Math.PI / 2)), mats.cloth);
  sleeve.position.z = 0.17 + 0.21; g.add(sleeve);
  const cuff = new THREE.Mesh(ellipseScale(new THREE.TorusGeometry(0.0495, 0.009, 10, 40)), mats.cuff);
  cuff.position.z = 0.17; g.add(cuff);
  return g;
}

export function rigHand(gltf: GLTF, side: 1 | -1, skinMat: THREE.Material): HandRig {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const prefix = side > 0 ? 'r' : 'l';
  const bone = (n: string): THREE.Object3D => {
    const b = root.getObjectByName(n);
    if (!b) throw new Error(`Tulang tangan tidak ditemukan: ${n}`);
    return b;
  };
  const wrist = bone('wrist');
  // Model WebXR menyimpan tulang secara datar → susun ulang jadi rantai agar jari bisa ditekuk (FK)
  const chains = {} as Record<Finger, THREE.Object3D[]>;
  for (const f of Object.keys(FINGER_JOINTS) as Finger[]) {
    let parent = wrist;
    chains[f] = FINGER_JOINTS[f].map((s) => {
      const b = bone(f === 'thumb' ? `thumb-${s}` : `${f}-finger-${s}`);
      parent.attach(b); parent = b;
      restOf.set(b, b.quaternion.clone());
      return b;
    });
  }
  // Geser model agar sendi pergelangan berada di titik asal
  root.updateMatrixWorld(true);
  root.applyMatrix4(wrist.matrixWorld.clone().invert());
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = skinMat; o.frustumCulled = false;
      o.castShadow = false; o.receiveShadow = false;
    }
  });
  return { root, wrist, chains, prefix };
}

const SPREAD = { index: 1, middle: 0.15, ring: -0.6, pinky: -1.2 } as const;
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

/** Terapkan vektor pose `a.cur` + offset ke lengan, pergelangan, dan tulang jari. */
export function applyArm(a: ArmRig, off: ArmOffset): void {
  const c = a.cur, s = a.side;
  a.group.position.set(c[0] + off.px, c[1] + off.py, c[2] + off.pz);
  a.group.rotation.set(c[3] + off.rx, c[4] + off.ry, c[5]);
  a.wristPivot.rotation.set(c[6], c[7], 0);
  const ch = a.hand.chains, idle = off.fidget;
  const set = (b: THREE.Object3D, fx: number, sy = 0): void => {
    b.quaternion.copy(restOf.get(b)!);
    if (sy) b.quaternion.multiply(_q.setFromAxisAngle(AY, sy));
    if (fx) b.quaternion.multiply(_q.setFromAxisAngle(AX, -fx));
  };
  // Jempol
  set(ch.thumb[0], c[8], c[11] * s);
  set(ch.thumb[1], c[9]);
  set(ch.thumb[2], c[10]);
  for (let f = 0; f < 4; f++) {
    const n = FINGERS[f], b = ch[n], o = 12 + f * 3;
    const fid = idle * Math.sin(off.t * 1.3 + f * 0.9) * 0.06;
    set(b[0], f >= 2 ? c[o] * 0.12 * (f - 1) : 0); // metakarpal manis & kelingking ikut melengkung
    set(b[1], c[o] + fid, c[24] * SPREAD[n] * s);
    set(b[2], c[o + 1] + fid);
    set(b[3], c[o + 2] + fid * 0.5);
  }
}
