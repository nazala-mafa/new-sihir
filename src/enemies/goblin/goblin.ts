import * as THREE from 'three';
import { BARRIER_W, PLAYER_RADIUS, ROOM_RADIUS } from '../../config';
import { C, rand, rvec, wrapAngle } from '../../core/math';
import type { Barrier, GameContext, Goblin, GoblinState, GoblinType } from '../../core/types';
import { applyPose, basePoseArray, goblinPose, GOB_BASE } from './animator';
import type { GoblinAnimState, GoblinPose } from './animator';
import { makeGoblinModel } from './model';
import type { GoblinJoints } from './model';
import { GOB_TYPES } from './types';
import type { GoblinTypeDef } from './types';

/** Pentungan yang terlepas saat goblin mati (fisika di GoblinSystem). */
export interface LooseClub {
  readonly obj: THREE.Object3D;
  readonly owner: GoblinActor;
  rest: boolean;
  readonly spin: THREE.Vector3;
  readonly vel: THREE.Vector3;
}

// Vektor sementara (scratch) bersama
const _gv2 = new THREE.Vector3(), _gc = new THREE.Vector3();

function raySphere(ray: THREE.Ray, c: THREE.Vector3, r: number): number | null {
  const oc = _gv2.subVectors(ray.origin, c), b = oc.dot(ray.direction), h = b * b - (oc.lengthSq() - r * r);
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : null;
}

/** Satu goblin: model + animasi + AI (emerge → chase ↔ attack / hit → dead). */
export class GoblinActor implements Goblin, GoblinAnimState {
  readonly kind = 'goblin' as const;
  readonly chainable = true;
  readonly splash = true;

  readonly T: GoblinTypeDef;
  readonly scale: number;
  readonly root: THREE.Group;
  readonly joints: GoblinJoints;
  readonly skin: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly club: THREE.Group;
  readonly tip: THREE.Object3D;

  hp: number;
  state: GoblinState = 'emerge';
  t = 0;
  phase = Math.random() * 6;
  moveW = 0;
  runW = 0;
  yaw = 0;
  readonly kb = new THREE.Vector3();
  flash = 0;
  atkCd = 0;
  hitDone = false;
  block: Barrier | null = null;
  seed = Math.random() * 10;
  hitSide = 1;
  roared = false;
  readonly cur: Float32Array = basePoseArray();
  readonly o: GoblinPose = { ...GOB_BASE };
  hold = false;
  holdT: number | null = null;
  holdSpeed = 0;

  constructor(
    private readonly ctx: GameContext,
    readonly type: GoblinType,
    /** Dipanggil saat pentungan terlepas (goblin mati). */
    private readonly onClubDrop: (c: LooseClub) => void,
  ) {
    this.T = GOB_TYPES[type];
    this.scale = this.T.scale;
    this.hp = this.T.hp;
    const m = makeGoblinModel(type);
    this.root = m.root; this.joints = m.joints; this.skin = m.skin; this.dark = m.dark;
    this.club = m.club; this.tip = m.tip;
    ctx.render.scene.add(this.root);
  }

  // ---------- Damageable ----------
  get alive(): boolean { return this.state !== 'dead'; }
  get position(): THREE.Vector3 { return this.root.position; }
  get bodyRadius(): number { return 0.3 * this.scale; }
  get hitRadius(): number { return 0.3 * this.scale; }

