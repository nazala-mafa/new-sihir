import * as THREE from 'three';
import type { Damageable, GameContext } from '../core/types';
import { ROOM_RADIUS } from '../config';
import { C, rand, wrapAngle } from '../core/math';

// ================== TSUNAMI ==================
// Muka gelombang = kipas COLS kolom yang melaju dari pemain. Tiap kolom berhenti
// sendiri saat menabrak dinding atau perisai, jadi gelombang bisa "terbelah".

const COLS = 21;
const SPEED = 13;          // m/s
const MAX_DIST = 18;       // jarak tempuh maksimum (m)
const HEIGHT = 2.6;        // tinggi puncak (m)
const FAN = 0.6;           // setengah sudut kipas (rad)
const START_R = 1.2;       // jarak awal dari pemain (m)
const DAMAGE = 35;
const KNOCK = 12;          // impuls dorongan (m/s, dibagi skala goblin)

/** Profil penampang: [offset maju (m), tinggi relatif, kadar buih]. Kaki depan → muka → puncak → bibir → punggung. */
const PROFILE: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [-0.35, 0.35, 0.1], [-0.6, 0.7, 0.25], [-0.55, 0.95, 0.6], [-0.25, 1.05, 1],
  [0.15, 0.9, 1], [-0.3, 1.0, 0.9], [-1.2, 0.7, 0.4], [-2.4, 0.3, 0.15], [-3.6, 0, 0],
];
const P = PROFILE.length;

const waterMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
  vertexShader: `
    attribute float aFoam; attribute float aU;
    varying float vFoam; varying float vU; varying vec3 vW;
    void main() {
      vFoam = aFoam; vU = aU;
      vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform float uTime, uOpacity;
    varying float vFoam; varying float vU; varying vec3 vW;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      float n = noise(vW.xz * 1.7 + vec2(0.0, -uTime * 2.0)) * 0.6 + noise(vW.xy * 4.0 + uTime) * 0.4;
      vec3 deep = vec3(0.02, 0.2, 0.42), mid = vec3(0.1, 0.55, 0.88), foamC = vec3(0.93, 0.97, 1.0);
      vec3 col = mix(deep, mid, clamp(vFoam * 1.3 + vW.y * 0.15, 0.0, 1.0));
      float foam = smoothstep(0.55, 0.9, vFoam + n * 0.35);
      col = mix(col, foamC, foam) + 0.2 * pow(n, 4.0);
      float edge = smoothstep(0.0, 0.12, vU) * (1.0 - smoothstep(0.88, 1.0, vU));
      gl_FragColor = vec4(col, uOpacity * edge * (0.7 + 0.3 * foam));
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

interface Column { ang: number; dir: THREE.Vector3; r: number; alive: boolean; h: number }
interface Wave {
  origin: THREE.Vector3;
  yaw: number;
  cols: Column[];
  t: number;
  dist: number;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  pos: THREE.BufferAttribute;
  light: THREE.PointLight;
  hit: Set<Damageable>;
}

export interface TsunamiSystem {
  /** Lepaskan gelombang dari posisi pemain ke arah pandang kamera. */
  spawn(): void;
  update(dt: number, t: number): void;
  clear(): void;
}

export function createTsunami(ctx: GameContext): TsunamiSystem {
  const { scene, camera } = ctx.render;
  const waves: Wave[] = [];
  const _v = new THREE.Vector3(), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _d = new THREE.Vector3();

  function buildGeometry(): { geo: THREE.BufferGeometry; pos: THREE.BufferAttribute } {
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(COLS * P * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const foam = new Float32Array(COLS * P), u = new Float32Array(COLS * P);
    const idx: number[] = [];
    for (let c = 0; c < COLS; c++) {
      for (let j = 0; j < P; j++) {
        foam[c * P + j] = PROFILE[j][2];
        u[c * P + j] = c / (COLS - 1);
        if (c < COLS - 1 && j < P - 1) {
          const a = c * P + j, b = a + P;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    geo.setAttribute('position', pos);
    geo.setAttribute('aFoam', new THREE.BufferAttribute(foam, 1));
    geo.setAttribute('aU', new THREE.BufferAttribute(u, 1));
    geo.setIndex(idx);
    return { geo, pos };
  }

  function splash(at: THREE.Vector3, back: THREE.Vector3, n: number): void {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rand(1.5), 4 + Math.random() * 4, rand(1.5)).addScaledVector(back, 2 + Math.random() * 2);
      ctx.fx.world.emit(_v.copy(at).setY(0.3 + Math.random() * 1.5), v, C(0xeaf6ff), C(0x1f6fd0), 0.3, 0.06, 0.6 + Math.random() * 0.5, 1, 9);
    }
  }

  function spawn(): void {
    camera.getWorldDirection(_d);
    const yaw = Math.atan2(_d.x, _d.z);
    const origin = ctx.player.pos.clone().setY(0);
    const cols: Column[] = [];
    for (let i = 0; i < COLS; i++) {
      const ang = yaw - FAN + (2 * FAN * i) / (COLS - 1);
      cols.push({ ang, dir: new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)), r: START_R, alive: true, h: 0.2 });
    }
    const { geo, pos } = buildGeometry();
    const mesh = new THREE.Mesh(geo, waterMat.clone());
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    const light = ctx.fx.lights.take(0x3aa0ff);
    light.intensity = 18; light.distance = 10;
    waves.push({ origin, yaw, cols, t: 0, dist: START_R, mesh, pos, light, hit: new Set() });
    ctx.player.shake(0.3);
    ctx.sfx.tsunami();
  }

  /** Kenai target yang berada di pita muka gelombang (sekali per gelombang). */
  function hitTargets(w: Wave): void {
    for (const tg of ctx.combat.targets()) {
      if (w.hit.has(tg)) continue;
      const dx = tg.position.x - w.origin.x, dz = tg.position.z - w.origin.z;
      const d = Math.hypot(dx, dz);
      const rel = wrapAngle(Math.atan2(dx, dz) - w.yaw);
      if (Math.abs(rel) > FAN) continue;
      const col = w.cols[Math.round(((rel + FAN) / (2 * FAN)) * (COLS - 1))];
      if (col.h < 0.3 || d > col.r + 0.3 || d < col.r - 1.6) continue;
      w.hit.add(tg);
      tg.damage(tg.kind === 'crystal' ? 0 : DAMAGE, col.dir.clone().multiplyScalar(KNOCK));
      splash(tg.center(_p0), col.dir.clone().negate(), 10);
    }
  }

  function update(dt: number, t: number): void {
    for (let wi = waves.length - 1; wi >= 0; wi--) {
      const w = waves[wi];
      w.t += dt;
      w.dist += SPEED * dt;
      // Naik cepat di awal, surut menjelang jarak maksimum
      const env = Math.min(1, w.t / 0.25) * THREE.MathUtils.clamp((MAX_DIST - w.dist) / 3, 0, 1);
      let anyUp = false, sumR = 0, nAlive = 0;
      for (let i = 0; i < COLS; i++) {
        const c = w.cols[i];
        if (c.alive) {
          const nr = c.r + SPEED * dt;
          _p0.copy(w.origin).addScaledVector(c.dir, c.r).setY(0.5);
          _p1.copy(w.origin).addScaledVector(c.dir, nr).setY(0.5);
          const b = ctx.barriers.blocking(_p0, _p1, 0.3);
          if (b || Math.hypot(_p1.x, _p1.z) > ROOM_RADIUS - 0.4) { // pecah di dinding / perisai
            c.alive = false;
            if (b) b.hitFlash = 1;
            if (i % 3 === 0) splash(_p0, c.dir.clone().negate(), 12);
            if (i === Math.floor(COLS / 2)) ctx.sfx.splash(ctx.sfx.volAt(_p0));
          } else c.r = nr;
          c.h += (1 - c.h) * Math.min(1, dt * 8);
          sumR += c.r; nAlive++;
        } else c.h *= Math.exp(-dt * 6);
        if (c.h > 0.02) anyUp = true;
      }
      // Tulis ulang geometri
      const arr = w.pos.array as Float32Array;
      for (let i = 0; i < COLS; i++) {
        const c = w.cols[i], u = i / (COLS - 1);
        const H = HEIGHT * env * c.h * (0.55 + 0.45 * Math.sin(Math.PI * u));
        const sx = 0.6 + 0.4 * (H / HEIGHT); // gelombang rendah = lebih ramping
        for (let j = 0; j < P; j++) {
          const [f, h] = PROFILE[j];
          const rr = c.r + f * sx, o = (i * P + j) * 3;
          arr[o] = w.origin.x + c.dir.x * rr;
          arr[o + 1] = h * H;
          arr[o + 2] = w.origin.z + c.dir.z * rr;
        }
        // Semburan buih dari puncak
        if (c.alive && H > 0.5 && Math.random() < 0.35) {
          _v.set(w.origin.x + c.dir.x * (c.r - 0.2), H * 1.03, w.origin.z + c.dir.z * (c.r - 0.2));
          const v = c.dir.clone().multiplyScalar(SPEED * 0.55 + Math.random() * 3).add(new THREE.Vector3(rand(0.8), 1.5 + Math.random() * 2, rand(0.8)));
          ctx.fx.world.emit(_v, v, C(0xffffff), C(0x5ab8ff), 0.22, 0.05, 0.5 + Math.random() * 0.3, 1.5, 7);
        }
      }
      w.pos.needsUpdate = true;
      w.mesh.material.uniforms.uTime.value = t;
      w.mesh.material.uniforms.uOpacity.value = Math.min(1, env * 3);
      if (nAlive) {
        const r = sumR / nAlive;
        w.light.position.set(w.origin.x + Math.sin(w.yaw) * r, 1.5, w.origin.z + Math.cos(w.yaw) * r);
      }
      w.light.intensity = 18 * env;
      hitTargets(w);
      if (w.dist >= MAX_DIST || !anyUp) remove(wi);
    }
  }

  function remove(i: number): void {
    const w = waves[i];
    scene.remove(w.mesh);
    w.mesh.geometry.dispose(); w.mesh.material.dispose();
    ctx.fx.lights.release(w.light, 6);
    waves.splice(i, 1);
  }

  return {
    spawn,
    update,
    clear() { while (waves.length) remove(waves.length - 1); },
  };
}
