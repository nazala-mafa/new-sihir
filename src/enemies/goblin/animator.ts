import type * as THREE from 'three';
import type { GoblinState } from '../../core/types';
import type { GoblinJoints, JointName } from './model';
import type { GoblinTypeDef } from './types';

type Channel = 'x' | 'y' | 'z' | 'py';

// Pose dasar (radian). Hadap goblin = +Z. Bahu x<0 = lengan ke depan/atas; lutut x>0 = menekuk.
// Kanal `py` = offset posisi Y sendi; selain itu = rotasi pada sumbu tsb.
export const GOB_BASE = {
  'body.x': 0, 'body.py': 0, 'hips.py': 0, 'hips.y': 0, 'hips.z': 0,
  'spine.x': 0.15, 'spine.y': 0, 'spine.z': 0, 'neck.x': -0.1, 'neck.y': 0, 'neck.z': 0, 'jaw.x': 0.05,
  'earL.z': 0, 'earR.z': 0, 'earL.x': 0, 'earR.x': 0,
  'lSh.x': 0.05, 'lSh.z': 0.15, 'lEl.x': -0.35, 'rSh.x': -0.25, 'rSh.z': -0.15, 'rEl.x': -0.5, 'rWr.x': 0.9,
  'lTh.x': -0.1, 'lTh.z': 0.05, 'lKn.x': 0.22, 'lFt.x': 0, 'rTh.x': -0.1, 'rTh.z': -0.05, 'rKn.x': 0.22, 'rFt.x': 0,
} satisfies Partial<Record<`${JointName}.${Channel}`, number>>;

export type GoblinPoseKey = keyof typeof GOB_BASE;
export type GoblinPose = Record<GoblinPoseKey, number>;

export const GK = Object.keys(GOB_BASE) as GoblinPoseKey[];
const GK_SPLIT = GK.map((k) => k.split('.') as [JointName, Channel]);
const BX = GK.indexOf('body.x'), BPY = GK.indexOf('body.py');

/** Data goblin yang dibaca/ditulis animator. */
export interface GoblinAnimState {
  readonly T: GoblinTypeDef;
  readonly joints: GoblinJoints;
  readonly root: THREE.Group;
  /** Pose target (dipakai ulang tiap frame). */
  readonly o: GoblinPose;
  /** Pose saat ini (dihaluskan menuju `o`), urutan = GK. */
  readonly cur: Float32Array;
  state: GoblinState;
  t: number;
  phase: number;
  moveW: number;
  runW: number;
  seed: number;
  hitSide: number;
  yaw: number;
}

/** Pose awal untuk `cur`. */
export function basePoseArray(): Float32Array {
  const cur = new Float32Array(GK.length);
  GK.forEach((k, i) => (cur[i] = GOB_BASE[k]));
  return cur;
}

const set = (o: GoblinPose, p: Partial<GoblinPose>): void => { Object.assign(o, p); };

