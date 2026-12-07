import { describe, expect, it } from 'vitest';
import { countUpFrame } from './count-up';

describe('countUpFrame', () => {
  it('returns the start value at t=0 and the target at t=1', () => {
    expect(countUpFrame(10, 40, 0)).toBe(10);
    expect(countUpFrame(10, 40, 1)).toBe(40);
  });

  it('rounds intermediate frames to integers', () => {
    const v = countUpFrame(0, 7, 0.5);
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(7);
  });

  it('counts down as well as up', () => {
    const v = countUpFrame(80, 20, 0.5);
    expect(v).toBeLessThan(80);
    expect(v).toBeGreaterThan(20);
  });

  it('clamps progress', () => {
    expect(countUpFrame(1, 5, -1)).toBe(1);
    expect(countUpFrame(1, 5, 3)).toBe(5);
  });
});
