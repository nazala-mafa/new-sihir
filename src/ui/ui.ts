import type { GameContext, ModeId, Ui } from '../core/types';
import { PLAYER_MAX_HP } from '../config';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemen #${id} tidak ditemukan`);
  return el as T;
};

/** HUD kemampuan, bar HP, HUD serbuan, banner, vignette luka, dan menu/overlay. */
export function createUi(ctx: GameContext): Ui {
  const overlay = $('overlay'), statusEl = $('status');
  const menu = $('menu'), btnResume = $('btnResume');
  const hud = $('hud'), hint = $('hint');
  const raidHud = $('raidHud'), hpWrap = $('hpWrap');
  const hpBar = $('hpBar'), hpTxt = $('hpTxt');
  const banner = $('banner'), hurtEl = $('hurt');
  const bannerTitle = banner.querySelector('h2')!, bannerSub = banner.querySelector('p')!;
  let bannerT = 0;

  // --- Slot HUD kemampuan ---
  const slots: Record<string, { el: HTMLDivElement; cd: HTMLElement; t: HTMLElement }> = {};
  for (const sp of ctx.spells.defs) {
    const el = document.createElement('div');
    el.className = 'slot'; el.style.setProperty('--c', sp.color);
    el.innerHTML = `<span class="ico">${sp.icon}</span><span class="n">${sp.name}</span><div class="cd"></div><span class="t"></span><span class="k">${sp.key}</span>`;
    hud.appendChild(el);
    slots[sp.code] = { el, cd: el.querySelector<HTMLElement>('.cd')!, t: el.querySelector<HTMLElement>('.t')! };
  }
  ctx.spells.onDeny((code) => {
    const el = slots[code]?.el;
    if (!el) return;
    el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); // restart animasi
  });

  function showBanner(title: string, sub: string): void {
    bannerTitle.textContent = title;
    bannerSub.textContent = sub;
    banner.classList.add('show'); bannerT = 2.8;
  }

  // --- Menu & overlay ---
  menu.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement | null)?.closest('button');
    if (!b || !ctx.arms.loaded) return;
    ctx.sfx.init();
    if (b.dataset.mode) ctx.startMode(b.dataset.mode as ModeId);
    ctx.input.lock();
  });
  ctx.input.onLock(() => overlay.classList.add('hidden'));
  ctx.input.onUnlock(() => {
    overlay.classList.remove('hidden');
    btnResume.classList.toggle('hidden', !ctx.sessionActive || ctx.player.dead);
  });

  // --- Event permainan ---
  ctx.events.on('modeStart', ({ mode }) => {
    const training = mode === 'training';
    raidHud.classList.toggle('hidden', training);
    hpWrap.classList.toggle('hidden', training);
    statusEl.textContent = 'Jeda';
    if (!training) showBanner('Serbuan Goblin', 'Goblin akan keluar dari gua — bertahanlah!');
  });
  ctx.events.on('waveStart', ({ wave, count }) => showBanner(`Gelombang ${wave}`, `${count} goblin keluar dari gua!`));
  ctx.events.on('waveCleared', ({ wave }) => showBanner(`Gelombang ${wave} selesai`, '+25 nyawa — bersiap…'));
  ctx.events.on('playerDied', () => {
    statusEl.innerHTML = `<b>Kamu tumbang!</b><br>Bertahan sampai gelombang ${ctx.raid.wave} — ${ctx.raid.kills} goblin dikalahkan`;
    setTimeout(() => ctx.input.unlock(), 1200);
  });

  function updateSpellHud(): void {
    const sp = ctx.spells;
    for (const def of sp.defs) {
      const s = slots[def.code], cd = sp.cooldown(def.code);
      s.cd.style.setProperty('--p', `${(cd / def.cd) * 100}%`);
      s.t.textContent = cd > 0 ? String(Math.ceil(cd)) : '';
      s.el.classList.toggle('active', sp.active?.code === def.code);
    }
    hint.textContent = sp.state === 'ready' && sp.active ? `${sp.active.name} — klik kiri untuk melepaskan, klik kanan untuk batal` : '';
  }

  function updateModeHud(dt: number, t: number): void {
    if (bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove('show');
    const player = ctx.player;
    player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.5);
    const text = ctx.mode.hudText();
    if (text === null) { hurtEl.style.opacity = '0'; return; }
    const hp = player.hp;
    const low = hp > 0 && hp < 30 ? 0.25 + 0.15 * Math.sin(t * 4) : 0;
    hurtEl.style.opacity = String(Math.max(player.hurtFlash * 0.9, low));
    hpBar.style.width = hp + '%';
    hpBar.style.background = hp < 30 ? 'linear-gradient(90deg,#d13f3f,#e36a6a)' : '';
    hpTxt.textContent = `${Math.ceil(hp)} / ${PLAYER_MAX_HP}`;
    raidHud.textContent = text;
  }

  return {
    ready() {
      statusEl.textContent = 'Pilih mode permainan';
      menu.classList.remove('hidden');
    },
    showBanner,
    update(dt, t) {
      updateSpellHud();
      updateModeHud(dt, t);
    },
  };
}
