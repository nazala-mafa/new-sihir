import * as THREE from 'three';
import type { GameContext, SpellId } from '../core/types';
import { LAYER_VIEW } from '../config';
import { C, rand, rvec, worldPos } from '../core/math';
import { Ribbon, boltPath } from '../fx/ribbon';
import { spellByCode } from './defs';
import type { HandFxAmounts, SpellRuntime } from './runtime';

export interface HandFx {
  /** Kadar efek per sihir; di-nol-kan saat sihir dilepas. */
  readonly amounts: HandFxAmounts;
  update(dt: number, t: number): void;
}

/** Efek sihir di tangan: bola api/nova, percikan petir, partikel perisai, lampu tangan. */
export function createHandFx(ctx: GameContext, rt: SpellRuntime): HandFx {
  const camera = ctx.render.camera;
  const fx: HandFxAmounts = { fire: 0, bolt: 0, barrier: 0, nova: 0, tsunami: 0 };
  const novaReadyDelay = spellByCode('KeyX')?.readyDelay ?? 0.9;

  // Cahaya sihir di tangan (selalu ada, intensitas diubah → tanpa kompilasi ulang shader)
  const handLight = new THREE.PointLight(0xff7a2a, 0, 1.5, 2);
  handLight.layers.enableAll();
  camera.add(handLight);

  // ================== OBJEK SIHIR DI TANGAN ==================
  const handOrb = new THREE.Group();
  const orbGlow = ctx.fx.glowSprite(0xff7a2a, 0.22, LAYER_VIEW);
  const orbCore = ctx.fx.glowSprite(0xfff1c0, 0.07, LAYER_VIEW);
  handOrb.add(orbGlow, orbCore);
  handOrb.visible = false;
  camera.add(handOrb);
  const handArcs = [0, 1, 2].map(() => new Ribbon(10, 0x8fd8ff, camera, LAYER_VIEW));
  const handArcCore = [0, 1].map(() => new Ribbon(10, 0xffffff, camera, LAYER_VIEW));

  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  /** Posisi dunia → ruang lokal kamera (vektor baru). */
  const toCam = (o: THREE.Object3D): THREE.Vector3 => camera.worldToLocal(worldPos(o));

  function update(dt: number, t: number): void {
    const { R, L } = ctx.arms;
    const { state, active: sp, equipT, released } = rt;
    const id: SpellId | null = state === 'ready' && sp ? sp.id : null;
    const k = 1 - Math.exp(-dt * 8);
    for (const key of Object.keys(fx) as SpellId[]) {
      if (!(state === 'casting' && released)) fx[key] += ((id === key ? 1 : 0) - fx[key]) * k;
    }

    const upLocal = _v3.set(0, 1, 0).applyQuaternion(_q.copy(camera.quaternion).invert());
    let lightAmt = 0;
    let lightPos: THREE.Vector3 | null = null;
    let lightCol = 0xffffff;

    // --- Bola api di telapak kanan ---
    const orbAmt = Math.max(fx.fire, fx.nova);
    handOrb.visible = orbAmt > 0.02;
    if (handOrb.visible) {
      const isNova = fx.nova > fx.fire;
      let p: THREE.Vector3, size: number;
      if (isNova) {
        p = camera.worldToLocal(worldPos(R.anchors.palm).lerp(worldPos(L.anchors.palm), 0.5));
        size = 0.5 + 0.7 * Math.min(1, equipT / novaReadyDelay);
      } else { p = toCam(R.anchors.orb); size = 1; }
      handOrb.position.copy(p);
      const pulse = 1 + Math.sin(t * 14) * 0.06 + Math.sin(t * 23) * 0.03;
      handOrb.scale.setScalar(orbAmt * size * pulse);
      orbGlow.material.color.set(isNova ? 0xb04dff : 0xff6a1a);
      orbCore.material.color.set(isNova ? 0xf0dcff : 0xfff0c0);
      lightAmt = orbAmt * (isNova ? 1.4 : 1); lightPos = p; lightCol = isNova ? 0xb04dff : 0xff7a2a;
      const rate = isNova ? 3 : 2;
      for (let i = 0; i < rate; i++) {
        if (isNova) { // partikel tersedot ke dalam
          const o = rvec(1).normalize().multiplyScalar(0.12 * size);
          ctx.fx.view.emit(_v1.copy(p).add(o), o.clone().multiplyScalar(-2.2), C(0xffffff), C(0x7a2bff), 0.008, 0.002, 0.45);
        } else { // nyala api naik
          const o = rvec(0.018);
          ctx.fx.view.emit(_v1.copy(p).add(o), _v2.copy(upLocal).multiplyScalar(0.12 + Math.random() * 0.1).add(rvec(0.03)), C(0xffd27a), C(0xff2a00), 0.022 * orbAmt, 0.004, 0.35 + Math.random() * 0.2, 1);
        }
      }
    }

    // --- Percikan petir di jari kiri ---
    const arcOn = fx.bolt > 0.3;
    if (arcOn) {
      const ti = toCam(L.anchors.index), tm = toCam(L.anchors.middle), tt = toCam(L.anchors.thumb);
      const eye = _v2.set(0, 0, 0);
      if (Math.random() < 0.6) {
        const ends: [THREE.Vector3, THREE.Vector3][] = [[ti, tm], [tm, tt], [ti, toCam(L.anchors.palm)]];
        handArcs.forEach((r, i) => r.set(boltPath(ends[i][0], ends[i][1], 9, 0.35), eye, 0.006));
        handArcCore.forEach((r, i) => r.set(boltPath(ends[i][0], ends[i][1], 9, 0.25), eye, 0.0018));
      }
      if (Math.random() < 0.5) ctx.fx.view.emit(Math.random() < 0.5 ? ti : tm, rvec(0.25), C(0xffffff), C(0x2a7bff), 0.006, 0.001, 0.2);
      lightAmt = Math.max(lightAmt, fx.bolt * (0.7 + Math.random() * 0.5)); lightPos = ti; lightCol = 0x5ec8ff;
    }
    for (const r of [...handArcs, ...handArcCore]) { r.mesh.visible = arcOn && r.mesh.visible; r.mat.opacity = fx.bolt; }

    // --- Perisai: partikel di kedua telapak + pratinjau penempatan ---
    if (fx.barrier > 0.05) {
      for (const a of [R, L]) {
        const p = toCam(a.anchors.palm);
        const ang = t * 6 + a.side * 2 + Math.random();
        const o = _v1.set(Math.cos(ang) * 0.05, rand(0.02), Math.sin(ang) * 0.05);
        ctx.fx.view.emit(p.add(o), rvec(0.05).addScaledVector(upLocal, 0.06), C(0xc8fff0), C(0x14a080), 0.012 * fx.barrier, 0.002, 0.5);
      }
      lightAmt = Math.max(lightAmt, fx.barrier * 0.6); lightPos = toCam(R.anchors.palm); lightCol = 0x45ffd2;
    }
    // --- Tsunami: pusaran air mengelilingi kedua telapak + tetesan jatuh ---
    if (fx.tsunami > 0.05) {
      for (const a of [R, L]) {
        const p = toCam(a.anchors.palm);
        for (let i = 0; i < 2; i++) {
          const ang = t * 9 * a.side + i * Math.PI + Math.random() * 0.4;
          const o = _v1.set(Math.cos(ang) * 0.065, rand(0.015) - 0.02, Math.sin(ang) * 0.065);
          const swirl = _v2.set(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(0.25 * a.side).addScaledVector(upLocal, -0.04);
          ctx.fx.view.emit(o.add(p), swirl, C(0xd8f0ff), C(0x1f6fd0), 0.011 * fx.tsunami, 0.003, 0.35);
        }
        if (Math.random() < 0.3) ctx.fx.view.emit(p, _v2.copy(upLocal).multiplyScalar(-0.35).add(rvec(0.03)), C(0xbfe8ff), C(0x2a7bff), 0.006, 0.004, 0.5);
      }
      lightAmt = Math.max(lightAmt, fx.tsunami * 0.7); lightPos = toCam(R.anchors.palm); lightCol = 0x3aa0ff;
    }
    ctx.barriers.setPreview(fx.barrier > 0.3 && state === 'ready', t);

    handLight.intensity = lightAmt * 0.025;
    if (lightPos) handLight.position.copy(lightPos);
    handLight.color.set(lightCol);
  }

  return { amounts: fx, update };
}
