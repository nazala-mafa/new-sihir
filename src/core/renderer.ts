import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LAYER_VIEW } from '../config';
import type { RenderKit } from './types';

/** Renderer, scene, kamera, envMap, dan render dua pass (dunia lalu viewmodel). */
export function createRenderKit(): RenderKit {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.autoClear = false;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  renderer.setClearColor(0x1a1d24); // bukan scene.background: itu memaksa clear di pass tangan
  scene.fog = new THREE.Fog(0x1a1d24, 15, 45);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.02, 100);
  scene.add(camera);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  // Induk kedua lengan (viewmodel)
  const viewRoot = new THREE.Group();
  camera.add(viewRoot);

  const particleScale = (): number =>
    renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

  return {
    renderer,
    scene,
    camera,
    viewRoot,
    envMap,
    render() {
      renderer.clear();
      renderer.shadowMap.needsUpdate = true;
      camera.layers.set(0);
      renderer.render(scene, camera);
      renderer.clearDepth();
      camera.layers.set(LAYER_VIEW);
      renderer.render(scene, camera);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      return particleScale();
    },
    particleScale,
  };
}
