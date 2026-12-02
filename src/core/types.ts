/**
 * Kontrak antar-modul. Setiap sistem diimplementasikan di modulnya sendiri dan
 * hanya saling mengenal lewat antarmuka di file ini + GameContext.
 */
import type * as THREE from 'three';
import type { EventBus, GameEvents } from './events';

export type ModeId = 'training' | 'raid';
export type SpellId = 'fire' | 'bolt' | 'barrier' | 'nova' | 'tsunami';
export type GoblinType = 'grunt' | 'runner' | 'brute';
export type GoblinState = 'emerge' | 'chase' | 'attack' | 'hit' | 'dead';
export type Side = 'R' | 'L';
export type SpellState = 'idle' | 'ready' | 'casting';
export type PoseName =
  | 'idle' | 'lowered'
  | 'fireReady' | 'fireThrow'
  | 'boltReady' | 'boltCast'
  | 'barrierReady' | 'barrierCast'
  | 'novaReady' | 'novaCast'
  | 'tsunamiReady' | 'tsunamiCast';

type V3 = THREE.Vector3;

// ======================= core =======================

export interface Sfx {
  /** Membuat AudioContext. Harus dipanggil dari gestur pengguna (klik menu). */
  init(): void;
  equip(freq?: number): void;
  whoosh(): void;
  fire(): void;
  boom(scale?: number): void;
  zap(): void;
  barrier(): void;
  nova(): void;
  growl(v?: number): void;
  grunt(v?: number): void;
  squeal(v?: number): void;
  die(v?: number): void;
  thud(v?: number): void;
  hurt(): void;
  horn(): void;
  /** Deburan gelombang tsunami. */
  tsunami(): void;
  /** Cipratan air (gelombang menabrak dinding/perisai/target). */
  splash(v?: number): void;
  /** Volume berdasarkan jarak ke kamera, dibatasi 0.05..1 (1 - d/30). */
  volAt(p: V3): number;
}

export interface Input {
  readonly keys: Readonly<Record<string, boolean>>;
  readonly isLocked: boolean;
  lock(): void;
  unlock(): void;
  /** Mengembalikan akumulasi gerak mouse sejak panggilan terakhir lalu me-reset-nya. */
  consumeMouse(): { dx: number; dy: number };
  onLock(fn: () => void): void;
  onUnlock(fn: () => void): void;
  /** keydown non-repeat, hanya saat pointer terkunci. */
  onKey(fn: (code: string) => void): void;
  /** mousedown saat pointer terkunci: 0 = kiri, 2 = kanan. */
  onMouse(fn: (button: number) => void): void;
}

export interface RenderKit {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** Child kamera; induk kedua lengan (viewmodel). */
  readonly viewRoot: THREE.Group;
  /** Environment map PMREM (RoomEnvironment) untuk material viewmodel. */
  readonly envMap: THREE.Texture;
  /** Render dua pass: dunia (layer 0) lalu clearDepth lalu viewmodel (LAYER_VIEW). */
  render(): void;
  /** Menyesuaikan ukuran renderer & kamera; mengembalikan skala piksel untuk partikel. */
  resize(): number;
  /** drawingBufferHeight / (2 * tan(fov/2)) — skala ukuran titik partikel. */
  particleScale(): number;
}

// ======================= fx =======================

export interface ParticleSystem {
  emit(p: V3, v: V3, c0: THREE.Color, c1: THREE.Color, s0: number, s1: number, life: number, drag?: number, grav?: number): void;
  update(dt: number): void;
  setScale(s: number): void;
}

export interface LightPool {
  /** Ambil lampu titik dari kolam (4 lampu tetap, agar shader tidak dikompilasi ulang). */
  take(color: THREE.ColorRepresentation): THREE.PointLight;
  /** Lepaskan lampu; intensitasnya memudar dengan laju `fade`. */
  release(l: THREE.PointLight, fade?: number): void;
  update(dt: number): void;
}

export interface ExplodeOptions {
  scale?: number;
  c0?: THREE.Color;
  c1?: THREE.Color;
  spark?: THREE.Color;
  light?: THREE.ColorRepresentation;
  ring?: THREE.ColorRepresentation | null;
  /** Damage area (0 = tanpa damage). */
  dmg?: number;
  radius?: number;
}

export interface Fx {
  readonly world: ParticleSystem;
  readonly view: ParticleSystem;
  readonly lights: LightPool;
  glowSprite(color: THREE.ColorRepresentation, size: number, layer: number): THREE.Sprite;
  addDecal(point: V3, normal: V3, size: number): void;
  explode(point: V3, normal: V3, opts?: ExplodeOptions): void;
  setScale(s: number): void;
  /** Partikel dunia & view, pudar lampu, pudar decal, gelombang kejut. */
  update(dt: number): void;
  /** Hapus decal & gelombang kejut (saat ganti mode). */
  clear(): void;
}

