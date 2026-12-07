import { describe, expect, it } from 'vitest';
import type { HistoryPoint } from '@/core/api/types';
import { historySegments, historyStats } from './history';

const point = (minutes: number, lng = -74): HistoryPoint => ({
  lat: 4.65,
  lng,
  observed_at: new Date(Date.UTC(2026, 0, 1, 0, minutes)).toISOString(),
  accuracy_m: 10,
  speed_mps: null,
  activity: 'UNKNOWN',
});
describe('own history privacy boundaries', () => {
  it('splits gaps over ten minutes, but keeps exactly ten minutes connected', () => {
    expect(historySegments([point(0), point(10), point(21)]).map((s) => s.length)).toEqual([2, 1]);
  });
  it('sorts without mutating inputs and excludes invalid samples', () => {
    const input = [point(5), point(0), { ...point(6), lat: NaN }];
    expect(historySegments(input)[0]?.map((p) => p.observed_at)).toEqual([point(0).observed_at, point(5).observed_at]);
    expect(input[0]?.observed_at).toBe(point(5).observed_at);
  });
  it('does not add distance or time across a gap', () => {
    const stats = historyStats(historySegments([point(0), point(1, -73.999), point(30, -72)]));
    expect(stats.distance).toBeGreaterThan(100);
    expect(stats.distance).toBeLessThan(120);
    expect(stats.movingMs).toBe(0);
    expect(stats.count).toBe(3);
  });
  it('counts known movement only within valid segments', () => {
    const stats = historyStats(historySegments([{ ...point(0), speed_mps: 2 }, point(1), point(30)]));
    expect(stats.movingMs).toBe(60_000);
  });
  it('handles empty and singleton histories', () => {
    expect(historyStats(historySegments([]))).toEqual({ distance: 0, movingMs: 0, count: 0 });
    expect(historyStats(historySegments([point(0)]))).toEqual({ distance: 0, movingMs: 0, count: 1 });
  });
});
