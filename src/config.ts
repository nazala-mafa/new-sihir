// Semua angka penyetelan global. Nilai identik dengan versi satu-file sebelumnya.
export const ROOM_RADIUS = 20;
export const ROOM_HEIGHT = 10;
export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.4;
export const WALK_SPEED = 4;
export const RUN_SPEED = 7.5;
export const JUMP_VELOCITY = 5.5;
export const GRAVITY = 15;

/** Layer viewmodel (tangan) — digambar di pass kedua agar tidak menembus dinding. */
export const LAYER_VIEW = 1;

/** Model tangan ber-rig (25 tulang/tangan, standar WebXR, lisensi MIT). */
export const HAND_URL = 'https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/';

export const BARRIER_W = 6;
export const BARRIER_H = 3.2;

export const CAVE_Z = -18.7;
export const MAX_ALIVE_GOBLINS = 14;
export const PLAYER_START = { x: 0, y: 0, z: 8 } as const;
export const PLAYER_MAX_HP = 100;
