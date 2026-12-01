import * as THREE from 'three';

export const rand = (a = 1): number => (Math.random() * 2 - 1) * a;
export const rvec = (a = 1): THREE.Vector3 => new THREE.Vector3(rand(a), rand(a), rand(a));
export const C = (hex: THREE.ColorRepresentation): THREE.Color => new THREE.Color(hex);
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Faktor smoothing eksponensial yang tidak bergantung frame rate. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const worldPos = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
