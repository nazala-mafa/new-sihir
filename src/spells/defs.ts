import type { SpellDef, SpellId } from '../core/types';

/** Definisi kemampuan, urutan HUD: C, Q, E, Z, X. */
export const SPELL_DEFS: readonly SpellDef[] = [
  { id: 'barrier', code: 'KeyC', key: 'C', name: 'Perisai', icon: '⬢', color: '#45ffd2', cd: 12, readyDelay: 0.3, release: 0.12, hold: 0.25, castTime: 0.5,
    ready: { R: 'barrierReady', L: 'barrierReady' }, cast: { R: 'barrierCast', L: 'barrierCast' } },
  { id: 'fire', code: 'KeyQ', key: 'Q', name: 'Bola Api', icon: '✹', color: '#ff7a2a', cd: 2.5, readyDelay: 0.25, release: 0.08, hold: 0.2, castTime: 0.42,
    ready: { R: 'fireReady', L: 'lowered' }, cast: { R: 'fireThrow', L: 'lowered' } },
  { id: 'bolt', code: 'KeyE', key: 'E', name: 'Petir', icon: 'ϟ', color: '#5ec8ff', cd: 4, readyDelay: 0.25, release: 0.06, hold: 0.22, castTime: 0.45,
    ready: { R: 'lowered', L: 'boltReady' }, cast: { R: 'lowered', L: 'boltCast' } },
  { id: 'tsunami', code: 'KeyZ', key: 'Z', name: 'Tsunami', icon: '≋', color: '#2fa8ff', cd: 15, readyDelay: 0.45, release: 0.12, hold: 0.3, castTime: 0.6,
    ready: { R: 'tsunamiReady', L: 'tsunamiReady' }, cast: { R: 'tsunamiCast', L: 'tsunamiCast' } },
  { id: 'nova', code: 'KeyX', key: 'X', name: 'Nova', icon: '✦', color: '#c06bff', cd: 25, readyDelay: 0.9, release: 0.1, hold: 0.28, castTime: 0.6,
    ready: { R: 'novaReady', L: 'novaReady' }, cast: { R: 'novaCast', L: 'novaCast' } },
];

/** Cari definisi berdasarkan KeyboardEvent.code. */
export const spellByCode = (code: string): SpellDef | undefined => SPELL_DEFS.find((s) => s.code === code);

/** Nada suara saat sihir disiapkan. */
export const EQUIP_FREQ: Readonly<Record<SpellId, number>> = { fire: 420, bolt: 700, barrier: 330, nova: 220, tsunami: 260 };
