import * as THREE from 'three';
import { stripeTex } from './textures';

// ================== PITA PETIR (ribbon menghadap kamera) ==================

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();

export class Ribbon {
  readonly max: number;
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  private readonly p: Float32Array;
  private readonly attr: THREE.BufferAttribute;

  constructor(maxPts: number, color: THREE.ColorRepresentation, parent: THREE.Object3D, layer = 0) {
    this.max = maxPts;
    const geo = new THREE.BufferGeometry();
    this.p = new Float32Array(maxPts * 2 * 3);
    const uv = new Float32Array(maxPts * 2 * 2), idx: number[] = [];
    for (let i = 0; i < maxPts; i++) {
      uv.set([i / (maxPts - 1), 0, i / (maxPts - 1), 1], i * 4);
      if (i < maxPts - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    this.attr = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.attr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({
      map: stripeTex, color, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.layers.set(layer); this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** pts & eye dalam ruang lokal parent. */
  set(pts: THREE.Vector3[], eye: THREE.Vector3, width: number): void {
    const n = Math.min(pts.length, this.max);
    const t = _v1, side = _v2, v = _v3;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      t.subVectors(b, a).normalize();
      v.subVectors(eye, pts[i]);
      side.crossVectors(t, v).normalize().multiplyScalar(width * (1 - 0.6 * (i / (n - 1))));
      this.p.set([pts[i].x - side.x, pts[i].y - side.y, pts[i].z - side.z, pts[i].x + side.x, pts[i].y + side.y, pts[i].z + side.z], i * 6);
    }
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
    this.attr.needsUpdate = true;
    this.mesh.visible = true;
  }
}

/** Jalur petir bergerigi dari a ke b. */
export function boltPath(a: THREE.Vector3, b: THREE.Vector3, segs: number, jitter: number): THREE.Vector3[] {
  const dir = _v4.subVectors(b, a);
  const len = dir.length();
  dir.normalize();
  const u = new THREE.Vector3(0, 1, 0);
  if (Math.abs(dir.y) > 0.9) u.set(1, 0, 0);
  const p1 = new THREE.Vector3().crossVectors(dir, u).normalize();
  const p2 = new THREE.Vector3().crossVectors(dir, p1).normalize();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs, env = Math.sin(Math.PI * f) * jitter * len;
    const p = new THREE.Vector3().lerpVectors(a, b, f);
    if (i > 0 && i < segs) p.addScaledVector(p1, (Math.random() - 0.5) * env).addScaledVector(p2, (Math.random() - 0.5) * env);
    pts.push(p);
  }
  return pts;
}
