import * as THREE from 'three';
import type { ParticleSystem } from '../core/types';

// ================== SISTEM PARTIKEL ==================

const VERT = `
            attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
            uniform float uScale; varying vec3 vColor; varying float vAlpha;
            void main() {
              vColor = aColor; vAlpha = aAlpha;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = min(aSize * uScale / max(-mv.z, 0.01), 300.0);
              gl_Position = projectionMatrix * mv;
            }`;
const FRAG = `
            varying vec3 vColor; varying float vAlpha;
            void main() {
              float d = length(gl_PointCoord - 0.5) * 2.0;
              float a = pow(max(0.0, 1.0 - d), 1.6);
              gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
            }`;

/** Partikel titik aditif dengan buffer tetap (swap-remove saat mati). */
export class Particles implements ParticleSystem {
  readonly max: number;
  n = 0;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vel: Float32Array;
  private readonly c0: Float32Array;
  private readonly c1: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly s0: Float32Array;
  private readonly s1: Float32Array;
  private readonly drag: Float32Array;
  private readonly grav: Float32Array;
  private readonly aPos: THREE.BufferAttribute;
  private readonly aCol: THREE.BufferAttribute;
  private readonly aSize: THREE.BufferAttribute;
  private readonly aAlpha: THREE.BufferAttribute;
  readonly mat: THREE.ShaderMaterial;
  readonly points: THREE.Points;

  constructor(max: number, parent: THREE.Object3D, layer = 0) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.c0 = new Float32Array(max * 3); this.c1 = new Float32Array(max * 3);
    this.age = new Float32Array(max); this.life = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos); geo.setAttribute('aColor', this.aCol);
    geo.setAttribute('aSize', this.aSize); geo.setAttribute('aAlpha', this.aAlpha);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.layers.set(layer);
    this.points.renderOrder = 5;
    parent.add(this.points);
  }

  emit(p: THREE.Vector3, v: THREE.Vector3, c0: THREE.Color, c1: THREE.Color, s0: number, s1: number, life: number, drag = 0, grav = 0): void {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.vel[i3] = v.x; this.vel[i3 + 1] = v.y; this.vel[i3 + 2] = v.z;
    this.c0[i3] = c0.r; this.c0[i3 + 1] = c0.g; this.c0[i3 + 2] = c0.b;
    this.c1[i3] = c1.r; this.c1[i3 + 1] = c1.g; this.c1[i3 + 2] = c1.b;
    this.s0[i] = s0; this.s1[i] = s1; this.age[i] = 0; this.life[i] = life;
    this.drag[i] = drag; this.grav[i] = grav;
  }

  private kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    const copy3 = (a: Float32Array): void => { a[i * 3] = a[j * 3]; a[i * 3 + 1] = a[j * 3 + 1]; a[i * 3 + 2] = a[j * 3 + 2]; };
    copy3(this.pos); copy3(this.vel); copy3(this.c0); copy3(this.c1);
    for (const a of [this.s0, this.s1, this.age, this.life, this.drag, this.grav]) a[i] = a[j];
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this.kill(i); i--; continue; }
      const i3 = i * 3, t = this.age[i] / this.life[i];
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      for (let k = 0; k < 3; k++) this.col[i3 + k] = this.c0[i3 + k] + (this.c1[i3 + k] - this.c0[i3 + k]) * t;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.alpha[i] = Math.min(1, this.age[i] * 25) * (1 - t) * (1 - t * 0.3);
    }
    const geo = this.points.geometry;
    geo.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aAlpha.needsUpdate = true;
  }

  setScale(s: number): void {
    this.mat.uniforms.uScale.value = s;
  }
}
