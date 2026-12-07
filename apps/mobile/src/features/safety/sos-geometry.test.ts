import { describe, expect, it } from 'vitest';
import { accuracyPolygon, validSosPoint } from './sos-geometry';

describe('SOS map geometry', () => {
  it('does not treat missing coordinates as zero', () => {
    expect(validSosPoint(null, null, null)).toBeNull();
    expect(validSosPoint(0, 0, null)).toEqual({ lat: 0, lng: 0, accuracy: null });
  });
  it('rejects non-finite and out-of-range coordinates', () => {
    expect(validSosPoint(NaN, 1, 10)).toBeNull();
    expect(validSosPoint(91, 0, 10)).toBeNull();
    expect(validSosPoint(0, -181, 10)).toBeNull();
  });
  it('keeps an unknown accuracy unknown', () => {
    expect(validSosPoint(1, 1, -1)?.accuracy).toBeNull();
    expect(accuracyPolygon({ lat: 1, lng: 1, accuracy: null })).toBeNull();
  });
  it('closes the geodesic uncertainty ring', () => {
    const ring = accuracyPolygon({ lat: 4.71, lng: -74.07, accuracy: 100 })?.geometry.coordinates[0];
    expect(ring).toHaveLength(65);
    expect(ring?.[0]).toEqual(ring?.[64]);
    expect(ring?.every((coordinate) => coordinate.every(Number.isFinite))).toBe(true);
  });
});
