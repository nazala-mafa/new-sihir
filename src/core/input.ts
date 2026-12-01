import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import type { GameContext, Input } from './types';

/** Pointer lock, tombol yang ditekan, akumulasi gerak mouse, dan klik. */
export function createInput(ctx: GameContext): Input {
  const controls = new PointerLockControls(ctx.render.camera, document.body);
  const keys: Record<string, boolean> = {};
  const keyFns: ((code: string) => void)[] = [];
  const mouseFns: ((button: number) => void)[] = [];
  let mouseDX = 0, mouseDY = 0;

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (controls.isLocked && !e.repeat) for (const fn of keyFns) fn(e.code);
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('mousedown', (e) => {
    if (!controls.isLocked) return;
    for (const fn of mouseFns) fn(e.button);
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => {
    if (!controls.isLocked) return;
    mouseDX += e.movementX || 0; mouseDY += e.movementY || 0;
  });

  return {
    keys,
    get isLocked() { return controls.isLocked; },
    lock() { controls.lock(); },
    unlock() { controls.unlock(); },
    consumeMouse() {
      const m = { dx: mouseDX, dy: mouseDY };
      mouseDX = mouseDY = 0;
      return m;
    },
    onLock(fn) { controls.addEventListener('lock', () => fn()); },
    onUnlock(fn) { controls.addEventListener('unlock', () => fn()); },
    onKey(fn) { keyFns.push(fn); },
    onMouse(fn) { mouseFns.push(fn); },
  };
}