// ======================= dunia & combat =======================

export interface Arena {
  readonly floor: THREE.Mesh;
  readonly wall: THREE.Mesh;
  readonly ceiling: THREE.Mesh;
}

/** Sesuatu yang bisa dibidik / dikenai sihir (goblin, kristal). */
export interface Damageable {
  readonly kind: 'goblin' | 'crystal';
  readonly alive: boolean;
  /** Ikut terkena petir berantai. */
  readonly chainable: boolean;
  /** Terkena damage area ledakan. */
  readonly splash: boolean;
  /** Posisi akar (kaki / pusat kristal) — untuk jarak rantai petir. */
  readonly position: V3;
  /** Jari-jari tubuh di bidang XZ yang tidak bisa ditembus pemain (0 = bisa ditembus). */
  readonly bodyRadius: number;
  /** Jari-jari tambahan untuk tabrakan proyektil (ditambah r proyektil). */
  readonly hitRadius: number;
  center(out: V3): V3;
  /** Jarak titik ke volume tubuh (goblin: sumbu kapsul; kristal: pusat). */
  hitDistance(p: V3): number;
  /** Jarak sepanjang ray jika kena, selain itu null. */
  raycast(ray: THREE.Ray): number | null;
  damage(amount: number, impulse: V3 | null): void;
}

export interface AimHit {
  point: V3;
  normal: V3;
  surface: 'floor' | 'wall' | 'ceiling' | 'barrier' | 'target' | 'none';
  target: Damageable | null;
}

export interface Combat {
  /** Daftarkan sumber target (dipanggil sekali per sistem). */
  register(provider: () => Iterable<Damageable>): void;
  /** Semua target yang masih hidup. */
  targets(): Damageable[];
  /** Raycast dari tengah layar ke lantai/dinding/langit-langit/perisai/target terdekat. */
  aim(maxDist?: number): AimHit;
  /** Ray terakhir yang dipakai aim(). */
  readonly ray: THREE.Ray;
  damageRadius(point: V3, radius: number, dmg: number, knock: number): void;
  /** Target pertama yang bertabrakan dengan bola proyektil (p, r). */
  projectileHit(p: V3, r: number): Damageable | null;
  nearestChainable(from: Damageable, exclude: Set<Damageable>, maxDist: number): Damageable | null;
}

export interface Barrier {
  readonly mesh: THREE.Mesh;
  readonly normal: V3;
  readonly tangent: V3;
  t: number;
  readonly life: number;
  hitFlash: number;
}

export interface BarrierSystem {
  readonly list: readonly Barrier[];
  /** Posisi penempatan (aim ≤10m ke lantai, atau maks 6m di depan pemain). */
  placement(out: V3): V3;
  /** Tampilkan/sembunyikan pratinjau penempatan. */
  setPreview(visible: boolean, t: number): void;
  /** Munculkan perisai di posisi penempatan (+partikel, guncangan, suara). */
  spawn(): Barrier;
  has(b: Barrier): boolean;
  /** Perisai yang menghalangi gerak p0→p1 (dengan padding), atau null. */
  blocking(p0: V3, p1: V3, pad: number): Barrier | null;
  /** Proyektil menembus perisai antara prev→p: kembalikan normal tumbukan (dan set hitFlash), atau null. */
  projectileCross(prev: V3, p: V3): V3 | null;
  /** Kurangi umur perisai (dipukul goblin) + kilatan. */
  damage(b: Barrier, seconds: number): void;
  meshes(): THREE.Object3D[];
  update(dt: number, t: number): void;
  clear(): void;
}

export interface CrystalSystem {
  setActive(on: boolean): void;
  update(dt: number, t: number): void;
}

export interface Cave {
  setActive(on: boolean): void;
  /** Titik muncul goblin (di balik lubang gelap). */
  spawnPoint(out: V3): V3;
  /** Kilatan cahaya + debu di mulut gua saat goblin keluar. */
  onSpawn(): void;
  update(dt: number, t: number): void;
}

// ======================= pemain =======================

export interface Player {
  readonly pos: V3;
  velY: number;
  readonly onGround: boolean;
  readonly walkCycle: number;
  readonly moveAmount: number;
  readonly landKick: number;
  hp: number;
  readonly dead: boolean;
  hurtFlash: number;
  /** shake = max(shake, amount) */
  shake(amount: number): void;
  /** Kurangi HP; emit playerHurt, dan playerDied bila HP habis. */
  hurt(amount: number): void;
  heal(amount: number): void;
  /** Posisi awal, HP penuh, hidup kembali, arah pandang ke depan (-Z). */
  reset(): void;
  /** Gerak, lompat, gravitasi, batas dinding, dorong keluar dari tubuh target, kamera (bob/shake/jatuh). */
  update(dt: number): void;
}

