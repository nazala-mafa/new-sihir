import * as THREE from 'three';
import {
  EYE_HEIGHT, GRAVITY, JUMP_VELOCITY, PLAYER_MAX_HP, PLAYER_RADIUS, PLAYER_START,
  ROOM_RADIUS, RUN_SPEED, WALK_SPEED,
} from '../config';
import { rvec } from '../core/math';
import type { GameContext, Player } from '../core/types';

// ================== BADAN (hanya bayangan) ==================
const shadowOnlyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function buildShadowBody(): THREE.Group {
  const body = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, y: number, x = 0): THREE.Mesh => {
    const m = new THREE.Mesh(geo, shadowOnlyMat);
    m.castShadow = true; m.position.set(x, y, 0); body.add(m); return m;
  };
  part(new THREE.CapsuleGeometry(0.22, 0.5, 4, 12), 1.2);
  part(new THREE.SphereGeometry(0.2, 16, 12), 0.92);
  part(new THREE.SphereGeometry(0.13, 20, 16), 1.72).scale.set(1, 1.2, 1);
  for (const s of [-1, 1]) {
    part(new THREE.CapsuleGeometry(0.08, 0.32, 4, 10), 0.66, s * 0.11);
    part(new THREE.CapsuleGeometry(0.065, 0.32, 4, 10), 0.25, s * 0.11);
  }
  return body;
}

export function createPlayer(ctx: GameContext): Player {
  const { camera, scene } = ctx.render;
  const body = buildShadowBody();
  scene.add(body);

  const pos = new THREE.Vector3(PLAYER_START.x, PLAYER_START.y, PLAYER_START.z);
  let velY = 0, onGround = true, walkCycle = 0, moveAmount = 0, landKick = 0;
  let hp = PLAYER_MAX_HP, dead = false, deathDrop = 0, hurtFlash = 0, shake = 0;

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();

  return {
    pos,
    get velY() { return velY; },
    set velY(v) { velY = v; },
    get onGround() { return onGround; },
    get walkCycle() { return walkCycle; },
    get moveAmount() { return moveAmount; },
    get landKick() { return landKick; },
    get hp() { return hp; },
    set hp(v) { hp = v; },
    get dead() { return dead; },
    get hurtFlash() { return hurtFlash; },
    set hurtFlash(v) { hurtFlash = v; },

    shake(amount) { shake = Math.max(shake, amount); },

    hurt(amount) {
      if (dead) return;
      hp = Math.max(0, hp - amount);
      hurtFlash = 1; shake = Math.max(shake, 0.45);
      ctx.sfx.hurt();
      ctx.events.emit('playerHurt', { amount, hp });
      if (hp <= 0) {
        dead = true;
        ctx.events.emit('playerDied', {});
      }
    },

    heal(amount) { hp = Math.min(PLAYER_MAX_HP, hp + amount); },

    reset() {
      hp = PLAYER_MAX_HP; dead = false; deathDrop = 0; hurtFlash = 0;
      pos.set(PLAYER_START.x, PLAYER_START.y, PLAYER_START.z); velY = 0; camera.quaternion.identity();
    },

    update(dt) {
      const { input } = ctx;
      const keys = input.keys;
      camera.getWorldDirection(fwd);
      fwd.y = 0; fwd.normalize();
      right.crossVectors(fwd, camera.up).normalize();
      move.set(0, 0, 0);
      if (input.isLocked) {
        if (keys.KeyW) move.add(fwd);
        if (keys.KeyS) move.sub(fwd);
        if (keys.KeyD) move.add(right);
        if (keys.KeyA) move.sub(right);
      }
      const moving = move.lengthSq() > 0;
      const running = keys.ShiftLeft || keys.ShiftRight;
      if (moving) move.normalize().multiplyScalar((running ? RUN_SPEED : WALK_SPEED) * dt);
      pos.add(move);
      if (input.isLocked && keys.Space && onGround) { velY = JUMP_VELOCITY; onGround = false; }
      velY -= GRAVITY * dt;
      pos.y += velY * dt;
      if (pos.y <= 0) { if (!onGround) landKick = Math.min(1, -velY / 8); pos.y = 0; velY = 0; onGround = true; }
      const maxR = ROOM_RADIUS - PLAYER_RADIUS, r = Math.hypot(pos.x, pos.z);
      if (r > maxR) { pos.x *= maxR / r; pos.z *= maxR / r; }
      for (const g of ctx.combat.targets()) { // tidak bisa menembus tubuh target (goblin)
        if (!g.alive || g.bodyRadius <= 0) continue;
        const dx = pos.x - g.position.x, dz = pos.z - g.position.z, d = Math.hypot(dx, dz);
        const min = g.bodyRadius + PLAYER_RADIUS;
        if (d < min && d > 1e-4) { pos.x += (dx / d) * (min - d); pos.z += (dz / d) * (min - d); }
      }
      if (dead) deathDrop = Math.min(1.2, deathDrop + dt * 2.5);
      const target = moving && onGround ? (running ? 1.6 : 1) : 0;
      moveAmount += (target - moveAmount) * Math.min(1, dt * 8);
      walkCycle += dt * (running ? 11 : 8) * (moving ? 1 : 0);
      landKick *= Math.exp(-dt * 8);

      const bob = Math.sin(walkCycle * 2) * 0.035 * moveAmount;
      camera.position.set(pos.x, pos.y + EYE_HEIGHT + bob - landKick * 0.06 - deathDrop, pos.z);
      if (shake > 0.001) {
        camera.position.add(rvec(shake * 0.05));
        shake *= Math.exp(-dt * 7);
      }
      body.position.copy(pos);
      body.rotation.y = Math.atan2(fwd.x, fwd.z) + Math.PI;
    },
  };
}
