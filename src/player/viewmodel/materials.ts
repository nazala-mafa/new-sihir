import * as THREE from 'three';
import { skinBump } from '../../fx/textures';

// ================== MATERIAL TANGAN ==================

export interface ViewmodelMaterials {
  readonly skin: THREE.MeshPhysicalMaterial;
  readonly leather: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly cloth: THREE.MeshStandardMaterial;
  readonly cuff: THREE.MeshStandardMaterial;
}

/** Material bersama untuk kedua lengan (kulit, bracer kulit, logam, kain, manset). */
export function createViewmodelMaterials(envMap: THREE.Texture): ViewmodelMaterials {
  const skin = new THREE.MeshPhysicalMaterial({
    color: 0xc98d6c, roughness: 0.52, metalness: 0,
    sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffb399),
    clearcoat: 0.12, clearcoatRoughness: 0.55,
    bumpMap: skinBump, bumpScale: 0.35,
    envMap, envMapIntensity: 0.35,
  });
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.62, envMap, envMapIntensity: 0.4, side: THREE.DoubleSide });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9a25a, roughness: 0.3, metalness: 1, envMap, envMapIntensity: 1 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1d2333, roughness: 0.95, envMap, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const cuff = new THREE.MeshStandardMaterial({ color: 0x2b3450, roughness: 0.9 });
  return { skin, leather, metal, cloth, cuff };
}
