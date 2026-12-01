import type { SpellDef, SpellId, SpellState } from '../core/types';

/** State mesin sihir yang dibagi antara spellSystem dan efek tangan (internal slice sihir). */
export interface SpellRuntime {
  state: SpellState;
  active: SpellDef | null;
  equipT: number;
  castT: number;
  /** Efek sihir sudah dilepas pada cast yang sedang berjalan. */
  released: boolean;
  /** Klik terlalu cepat → cast dieksekusi saat siap. */
  queuedCast: boolean;
}

/** Kadar efek di tangan per sihir (0..1). */
export type HandFxAmounts = Record<SpellId, number>;
