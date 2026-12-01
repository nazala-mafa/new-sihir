import * as THREE from 'three';
import { LAYER_VIEW } from '../config';
import { C, rvec } from '../core/math';
import type { ExplodeOptions, Fx, GameContext } from '../core/types';
import { createLightPool } from './lights';
import { Particles } from './particles';
import { glowTex, scorchTex } from './textures';

export { Particles } from './particles';
export { Ribbon, boltPath } from './ribbon';
export { createLightPool } from './lights';
export { glowTex, stripeTex, scorchTex, skinBump } from './textures';

/** Material bola gelombang kejut (fresnel aditif). */
export const fresnelMat = (color: THREE.ColorRepresentation): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uFade: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uFade; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(uColor * (f * 1.6 + 0.05) * uFade, 1.0); }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

type DecalMesh = THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
type ShockMesh = THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
interface Decal { m: DecalMesh; t: number }
interface Shockwave { m: ShockMesh; t: number; life: number; size: number }

const _v1 = new THREE.Vector3();

export function createFx(ctx: GameContext): Fx {
  const { scene, camera } = ctx.render;
  const world = new Particles(4000, scene, 0);
  const view = new Particles(1200, camera, LAYER_VIEW);
  const lights = createLightPool(scene);
  const decals: Decal[] = [];
  const shockwaves: Shockwave[] = [];

  function setScale(s: number): void {
    world.setScale(s);
    view.setScale(s);
  }
  setScale(ctx.render.particleScale());

  function glowSprite(color: THREE.ColorRepresentation, size: number, layer: number): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    }));
    s.scale.setScalar(size); s.layers.set(layer); s.renderOrder = 7;
    return s;
  }

  function disposeDecal(d: Decal): void {
    scene.remove(d.m); d.m.geometry.dispose(); d.m.material.dispose();
  }
  function disposeShockwave(s: Shockwave): void {
    scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose();
  }

  function addDecal(point: THREE.Vector3, normal: THREE.Vector3, size: number): void {
    const m: DecalMesh = new THREE.Mesh(new THREE.CircleGeometry(size, 24), new THREE.MeshBasicMaterial({
      map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    }));
    m.position.copy(point).addScaledVector(normal, 0.01);
    m.lookAt(_v1.copy(m.position).add(normal));
    m.rotateZ(Math.random() * 6.28);
    scene.add(m);
    decals.push({ m, t: 0 });
    if (decals.length > 24) disposeDecal(decals.shift()!);
  }

  function explode(point: THREE.Vector3, normal: THREE.Vector3, {
    scale = 1, c0 = C(0xffe08a), c1 = C(0xff3300), spark = C(0xffc070), light = 0xff7a2a, ring = null, dmg = 0, radius = 0,
  }: ExplodeOptions = {}): void {
    if (dmg) ctx.combat.damageRadius(point, radius, dmg, 5 * Math.sqrt(scale));
    const n = Math.floor(70 * scale);
    for (let i = 0; i < n; i++) {
      const v = rvec(1).add(_v1.copy(normal).multiplyScalar(0.8)).normalize().multiplyScalar((2 + Math.random() * 4) * scale);
      world.emit(point, v, c0, c1, 0.5 * scale, 1.4 * scale, 0.4 + Math.random() * 0.5, 4, -1.5);
    }
    for (let i = 0; i < n * 0.6; i++) {
      const v = rvec(1).add(_v1.copy(normal)).normalize().multiplyScalar((5 + Math.random() * 9) * Math.sqrt(scale));
      world.emit(point, v, spark, C(0xff4400), 0.08, 0.02, 0.5 + Math.random() * 0.8, 1, 9);
    }
    world.emit(point, new THREE.Vector3(), C(0xffffff), c0, 2.5 * scale, 4 * scale, 0.18);
    const l = lights.take(light);
    l.position.copy(point).addScaledVector(normal, 0.5);
    l.intensity = 60 * scale; l.distance = 14 * scale;
    lights.release(l, 5);
    addDecal(point, normal, 0.9 * scale);
    if (ring) {
      const s: ShockMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), fresnelMat(ring));
      s.position.copy(point); scene.add(s);
      shockwaves.push({ m: s, t: 0, life: 0.7, size: 7 * scale });
    }
    const d = camera.position.distanceTo(point);
    ctx.player.shake(Math.max(0, 1 - d / (25 * scale)) * 0.6 * scale);
    ctx.sfx.boom(scale * Math.max(0.3, 1 - d / 40));
  }

  return {
    world,
    view,
    lights,
    glowSprite,
    addDecal,
    explode,
    setScale,
    update(dt) {
      // Gelombang kejut
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const s = shockwaves[i];
        s.t += dt;
        const f = s.t / s.life;
        s.m.scale.setScalar(0.2 + s.size * (1 - Math.pow(1 - f, 3)));
        s.m.material.uniforms.uFade.value = 1 - f;
        if (f >= 1) { disposeShockwave(s); shockwaves.splice(i, 1); }
      }
      // Bekas hangus memudar perlahan
      for (const d of decals) { d.t += dt; d.m.material.opacity = Math.min(1, Math.max(0, 1 - (d.t - 12) / 4)); }
      // Lampu kolam memudar
      lights.update(dt);
      world.update(dt);
      view.update(dt);
    },
    clear() {
      for (const d of decals) disposeDecal(d);
      decals.length = 0;
      for (const s of shockwaves) disposeShockwave(s);
      shockwaves.length = 0;
    },
  };
}
