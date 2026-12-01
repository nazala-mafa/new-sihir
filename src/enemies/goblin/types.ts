import type { GoblinType } from '../../core/types';

/** Statistik per jenis goblin. */
export interface GoblinTypeDef {
  readonly scale: number;
  readonly hp: number;
  /** Kecepatan jalan (m/dtk). */
  readonly walk: number;
  /** Kecepatan lari (m/dtk). */
  readonly run: number;
  /** Damage pentungan ke pemain. */
  readonly dmg: number;
  /** Pengali kecepatan animasi serangan. */
  readonly atkSpeed: number;
  /** Damage minimum yang membuat goblin terhentak. */
  readonly stagger: number;
  /** Warna kulit. */
  readonly skin: number;
  /** Mulai berlari bila jarak ke pemain di bawah ini. */
  readonly runDist: number;
}

export const GOB_TYPES: Readonly<Record<GoblinType, GoblinTypeDef>> = {
  grunt:  { scale: 1.1,  hp: 40,  walk: 1.5, run: 3.4, dmg: 10, atkSpeed: 1.0,  stagger: 10, skin: 0x7a9a3c, runDist: 8 },
  runner: { scale: 0.82, hp: 25,  walk: 4.5, run: 4.5, dmg: 7,  atkSpeed: 1.3,  stagger: 5,  skin: 0x93b04a, runDist: 99 },
  brute:  { scale: 1.4,  hp: 130, walk: 1.2, run: 2.6, dmg: 22, atkSpeed: 0.72, stagger: 45, skin: 0x5c7a32, runDist: 7 },
};
