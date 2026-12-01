import type { GoblinType, ModeId } from './types';

export type GameEvents = {
  playerHurt: { amount: number; hp: number };
  playerDied: Record<string, never>;
  goblinKilled: { type: GoblinType };
  waveStart: { wave: number; count: number };
  waveCleared: { wave: number };
  modeStart: { mode: ModeId };
};

type Handler<T> = (payload: T) => void;

/** Event bus kecil bertipe untuk urusan lintas modul (HUD, suara, mode). */
export class EventBus<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Handler<E[K]>[] } = {};

  on<K extends keyof E>(type: K, fn: Handler<E[K]>): () => void {
    (this.handlers[type] ||= []).push(fn);
    return () => {
      const list = this.handlers[type];
      if (list) list.splice(list.indexOf(fn), 1);
    };
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    for (const fn of this.handlers[type] ?? []) fn(payload);
  }
}