export interface ArmAnchors {
  palm: THREE.Object3D;
  orb: THREE.Object3D;
  index: THREE.Object3D;
  middle: THREE.Object3D;
  thumb: THREE.Object3D;
}

export interface Arm {
  readonly side: 1 | -1;
  readonly key: Side;
  readonly anchors: ArmAnchors;
}

export interface Arms {
  readonly loaded: boolean;
  /** Memuat model tangan (GLB) dan membangun rig. */
  load(): Promise<void>;
  /** Hanya valid setelah load(). */
  readonly R: Arm;
  readonly L: Arm;
  /** Pose dari ctx.spells.poseFor, sway mouse, ayunan jalan, rune bercahaya. */
  update(dt: number, t: number): void;
}

// ======================= sihir =======================

export interface SpellDef {
  readonly id: SpellId;
  /** KeyboardEvent.code, mis. 'KeyQ'. */
  readonly code: string;
  readonly key: string;
  readonly name: string;
  readonly icon: string;
  /** Warna CSS hex, mis. '#ff7a2a'. */
  readonly color: string;
  readonly cd: number;
  readonly readyDelay: number;
  readonly release: number;
  readonly hold: number;
  readonly castTime: number;
  readonly ready: Readonly<Record<Side, PoseName>>;
  readonly cast: Readonly<Record<Side, PoseName>>;
}

export interface SpellSystem {
  /** Urutan HUD: C, Q, E, Z, X. */
  readonly defs: readonly SpellDef[];
  readonly state: SpellState;
  readonly active: SpellDef | null;
  readonly equipT: number;
  readonly castT: number;
  cooldown(code: string): number;
  equip(code: string): void;
  cast(): void;
  cancel(): void;
  /** Kembali idle, cooldown nol. */
  reset(): void;
  poseFor(key: Side): { pose: PoseName; speed: number };
  /** Dipanggil saat equip ditolak karena cooldown (untuk animasi HUD). */
  onDeny(fn: (code: string) => void): void;
  /** State machine: equipT, klik tertunda, release, cooldown. Dipanggil sebelum arms.update. */
  updateState(dt: number): void;
  /** Efek di tangan (bola, percikan, pratinjau perisai, lampu tangan). Setelah camera.updateMatrixWorld. */
  updateHandFx(dt: number, t: number): void;
  /** Proyektil & sinar petir di dunia (ikut dijeda). */
  updateWorld(dt: number, t: number): void;
  /** Hapus proyektil & sinar (ganti mode). */
  clearWorld(): void;
}

// ======================= musuh =======================

export interface Goblin extends Damageable {
  readonly type: GoblinType;
  readonly root: THREE.Group;
  state: GoblinState;
  t: number;
  hp: number;
  yaw: number;
  /** Kait debug: bekukan AI; holdT membekukan waktu pose; holdSpeed kecepatan langkah. */
  hold: boolean;
  holdT: number | null;
  holdSpeed: number;
}

export interface GoblinSystem {
  /** Termasuk yang sudah mati (sedang animasi tumbang). */
  readonly list: readonly Goblin[];
  aliveCount(): number;
  /** Tanpa `at`: muncul dari gua (state emerge). Dengan `at`: langsung chase di posisi itu. */
  spawn(type: GoblinType, at?: { x: number; y: number; z: number } | null): Goblin;
  update(dt: number, t: number): void;
  clear(): void;
}

// ======================= mode & UI =======================

export interface GameMode {
  readonly id: ModeId;
  enter(): void;
  exit(): void;
  update(dt: number, t: number): void;
  /** Teks HUD atas (null = sembunyikan). */
  hudText(): string | null;
}

export interface RaidStats {
  wave: number;
  kills: number;
}

export interface Ui {
  /** Tampilkan menu setelah aset siap. */
  ready(): void;
  showBanner(title: string, sub: string): void;
  update(dt: number, t: number): void;
}

// ======================= konteks =======================

export interface GameContext {
  readonly render: RenderKit;
  readonly events: EventBus<GameEvents>;
  readonly sfx: Sfx;
  readonly input: Input;
  readonly fx: Fx;
  readonly arena: Arena;
  readonly combat: Combat;
  readonly barriers: BarrierSystem;
  readonly crystals: CrystalSystem;
  readonly cave: Cave;
  readonly player: Player;
  readonly arms: Arms;
  readonly spells: SpellSystem;
  readonly goblins: GoblinSystem;
  readonly raid: RaidStats;
  readonly ui: Ui;
  readonly mode: GameMode;
  startMode(id: ModeId): void;
  /** Sesi permainan sudah dimulai (untuk tombol Lanjutkan). */
  readonly sessionActive: boolean;
  /** Kait debug: jalankan simulasi walau pointer tidak terkunci. */
  debugRun: boolean;
}
