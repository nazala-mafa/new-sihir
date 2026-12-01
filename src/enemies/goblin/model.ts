import * as THREE from 'three';
import type { GoblinType } from '../../core/types';
import { GOB_TYPES } from './types';

// --- Goblin: rig prosedural (setiap sendi = Group yang diputar) ---

/** Nama sendi rig goblin. */
export type JointName =
  | 'body' | 'hips' | 'spine' | 'neck' | 'head' | 'jaw'
  | 'earL' | 'earR'
  | 'lSh' | 'lEl' | 'lWr' | 'rSh' | 'rEl' | 'rWr'
  | 'lTh' | 'lKn' | 'lFt' | 'rTh' | 'rKn' | 'rFt';

export type GoblinJoints = Record<JointName, THREE.Group>;

export interface GoblinModel {
  readonly root: THREE.Group;
  /** Sendi; `userData.y0` = posisi Y awal (untuk kanal `py`). */
  readonly joints: GoblinJoints;
  /** Material kulit milik goblin ini (emissive dipakai untuk kilatan kena). */
  readonly skin: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  /** Pentungan (sumbu +Z dari genggaman), child tangan kanan. */
  readonly club: THREE.Group;
  /** Ujung pentungan — titik hantaman. */
  readonly tip: THREE.Object3D;
}

type Vec3T = [number, number, number];

// Geometri & material bersama semua goblin
const S1 = new THREE.SphereGeometry(1, 18, 14);
const CONE = new THREE.ConeGeometry(1, 1, 10);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const capCache: Record<string, THREE.CapsuleGeometry> = {};
const CAP = (r: number, l: number): THREE.CapsuleGeometry =>
  (capCache[r + ':' + l] ||= new THREE.CapsuleGeometry(r, l, 4, 10));
const CLUB_HEAD = new THREE.CylinderGeometry(0.075, 0.042, 0.26, 12);
const GRIP = new THREE.TorusGeometry(0.024, 0.007, 6, 12);
const gm = {
  cloth: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.95 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.8 }),
  eye: new THREE.MeshBasicMaterial({ color: 0xffd23a }),
  pupil: new THREE.MeshBasicMaterial({ color: 0x140a00 }),
  tooth: new THREE.MeshStandardMaterial({ color: 0xeee2c0, roughness: 0.4 }),
  mouth: new THREE.MeshBasicMaterial({ color: 0x2a0806 }),
  nail: new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.5 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.85 }),
  club: new THREE.MeshStandardMaterial({ color: 0x3faa36, roughness: 0.65, emissive: 0x0d3008 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x9be35a, roughness: 0.5, emissive: 0x1a4010 }),
};