  center(out: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.root.position).setY(this.root.position.y + 0.55 * this.scale);
  }

  /** Hitbox kapsul vertikal (kaki → kepala); jarak titik ke sumbu tubuh. */
  hitDistance(p: THREE.Vector3): number {
    const P = this.root.position, y = THREE.MathUtils.clamp(p.y, P.y + 0.15 * this.scale, P.y + 0.95 * this.scale);
    return Math.hypot(p.x - P.x, p.y - y, p.z - P.z);
  }

  /** Dua bola: badan bawah & atas. */
  raycast(ray: THREE.Ray): number | null {
    let best: number | null = null;
    for (const h of [0.3, 0.7]) {
      _gc.copy(this.root.position).setY(this.root.position.y + h * this.scale);
      const tt = raySphere(ray, _gc, 0.33 * this.scale);
      if (tt !== null && (best === null || tt < best)) best = tt;
    }
    return best;
  }

  damage(dmg: number, impulse: THREE.Vector3 | null): void {
    if (this.state === 'dead') return;
    const { sfx, fx } = this.ctx;
    this.hp -= dmg; this.flash = 1;
    if (impulse) this.kb.addScaledVector(impulse, 1 / this.scale);
    const c = this.center();
    for (let i = 0; i < 16; i++) fx.world.emit(c, rvec(2.5).setY(1 + Math.random() * 2), C(0xb6ff5a), C(0x2a5010), 0.06, 0.02, 0.5 + Math.random() * 0.4, 1, 9);
    this.hitSide = Math.random() < 0.5 ? -1 : 1;
    if (this.hp <= 0) this.kill();
    else if (dmg >= this.T.stagger) { this.setState('hit'); sfx.squeal(sfx.volAt(c)); }
  }

  // ---------- AI ----------
  setState(s: GoblinState): void { this.state = s; this.t = 0; this.hitDone = false; }

  private kill(): void {
    const { sfx, events, render } = this.ctx;
    this.setState('dead');
    events.emit('goblinKilled', { type: this.type });
    sfx.die(sfx.volAt(this.root.position));
    render.scene.attach(this.club); // pentungan terlepas dari tangan
    this.onClubDrop({
      obj: this.club, owner: this, rest: false, spin: rvec(8),
      vel: new THREE.Vector3(rand(1.5), 2.5 + Math.random() * 1.5, rand(1.5)).addScaledVector(this.kb, 0.3),
    });
  }

  private faceTo(x: number, z: number, dt: number, rate = 8): void {
    const ty = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    this.yaw += wrapAngle(ty - this.yaw) * Math.min(1, dt * rate);
  }

  private faceBarrier(dt: number): void {
    const b = this.block!, c = b.mesh.position; // hanya dipanggil bila block ada
    const lat = THREE.MathUtils.clamp(_gv2.subVectors(this.root.position, c).dot(b.tangent), -BARRIER_W / 2, BARRIER_W / 2);
    this.faceTo(c.x + b.tangent.x * lat, c.z + b.tangent.z * lat, dt, 10);
  }

  private startAttack(): void { this.setState('attack'); this.ctx.sfx.grunt(this.ctx.sfx.volAt(this.root.position)); }

  /** Pentungan mengenai sasaran (perisai yang menghalangi, atau pemain di depan). */
  private impact(): void {
    const { sfx, fx, barriers, player } = this.ctx;
    const tp = this.tip.getWorldPosition(new THREE.Vector3());
    sfx.thud(sfx.volAt(tp));
    for (let i = 0; i < 14; i++) {
      fx.world.emit(tp, rvec(1.2).setY(Math.random() * 1.5), C(0x6a6050), C(0x1a1812), 0.12 * this.scale, 0.3 * this.scale, 0.5 + Math.random() * 0.3, 3, 3);
    }
    if (this.block) { barriers.damage(this.block, 1.2); return; }
    const pos = player.pos;
    const P = this.root.position, dx = pos.x - P.x, dz = pos.z - P.z, dist = Math.hypot(dx, dz);
    const facing = (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / (dist || 1);
    if (dist < 1.4 * this.scale + PLAYER_RADIUS && facing > 0.35 && pos.y < 0.7) player.hurt(this.T.dmg);
  }

  update(dt: number, t: number): void {
    const { sfx, barriers, player } = this.ctx;
    const pos = player.pos;
    this.t = this.hold && this.holdT != null ? this.holdT : this.t + dt; // holdT: kait debug untuk membekukan pose
    this.flash = Math.max(0, this.flash - dt * 6);
    this.skin.emissive.setRGB(this.flash * 0.8, this.flash * 0.25, this.flash * 0.1);
    const P = this.root.position;
    if (this.kb.lengthSq() > 1e-4) { P.addScaledVector(this.kb, dt); this.kb.multiplyScalar(Math.exp(-dt * 5)); }
    let speed = 0, rate = 12;
    if (this.hold) speed = this.holdSpeed;
    else if (this.state === 'emerge') {
      rate = 10;
      if (this.t < 0.9) { speed = 1.0; P.z += speed * dt; }
      if (this.t >= 0.9 && !this.roared) { this.roared = true; sfx.growl(sfx.volAt(P)); }
      if (this.t >= 1.7) this.setState('chase');
    } else if (this.state === 'chase') {
      this.atkCd -= dt;
      if (this.block && !barriers.has(this.block)) this.block = null;
      const dx = pos.x - P.x, dz = pos.z - P.z, dist = Math.hypot(dx, dz);
      const reach = 1.15 * this.scale + PLAYER_RADIUS;
      if (this.block) {
        this.faceBarrier(dt);
        if (this.atkCd <= 0) this.startAttack();
      } else if (player.dead) {
        // pemain tumbang: goblin berhenti & menoleh-noleh
      } else if (dist < reach) {
        this.faceTo(pos.x, pos.z, dt, 10);
        if (this.atkCd <= 0) this.startAttack();
      } else {
        speed = dist < this.T.runDist ? this.T.run : this.T.walk;
        this.faceTo(pos.x, pos.z, dt, 6);
        const next = _gc.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(speed * dt).add(P);
        const b = barriers.blocking(P, next, 0.35 * this.scale);
        if (b) { this.block = b; speed = 0; } else P.copy(next);
      }
    } else if (this.state === 'attack') {
      const a = this.t * this.T.atkSpeed;
      rate = a < 0.38 ? 14 : a < 0.58 ? 38 : 9;
      if (this.block && barriers.has(this.block)) this.faceBarrier(dt);
      else if (a < 0.4) this.faceTo(pos.x, pos.z, dt, 8);
      if (a > 0.38 && a < 0.55 && !this.block) { // langkah menerjang
        const step = _gc.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(1.8 * this.scale * dt).add(P);
        if (!barriers.blocking(P, step, 0.3 * this.scale)) P.copy(step);
      }
      if (!this.hitDone && a >= 0.47) { this.hitDone = true; this.impact(); }
      if (a >= 1.0) { this.setState('chase'); this.atkCd = 0.2 + Math.random() * 0.5; }
    } else if (this.state === 'hit') {
      rate = this.t < 0.15 ? 30 : 7;
      if (this.t >= 0.45) this.setState('chase');
    } else if (this.state === 'dead') rate = 14;

    this.moveW += ((speed > 0.1 ? 1 : 0) - this.moveW) * (1 - Math.exp(-dt * 8));
    this.runW += ((speed > 2.5 ? 1 : 0) - this.runW) * (1 - Math.exp(-dt * 5));
    const stride = (0.75 + 0.6 * this.runW) * this.scale;
    this.phase += ((speed * dt) / stride) * Math.PI;
    if (!(this.state === 'emerge' && this.t < 0.9)) {
      const rr = Math.hypot(P.x, P.z), mr = ROOM_RADIUS - 0.6;
      if (rr > mr) { P.x *= mr / rr; P.z *= mr / rr; }
    }
    goblinPose(this, t);
    applyPose(this, dt, rate);
  }

  /** Lepas dari scene & bebaskan material milik goblin ini. */
  dispose(): void {
    const scene = this.ctx.render.scene;
    scene.remove(this.root); scene.remove(this.club);
    this.skin.dispose(); this.dark.dispose();
  }
}
