import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationBudget, AnimationWorkQueue } from './animation-budget';
afterEach(() => vi.useRealTimers());
describe('shared animated media budget', () => {
  it('caps concurrent players, rotates fairly, and releases before granting', () => {
    vi.useFakeTimers();
    const budget = new AnimationBudget(3, 3000);
    let running = 0, peak = 0;
    const seen = new Set<number>();
    const tickets = Array.from({ length: 21 }, (_, i) => budget.register(active => {
      running += active ? 1 : -1; peak = Math.max(peak, running); if (active) seen.add(i);
    }));
    tickets.forEach(ticket => ticket.visible(true));
    expect(running).toBe(3);
    vi.advanceTimersByTime(21000);
    expect(peak).toBe(3); expect(seen.size).toBe(21);
    tickets.forEach(ticket => ticket.visible(false)); expect(running).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    tickets.forEach(ticket => ticket.dispose());
  });
  it('bounds async work, yields between jobs and recovers from rejection', async () => {
    vi.useFakeTimers();
    const queue = new AnimationWorkQueue(1); let running = 0, peak = 0;
    const work = (fail = false) => queue.run(async () => { running++; peak = Math.max(peak, running); await Promise.resolve(); running--; if (fail) throw Error('bad'); return 1; });
    const result = Promise.allSettled([work(), work(true), work(), work()]);
    await vi.runAllTimersAsync();
    expect((await result).map(item => item.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    expect(peak).toBe(1);
  });
});