/** Membangun model goblin (belum ditambahkan ke scene). Skala root = skala jenis. */
export function makeGoblinModel(type: GoblinType): GoblinModel {
  const T = GOB_TYPES[type];
  const skin = new THREE.MeshStandardMaterial({ color: T.skin, roughness: 0.72 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.skin).multiplyScalar(0.5), roughness: 0.8 });
  const j: Partial<GoblinJoints> = {};
  const grp = (name: JointName, parent: THREE.Object3D, p: Vec3T): THREE.Group => {
    const g = new THREE.Group(); g.position.set(...p); g.userData.y0 = p[1];
    parent.add(g); j[name] = g; return g;
  };
  const mk = (
    geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, p: Vec3T,
    s?: Vec3T | null, r?: Vec3T | null, shadow = false,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...p);
    if (s) m.scale.set(...s);
    if (r) m.rotation.set(...r);
    m.castShadow = shadow; parent.add(m); return m;
  };
  const root = new THREE.Group();
  const body = grp('body', root, [0, 0, 0]);
  const hips = grp('hips', body, [0, 0.42, 0]);
  mk(S1, skin, hips, [0, 0.02, 0], [0.13, 0.1, 0.11], null, true);
  mk(S1, gm.cloth, hips, [0, -0.02, 0], [0.145, 0.075, 0.125]);
  mk(S1, gm.strap, hips, [0, 0.035, 0], [0.142, 0.022, 0.123]);
  mk(BOX, gm.cloth, hips, [0, -0.1, 0.1], [0.13, 0.15, 0.015], [0.12, 0, 0]);
  mk(BOX, gm.cloth, hips, [0, -0.1, -0.1], [0.13, 0.13, 0.015], [-0.12, 0, 0]);
  const spine = grp('spine', hips, [0, 0.05, 0]);
  mk(S1, skin, spine, [0, 0.12, 0.025], [0.165, 0.175, 0.15], null, true);
  mk(S1, skin, spine, [0, 0.235, -0.005], [0.18, 0.1, 0.12], null, true);
  mk(BOX, gm.strap, spine, [0, 0.16, 0], [0.03, 0.34, 0.31], [0, 0, 0.75]);
  const neck = grp('neck', spine, [0, 0.29, 0.02]);
  mk(CAP(0.05, 0.05), skin, neck, [0, 0.04, 0]);
  const head = grp('head', neck, [0, 0.13, 0.03]);
  mk(S1, skin, head, [0, 0, 0], [0.15, 0.135, 0.145], null, true);
  mk(S1, skin, head, [0, -0.04, 0.08], [0.11, 0.075, 0.085]);
  mk(CONE, skin, head, [0, -0.01, 0.19], [0.032, 0.12, 0.03], [Math.PI / 2 + 0.35, 0, 0]);
  mk(BOX, dark, head, [0, 0.05, 0.118], [0.19, 0.03, 0.05], [-0.25, 0, 0]);
  for (const s of [-1, 1]) {
    mk(S1, gm.eye, head, [s * 0.055, 0.017, 0.122], [0.03, 0.022, 0.02]);
    mk(S1, gm.pupil, head, [s * 0.055, 0.017, 0.139], [0.009, 0.016, 0.006]);
    const ear = grp(s > 0 ? 'earL' : 'earR', head, [s * 0.13, 0.025, -0.01]);
    const er: Vec3T = [0, 0, -s * (Math.PI / 2 - 0.35)];
    mk(CONE, skin, ear, [s * 0.095, 0.035, -0.02], [0.05, 0.21, 0.016], er);
    mk(CONE, dark, ear, [s * 0.09, 0.033, -0.01], [0.03, 0.15, 0.01], er);
  }
  mk(S1, gm.mouth, head, [0, -0.065, 0.09], [0.07, 0.02, 0.05]);
  const jaw = grp('jaw', head, [0, -0.06, 0.02]);
  mk(S1, skin, jaw, [0, -0.022, 0.065], [0.095, 0.04, 0.075]);
  for (const s of [-1, 1]) mk(CONE, gm.tooth, jaw, [s * 0.045, 0.02, 0.115], [0.012, 0.04, 0.012]);
  for (const s of [1, -1]) { // lengan (s=+1 kiri goblin, di +X)
    const L = s > 0 ? 'l' : 'r';
    const sh = grp(`${L}Sh`, spine, [s * 0.175, 0.24, 0]);
    mk(S1, skin, sh, [0, 0, 0], [0.06, 0.06, 0.06]);
    mk(CAP(0.045, 0.11), skin, sh, [0, -0.095, 0], null, null, true);
    const el = grp(`${L}El`, sh, [0, -0.19, 0]);
    mk(CAP(0.04, 0.12), skin, el, [0, -0.085, 0]);
    const hand = grp(`${L}Wr`, el, [0, -0.18, 0]);
    mk(S1, skin, hand, [0, 0, 0.01], [0.05, 0.055, 0.05]);
    for (let k = -1; k <= 1; k++) mk(CONE, gm.nail, hand, [k * 0.022, -0.045, 0.035], [0.008, 0.025, 0.008], [Math.PI, 0, 0]);
  }
  for (const s of [1, -1]) { // kaki
    const L = s > 0 ? 'l' : 'r';
    const th = grp(`${L}Th`, hips, [s * 0.08, -0.02, 0]);
    mk(CAP(0.055, 0.1), skin, th, [0, -0.095, 0], null, null, true);
    const kn = grp(`${L}Kn`, th, [0, -0.19, 0]);
    mk(CAP(0.045, 0.11), skin, kn, [0, -0.09, 0], null, null, true);
    const ft = grp(`${L}Ft`, kn, [0, -0.19, 0]);
    mk(S1, skin, ft, [0, -0.005, 0.045], [0.055, 0.03, 0.1]);
    for (let k = -1; k <= 1; k++) mk(CONE, gm.nail, ft, [k * 0.025, -0.01, 0.145], [0.01, 0.03, 0.01], [Math.PI / 2, 0, 0]);
  }
  const joints = j as GoblinJoints; // semua sendi sudah dibuat di atas

  // Pentungan hijau (sumbu +Z dari genggaman)
  const club = new THREE.Group();
  joints.rWr.add(club);
  mk(CAP(0.02, 0.3), gm.wood, club, [0, 0, 0.1], null, [Math.PI / 2, 0, 0]);
  mk(GRIP, gm.strap, club, [0, 0, 0.0]);
  mk(GRIP, gm.strap, club, [0, 0, 0.05]);
  mk(CLUB_HEAD, gm.club, club, [0, 0, 0.36], null, [Math.PI / 2, 0, 0], true);
  mk(S1, gm.club, club, [0, 0, 0.49], [0.075, 0.075, 0.04]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    mk(CONE, gm.knob, club, [Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.33 + (k % 2) * 0.09], [0.018, 0.05, 0.018], [0, 0, a - Math.PI / 2]);
  }
  const tip = new THREE.Object3D(); tip.position.z = 0.45; club.add(tip);

  root.scale.setScalar(T.scale);
  return { root, joints, skin, dark, club, tip };
}
