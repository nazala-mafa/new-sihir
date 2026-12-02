import type { PoseName, Side } from '../../core/types';

// ================== POSE TANGAN ==================
// Pose ditulis untuk tangan KANAN (ruang kamera); tangan kiri otomatis dicerminkan.
// pos: posisi pergelangan, rot: [pitch, yaw, roll] lengan bawah, wrist: [tekuk, deviasi]
// jari: [pangkal, tengah, ujung] (radian lipatan) — jempol: [metakarpal, proksimal, distal, oposisi]

export type HandShapeName = 'relaxed' | 'hold' | 'open' | 'claw' | 'point2' | 'cup' | 'fist';

type Vec3 = readonly [number, number, number];
type Vec4 = readonly [number, number, number, number];

export interface HandShape {
  readonly thumb: Vec4;
  readonly index: Vec3;
  readonly middle: Vec3;
  readonly ring: Vec3;
  readonly pinky: Vec3;
  readonly spread: number;
}

export interface ArmPose {
  readonly pos: Vec3;
  readonly rot: Vec3;
  readonly wrist: readonly [number, number];
  readonly hand: HandShapeName;
}

export const HANDS: Readonly<Record<HandShapeName, HandShape>> = {
  relaxed: { thumb: [0.15, 0.15, 0.1, 0.1], index: [0.2, 0.3, 0.15], middle: [0.25, 0.38, 0.2], ring: [0.3, 0.45, 0.25], pinky: [0.38, 0.5, 0.25], spread: 0.05 },
  hold:    { thumb: [0.2, 0.25, 0.2, 0.35], index: [0.4, 0.45, 0.3], middle: [0.45, 0.5, 0.3], ring: [0.5, 0.55, 0.32], pinky: [0.55, 0.55, 0.3], spread: 0.3 },
  open:    { thumb: [-0.15, 0, 0, -0.2], index: [-0.05, 0.02, 0], middle: [-0.05, 0.02, 0], ring: [0, 0.05, 0], pinky: [0.05, 0.05, 0], spread: 0.4 },
  claw:    { thumb: [0.2, 0.4, 0.4, 0.2], index: [0.35, 0.8, 0.6], middle: [0.35, 0.85, 0.6], ring: [0.4, 0.85, 0.6], pinky: [0.45, 0.85, 0.6], spread: 0.45 },
  point2:  { thumb: [0.5, 0.45, 0.3, 0.55], index: [0, 0.02, 0], middle: [0.02, 0.04, 0], ring: [1.45, 1.6, 0.9], pinky: [1.45, 1.6, 0.9], spread: 0.08 },
  cup:     { thumb: [0.1, 0.2, 0.15, 0.3], index: [0.3, 0.5, 0.35], middle: [0.35, 0.55, 0.35], ring: [0.4, 0.55, 0.35], pinky: [0.45, 0.55, 0.3], spread: 0.15 },
  fist:    { thumb: [0.6, 0.6, 0.5, 0.6], index: [1.5, 1.6, 1.0], middle: [1.5, 1.6, 1.0], ring: [1.5, 1.6, 1.0], pinky: [1.5, 1.6, 1.0], spread: 0 },
};

export const ARMS: Readonly<Record<PoseName, ArmPose>> = {
  idle:         { pos: [0.25, -0.28, -0.38], rot: [0.38, 0.22, -0.85], wrist: [0.12, 0.1], hand: 'relaxed' },
  lowered:      { pos: [0.24, -0.38, -0.32], rot: [0.3, 0.2, -0.75], wrist: [0.05, 0.1], hand: 'relaxed' },
  fireReady:    { pos: [0.17, -0.2, -0.42], rot: [0.3, 0.3, -2.75], wrist: [0.35, 0], hand: 'hold' },
  fireThrow:    { pos: [0.09, -0.11, -0.56], rot: [0.2, 0.15, -1.25], wrist: [1.05, 0], hand: 'open' },
  boltReady:    { pos: [0.17, -0.19, -0.4], rot: [0.28, 0.28, -1.45], wrist: [0.05, -0.1], hand: 'point2' },
  boltCast:     { pos: [0.08, -0.12, -0.56], rot: [0.08, 0.12, -1.5], wrist: [0, -0.05], hand: 'point2' },
  barrierReady: { pos: [0.19, -0.21, -0.38], rot: [0.45, 0.3, -0.45], wrist: [0.55, 0], hand: 'claw' },
  barrierCast:  { pos: [0.2, -0.13, -0.53], rot: [0.15, 0.1, -0.25], wrist: [1.2, 0], hand: 'open' },
  novaReady:    { pos: [0.12, -0.18, -0.4], rot: [0.5, 0.55, -1.5], wrist: [0.15, 0], hand: 'cup' },
  novaCast:     { pos: [0.07, -0.1, -0.55], rot: [0.15, 0.12, -0.3], wrist: [1.2, 0], hand: 'open' },
  // Tsunami: kedua tangan rendah menghimpun air (telapak ke bawah), lalu didorong maju-naik
  tsunamiReady: { pos: [0.2, -0.3, -0.36], rot: [0.1, 0.3, -0.3], wrist: [-0.35, 0], hand: 'claw' },
  tsunamiCast:  { pos: [0.18, -0.08, -0.56], rot: [0.35, 0.12, -0.2], wrist: [1.0, 0], hand: 'open' },
};

/**
 * Tata letak vektor pose (25 float):
 * [0..2] posisi pergelangan, [3..5] rotasi lengan bawah, [6..7] tekuk/deviasi pergelangan,
 * [8..11] jempol, [12..14] telunjuk, [15..17] tengah, [18..20] manis, [21..23] kelingking, [24] rentang jari.
 */
export const POSE_LEN = 25;

/** Kemas pose bernama menjadi vektor datar; side -1 mencerminkan untuk tangan kiri. */
export function packPose(name: PoseName, side: 1 | -1): Float32Array {
  const a = ARMS[name], h = HANDS[a.hand], o = new Float32Array(POSE_LEN);
  o.set([a.pos[0] * side, a.pos[1], a.pos[2], a.rot[0], a.rot[1] * side, a.rot[2] * side, a.wrist[0], a.wrist[1] * side], 0);
  o.set(h.thumb, 8); o.set(h.index, 12); o.set(h.middle, 15); o.set(h.ring, 18); o.set(h.pinky, 21);
  o[24] = h.spread;
  return o;
}

function buildPoses(): Record<PoseName, Record<Side, Float32Array>> {
  const out = {} as Record<PoseName, Record<Side, Float32Array>>;
  for (const k of Object.keys(ARMS) as PoseName[]) out[k] = { R: packPose(k, 1), L: packPose(k, -1) };
  return out;
}

/** Semua pose yang sudah dikemas per sisi tangan. */
export const POSES: Readonly<Record<PoseName, Readonly<Record<Side, Float32Array>>>> = buildPoses();
