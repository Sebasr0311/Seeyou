import { describe, expect, it } from 'vitest';
import { easeOutCubic, GLIDE_MAX_JUMP_M, interpolateLngLat, isInBounds, shouldGlide } from './marker-glide';

describe('easeOutCubic', () => {
  it('starts at 0, ends at 1 and front-loads progress', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });

  it('clamps out-of-range progress', () => {
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });
});

describe('interpolateLngLat', () => {
  const a: [number, number] = [-74.1, 4.6];
  const b: [number, number] = [-74.0, 4.7];

  it('returns the endpoints at t=0 and t=1', () => {
    expect(interpolateLngLat(a, b, 0)).toEqual(a);
    expect(interpolateLngLat(a, b, 1)).toEqual(b);
  });

  it('interpolates linearly in between', () => {
    const [lng, lat] = interpolateLngLat(a, b, 0.5);
    expect(lng).toBeCloseTo(-74.05, 10);
    expect(lat).toBeCloseTo(4.65, 10);
  });

  it('takes the short way across the antimeridian', () => {
    const [lng] = interpolateLngLat([179.9, 0], [-179.9, 0], 0.5);
    expect(Math.abs(lng)).toBeCloseTo(180, 5);
  });
});

describe('shouldGlide', () => {
  it('glides short moves', () => {
    expect(shouldGlide([-74.08, 4.6], [-74.079, 4.601])).toBe(true);
  });

  it('jumps for identical points', () => {
    expect(shouldGlide([-74.08, 4.6], [-74.08, 4.6])).toBe(false);
  });

  it('jumps (no glide) beyond the threshold', () => {
    // ~11 km north.
    expect(shouldGlide([-74.08, 4.6], [-74.08, 4.7])).toBe(false);
    expect(GLIDE_MAX_JUMP_M).toBe(2000);
  });

  it('respects a custom threshold', () => {
    expect(shouldGlide([-74.08, 4.6], [-74.08, 4.7], 20_000)).toBe(true);
  });
});

describe('isInBounds', () => {
  const bounds: [number, number, number, number] = [-74.2, 4.5, -74.0, 4.7];

  it('treats unknown bounds as visible', () => {
    expect(isInBounds([-74.1, 4.6], null)).toBe(true);
  });

  it('detects points inside and outside the viewport', () => {
    expect(isInBounds([-74.1, 4.6], bounds)).toBe(true);
    expect(isInBounds([-73.5, 4.6], bounds)).toBe(false);
    expect(isInBounds([-74.1, 5.0], bounds)).toBe(false);
  });

  it('handles viewports that cross the antimeridian', () => {
    expect(isInBounds([179.5, 0], [179, -1, -179, 1])).toBe(true);
    expect(isInBounds([-179.5, 0], [179, -1, -179, 1])).toBe(true);
    expect(isInBounds([0, 0], [179, -1, -179, 1])).toBe(false);
  });
});