// --- Animasi: lapisan diam + jalan/lari, lalu ditimpa pose aksi ---
export function goblinPose(g: GoblinAnimState, t: number): GoblinPose {
  const o = Object.assign(g.o, GOB_BASE);
  const ph = g.phase, sn = Math.sin(ph), cs = Math.cos(ph), m = g.moveW, r = g.runW;
  const A = (w: number, rv: number): number => (w + (rv - w) * r) * m;
  // Diam: napas, menoleh mencari mangsa, telinga berkedut, pentungan diayun pelan
  const br = Math.sin(t * 2.4 + g.seed);
  o['spine.x'] += 0.035 * br; o['hips.py'] += 0.006 * br;
  o['neck.y'] = Math.sin(t * 0.7 + g.seed) * 0.45 * (1 - m);
  const twitch = Math.max(0, Math.sin(t * 1.3 + g.seed * 3)) ** 12 * 0.5;
  o['earL.z'] += 0.08 * Math.sin(t * 3 + g.seed) + twitch;
  o['earR.z'] -= 0.08 * Math.sin(t * 3.3 + g.seed) + twitch;
  o['rWr.x'] += Math.sin(t * 1.9 + g.seed) * 0.12 * (1 - m);
  // Jalan ↔ lari (dicampur berdasarkan kecepatan)
  if (m > 0.001) {
    o['lTh.x'] += -sn * A(0.5, 0.95); o['rTh.x'] += sn * A(0.5, 0.95);
    o['lKn.x'] += Math.max(0, cs) * A(0.8, 1.5); o['rKn.x'] += Math.max(0, -cs) * A(0.8, 1.5);
    o['hips.py'] += Math.abs(cs) * A(0.03, 0.06) - A(0.015, 0.07);
    o['hips.z'] += sn * A(0.07, 0.04); o['hips.y'] += sn * A(0.16, 0.22); o['spine.y'] -= sn * A(0.2, 0.28);
    o['spine.x'] += A(0.06, 0.4); o['neck.x'] -= A(0.06, 0.38); o['neck.z'] = -sn * A(0.06, 0.04);
    o['lSh.x'] += sn * A(0.45, 0.95); o['lEl.x'] -= A(0.15, 1.15);
    // Jalan: pentungan terayun di samping. Lari: pentungan diangkat ke bahu.
    o['rSh.x'] += -sn * 0.25 * m * (1 - r) + (-1.75 + sn * 0.15) * r * m;
    o['rSh.z'] -= 0.15 * r * m; o['rEl.x'] -= 1.0 * r * m;
    o['earL.x'] = o['earR.x'] = -0.35 * r * m;
    o['earL.z'] += Math.sin(ph * 2) * A(0.06, 0.2); o['earR.z'] -= Math.sin(ph * 2) * A(0.06, 0.2);
    o['jaw.x'] += 0.15 * r * m;
  }
  if (g.state === 'emerge') {
    if (g.t < 0.9) { // merangkak keluar dari gua
      const c = Math.sin(g.t * 12);
      set(o, {
        'hips.py': -0.16, 'spine.x': 0.95, 'neck.x': -0.65, 'jaw.x': 0.2, 'earL.x': -0.4, 'earR.x': -0.4,
        'lSh.x': -1.2 + c * 0.35, 'rSh.x': -1.0 - c * 0.35, 'lEl.x': -0.3, 'rEl.x': -0.4,
        'lTh.x': -0.9 - c * 0.25, 'rTh.x': -0.9 + c * 0.25, 'lKn.x': 1.4, 'rKn.x': 1.4,
      });
    } else { // berdiri lalu meraung sambil mengangkat pentungan
      set(o, {
        'spine.x': -0.3, 'neck.x': -0.5, 'neck.y': Math.sin(t * 45) * 0.06, 'jaw.x': 0.75,
        'lSh.x': -2.5, 'lSh.z': 0.65, 'rSh.x': -2.9, 'rSh.z': -0.45, 'lEl.x': -0.4, 'rEl.x': -0.5, 'rWr.x': 0.3,
        'lTh.x': -0.25, 'rTh.x': 0.15, 'lKn.x': 0.35, 'rKn.x': 0.3, 'earL.z': 0.35, 'earR.z': -0.35, 'hips.py': -0.03,
      });
    }
  } else if (g.state === 'attack') {
    const a = g.t * g.T.atkSpeed;
    if (a < 0.38) { // ancang-ancang: badan memutar, pentungan ke belakang kepala
      set(o, {
        'spine.x': -0.2, 'spine.y': 0.4, 'neck.x': 0.05, 'neck.y': -0.3, 'jaw.x': 0.45,
        'rSh.x': -3.3, 'rSh.z': -0.35, 'rEl.x': -1.0, 'rWr.x': 0.3, 'lSh.x': -0.8, 'lSh.z': 0.45, 'lEl.x': -0.5,
        'lTh.x': -0.45, 'rTh.x': 0.35, 'lKn.x': 0.45, 'rKn.x': 0.35, 'hips.py': -0.05, 'hips.y': 0.25,
        'earL.x': -0.3, 'earR.x': -0.3,
      });
    } else if (a < 0.58) { // hantaman: pentungan melengkung dari atas ke depan-bawah
      set(o, {
        'spine.x': 0.6, 'spine.y': -0.35, 'neck.x': 0.25, 'neck.y': 0.2, 'jaw.x': 0.7,
        'rSh.x': -0.15, 'rSh.z': -0.1, 'rEl.x': -0.15, 'rWr.x': 0.95, 'lSh.x': 0.5, 'lSh.z': 0.35, 'lEl.x': -0.3,
        'lTh.x': -0.6, 'rTh.x': 0.45, 'lKn.x': 0.7, 'rKn.x': 0.3, 'hips.py': -0.11, 'hips.y': -0.25,
      });
    } else { // pulih ke kuda-kuda
      set(o, {
        'spine.x': 0.35, 'neck.x': 0, 'jaw.x': 0.2, 'rSh.x': -0.5, 'rEl.x': -0.5, 'rWr.x': 0.9,
        'lTh.x': -0.35, 'rTh.x': 0.2, 'lKn.x': 0.45, 'rKn.x': 0.3, 'hips.py': -0.06,
      });
    }
  } else if (g.state === 'hit') { // terhentak ke belakang
    set(o, {
      'spine.x': -0.5, 'spine.z': 0.3 * g.hitSide, 'neck.x': -0.55, 'neck.y': 0.3 * g.hitSide, 'jaw.x': 0.7,
      'lSh.x': -0.7, 'lSh.z': 0.9, 'rSh.x': -0.9, 'rSh.z': -0.8, 'lEl.x': -0.6, 'rEl.x': -0.6,
      'hips.py': -0.04, 'lTh.x': -0.35, 'rTh.x': 0.25, 'lKn.x': 0.4, 'rKn.x': 0.35, 'earL.x': -0.6, 'earR.x': -0.6,
    });
  } else if (g.state === 'dead') { // tumbang lemas
    set(o, {
      'spine.x': -0.35, 'neck.x': -0.4, 'neck.y': 0.5 * g.hitSide, 'jaw.x': 0.8,
      'lSh.x': -2.4, 'lSh.z': 1.0, 'rSh.x': -2.2, 'rSh.z': -1.1, 'lEl.x': -0.2, 'rEl.x': -0.3,
      'lTh.x': -0.5, 'rTh.x': -0.2, 'lKn.x': 0.9, 'rKn.x': 0.5, 'earL.z': -0.3, 'earR.z': 0.3, 'hips.py': 0,
    });
    const f = Math.min(1, g.t / 0.5); // jatuh dipercepat gravitasi + pantulan kecil
    let fall = f * f * 1.45;
    if (g.t > 0.5) fall -= Math.sin(Math.min(1, (g.t - 0.5) / 0.25) * Math.PI) * 0.12;
    o['body.x'] = -fall;
    o['body.py'] = -0.06 * f - Math.max(0, (g.t - 2.6) / 1.2) * 0.6;
  }
  if (g.state !== 'dead') { // telapak kaki tetap rata dengan tanah
    o['lFt.x'] = -(o['lTh.x'] + o['lKn.x']) * 0.85;
    o['rFt.x'] = -(o['rTh.x'] + o['rKn.x']) * 0.85;
  }
  return o;
}

/** Haluskan `cur` menuju pose target `o` dengan laju `rate`, lalu terapkan ke sendi. */
export function applyPose(g: GoblinAnimState, dt: number, rate: number): void {
  const o = g.o, k = 1 - Math.exp(-rate * dt);
  if (g.state === 'dead') { g.cur[BX] = o['body.x']; g.cur[BPY] = o['body.py']; }
  for (let i = 0; i < GK.length; i++) {
    g.cur[i] += (o[GK[i]] - g.cur[i]) * k;
    const [jn, pr] = GK_SPLIT[i], jt = g.joints[jn];
    if (pr === 'py') jt.position.y = (jt.userData.y0 as number) + g.cur[i]; else jt.rotation[pr] = g.cur[i];
  }
  g.root.rotation.y = g.yaw;
}
