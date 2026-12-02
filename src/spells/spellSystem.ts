import type { GameContext, PoseName, Side, SpellDef, SpellSystem } from '../core/types';
import { worldPos } from '../core/math';
import { EQUIP_FREQ, SPELL_DEFS, spellByCode } from './defs';
import { createHandFx } from './handFx';
import { createLightning } from './lightning';
import { createProjectiles } from './projectiles';
import { createTsunami } from './tsunami';
import type { SpellRuntime } from './runtime';

/** Mesin state sihir: siapkan (equip) → lepaskan (cast) → cooldown. */
export function createSpellSystem(ctx: GameContext): SpellSystem {
  const rt: SpellRuntime = { state: 'idle', active: null, equipT: 0, castT: 0, released: false, queuedCast: false };
  const cooldowns: Record<string, number> = Object.fromEntries(SPELL_DEFS.map((s) => [s.code, 0]));
  const denyHandlers: ((code: string) => void)[] = [];

  const handFx = createHandFx(ctx, rt);
  const projectiles = createProjectiles(ctx);
  const lightning = createLightning(ctx);
  const tsunami = createTsunami(ctx);

  function equip(code: string): void {
    const sp = spellByCode(code);
    if (!sp || !ctx.arms.loaded || ctx.player.dead || rt.state === 'casting') return;
    if (rt.state === 'ready' && rt.active === sp) { cancel(); return; }
    if (cooldowns[code] > 0) {
      for (const fn of denyHandlers) fn(code);
      return;
    }
    rt.active = sp; rt.state = 'ready'; rt.equipT = 0; rt.queuedCast = false;
    ctx.sfx.equip(EQUIP_FREQ[sp.id]);
  }

  function cancel(): void {
    if (rt.state === 'ready') { rt.state = 'idle'; rt.active = null; }
  }

  function cast(): void {
    if (rt.state !== 'ready' || !rt.active || ctx.player.dead) return;
    if (rt.equipT < rt.active.readyDelay) { rt.queuedCast = true; return; } // klik terlalu cepat → eksekusi saat siap
    rt.state = 'casting'; rt.castT = 0; rt.released = false;
  }

  /** Efek saat sihir benar-benar dilepas. */
  function onRelease(sp: SpellDef): void {
    const { R, L } = ctx.arms;
    const amounts = handFx.amounts;
    if (sp.id === 'fire') {
      const from = worldPos(R.anchors.orb);
      projectiles.spawn('fire', from, ctx.combat.aim().point);
      amounts.fire = 0; ctx.sfx.fire();
    } else if (sp.id === 'bolt') {
      lightning.strike(worldPos(L.anchors.index));
      amounts.bolt = 0;
    } else if (sp.id === 'barrier') {
      ctx.barriers.spawn(); amounts.barrier = 0;
    } else if (sp.id === 'nova') {
      const from = worldPos(R.anchors.palm).lerp(worldPos(L.anchors.palm), 0.5);
      projectiles.spawn('nova', from, ctx.combat.aim().point);
      amounts.nova = 0; ctx.player.shake(0.35); ctx.sfx.nova();
    } else if (sp.id === 'tsunami') {
      tsunami.spawn(); amounts.tsunami = 0;
    }
  }

  function updateState(dt: number): void {
    for (const k in cooldowns) cooldowns[k] = Math.max(0, cooldowns[k] - dt);
    if (rt.state === 'ready' && rt.active) {
      rt.equipT += dt;
      if (rt.queuedCast && rt.equipT >= rt.active.readyDelay) { rt.queuedCast = false; cast(); }
    }
    if (rt.state === 'casting' && rt.active) {
      const sp = rt.active;
      rt.castT += dt;
      if (!rt.released && rt.castT >= sp.release) { rt.released = true; onRelease(sp); cooldowns[sp.code] = sp.cd; }
      if (rt.castT >= sp.castTime) { rt.state = 'idle'; rt.active = null; }
    }
  }

  function poseFor(key: Side): { pose: PoseName; speed: number } {
    const sp = rt.active;
    if (rt.state === 'ready' && sp) return { pose: sp.ready[key], speed: 12 };
    if (rt.state === 'casting' && sp) {
      const thrust = rt.castT < sp.hold;
      return { pose: thrust ? sp.cast[key] : 'idle', speed: thrust ? 30 : 9 };
    }
    return { pose: 'idle', speed: 10 };
  }

  function reset(): void {
    rt.state = 'idle'; rt.active = null;
    for (const k in cooldowns) cooldowns[k] = 0;
  }

  // gameOver() lama hanya `state = 'idle'; active = null;` — cooldown dibiarkan terus berjalan
  // (HUD tetap menghitung mundur). Reset cooldown penuh hanya lewat reset() di startMode.
  ctx.events.on('playerDied', () => { rt.state = 'idle'; rt.active = null; });

  return {
    defs: SPELL_DEFS,
    get state() { return rt.state; },
    get active() { return rt.active; },
    get equipT() { return rt.equipT; },
    get castT() { return rt.castT; },
    cooldown: (code) => cooldowns[code] ?? 0,
    equip,
    cast,
    cancel,
    reset,
    poseFor,
    onDeny(fn) { denyHandlers.push(fn); },
    updateState,
    updateHandFx: (dt, t) => handFx.update(dt, t),
    updateWorld(dt, t) {
      projectiles.update(dt, t); // proyektil dulu, lalu sinar petir
      lightning.update(dt);
      tsunami.update(dt, t);
    },
    clearWorld() {
      projectiles.clear();
      lightning.clear();
      tsunami.clear();
    },
  };
}
