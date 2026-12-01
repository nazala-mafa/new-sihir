import * as THREE from 'three';
import type { Barrier, BarrierSystem, GameContext } from '../core/types';
import { BARRIER_H, BARRIER_W, ROOM_RADIUS } from '../config';
import { C, rand } from '../core/math';

// Shader perisai heksagonal (additive, muncul dari bawah lewat uReveal)
const barrierMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uReveal: { value: 1 }, uColor: { value: new THREE.Color(0x45ffd2) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform float uTime, uFade, uReveal; uniform vec3 uColor; varying vec2 vUv;
    float hexDist(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x); }
    vec4 hexCoords(vec2 uv){ vec2 r = vec2(1.0, 1.7320508); vec2 h = r*0.5; vec2 a = mod(uv, r)-h; vec2 b = mod(uv-h, r)-h;
      vec2 gv = dot(a,a) < dot(b,b) ? a : b; return vec4(gv, uv-gv); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec4 hc = hexCoords(vUv * vec2(14.0, 7.0));
      float d = hexDist(hc.xy);
      float edge = smoothstep(0.40, 0.49, d);
      float rnd = hash(hc.zw);
      float pulse = 0.5 + 0.5*sin(uTime*3.0 + rnd*6.28 + vUv.y*4.0);
      float fill = 0.05 + 0.12*pulse*rnd;
      float border = 1.0 - smoothstep(0.0, 0.03, min(min(vUv.x, 1.0-vUv.x), 1.0-vUv.y));
      float bottom = (1.0 - smoothstep(0.0, 0.3, vUv.y)) * 0.6;
      float sc = fract(vUv.y - uTime*0.35) - 0.5;
      float scan = exp(-sc*sc*400.0) * 0.45;
      float a = edge*0.55 + fill + border + bottom + scan;
      a *= 1.0 - smoothstep(uReveal - 0.06, uReveal, vUv.y);
      gl_FragColor = vec4(uColor * a * uFade, 1.0);
    }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const barrierGeo = new THREE.PlaneGeometry(BARRIER_W, BARRIER_H, 1, 1).translate(0, BARRIER_H / 2, 0);

type BarrierMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
interface BarrierImpl extends Barrier {
  readonly mesh: BarrierMesh;
}

export function createBarrierSystem(ctx: GameContext): BarrierSystem {
  const { scene, camera } = ctx.render;
  const list: BarrierImpl[] = [];
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _gv2 = new THREE.Vector3();

  const previewMat = barrierMat.clone();
  previewMat.uniforms.uFade.value = 0.22;
  const barrierPreview: BarrierMesh = new THREE.Mesh(barrierGeo, previewMat);
  barrierPreview.visible = false;
  scene.add(barrierPreview);

  /** = placeBarrier lama tanpa objek: hitung titik penempatan. */
  function placement(out: THREE.Vector3): THREE.Vector3 {
    const hit = ctx.combat.aim(10);
    const p = out.copy(hit.point);
    if (hit.surface !== 'floor') { // jika tidak mengenai lantai, letakkan di depan pemain
      _v1.copy(ctx.combat.ray.direction).setY(0).normalize();
      p.copy(camera.position).addScaledVector(_v1, Math.min(6, camera.position.distanceTo(hit.point) - 0.5));
    }
    p.y = 0;
    const rMax = ROOM_RADIUS - 0.5, r = Math.hypot(p.x, p.z);
    if (r > rMax) { p.x *= rMax / r; p.z *= rMax / r; }
    return p;
  }

  /** Taruh & hadapkan objek ke pemain (placeBarrier lama). */
  function place(obj: THREE.Object3D): void {
    placement(obj.position);
    obj.lookAt(camera.position.x, 0, camera.position.z);
  }

  function setPreview(visible: boolean, t: number): void {
    barrierPreview.visible = visible;
    if (visible) { place(barrierPreview); previewMat.uniforms.uTime.value = t; }
  }

  function spawn(): Barrier {
    const mesh: BarrierMesh = new THREE.Mesh(barrierGeo, barrierMat.clone());
    place(mesh);
    scene.add(mesh);
    mesh.updateMatrixWorld();
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion);
    const tangent = new THREE.Vector3(1, 0, 0).applyQuaternion(mesh.quaternion);
    const b: BarrierImpl = { mesh, t: 0, life: 10, normal, tangent, hitFlash: 0 };
    list.push(b);
    for (let i = 0; i < 80; i++) {
      const p = mesh.position.clone().addScaledVector(tangent, rand(BARRIER_W / 2));
      ctx.fx.world.emit(p, new THREE.Vector3(rand(0.3), 1.5 + Math.random() * 2, rand(0.3)), C(0xc8fff0), C(0x14a080), 0.18, 0.05, 0.8 + Math.random() * 0.6, 1, 0);
    }
    ctx.player.shake(0.15);
    ctx.sfx.barrier();
    return b;
  }

  /** = barrierBlocking lama (gerak goblin). */
  function blocking(p0: THREE.Vector3, p1: THREE.Vector3, pad: number): Barrier | null {
    for (const b of list) {
      const c = b.mesh.position;
      const d1 = _gv2.subVectors(p1, c).dot(b.normal);
      if (Math.abs(_gv2.dot(b.tangent)) > BARRIER_W / 2 + pad) continue;
      const d0 = _gv2.subVectors(p0, c).dot(b.normal);
      if (Math.abs(d1) < pad || Math.sign(d0) !== Math.sign(d1)) return b;
    }
    return null;
  }

  /** Cek perisai di loop proyektil lama: perisai terakhir yang ditembus menang. */
  function projectileCross(prev: THREE.Vector3, P: THREE.Vector3): THREE.Vector3 | null {
    let hitN: THREE.Vector3 | null = null;
    for (const b of list) {
      const d0 = _v1.subVectors(prev, b.mesh.position).dot(b.normal), d1 = _v2.subVectors(P, b.mesh.position).dot(b.normal);
      if (Math.sign(d0) !== Math.sign(d1) && Math.abs(_v2.dot(b.tangent)) < BARRIER_W / 2 && P.y < BARRIER_H) {
        hitN = b.normal.clone().multiplyScalar(Math.sign(d0) || 1);
        b.t = Math.max(b.t, 0); b.hitFlash = 1; // (lama: max(t, 0) tidak mengurangi umur)
      }
    }
    return hitN;
  }

  function damage(b: Barrier, seconds: number): void {
    b.t += seconds; b.hitFlash = 1;
  }

  function update(dt: number, t: number): void {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.t += dt;
      const u = b.mesh.material.uniforms;
      u.uTime.value = t;
      u.uReveal.value = Math.min(1.06, b.t / 0.35);
      const hf = (b.hitFlash = (b.hitFlash || 0) * Math.exp(-dt * 6));
      u.uFade.value = Math.min(1, (b.life - b.t) / 0.6) * (1 + hf * 2);
      if (b.t >= b.life) { scene.remove(b.mesh); b.mesh.material.dispose(); list.splice(i, 1); }
    }
  }

  function clear(): void {
    // Lama: hanya dilepas dari scene (material tidak di-dispose)
    for (const b of list) scene.remove(b.mesh);
    list.length = 0;
  }

  return {
    list,
    placement,
    setPreview,
    spawn,
    has: (b) => list.includes(b as BarrierImpl),
    blocking,
    projectileCross,
    damage,
    meshes: () => list.map((b) => b.mesh),
    update,
    clear,
  };
}
