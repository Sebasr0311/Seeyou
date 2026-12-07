import { describe, expect, it } from 'vitest';
import { bearingDegrees, boundsOf, circlePolygon, distanceMeters, isValidCoordinate } from './geo';

describe('geo', () => {
  it('computes haversine distance between two known points', () => {
    // Bogotá (Plaza de Bolívar) -> Medellín (Parque Berrío): ~240 km
    const d = distanceMeters({ latitude: 4.5981, longitude: -74.0761 }, { latitude: 6.2518, longitude: -75.5636 });
    expect(d).toBeGreaterThan(235_000);
    expect(d).toBeLessThan(250_000);
  });

  it('returns zero for identical points', () => {
    const p = { latitude: 10.4631, longitude: -73.2532 };
    expect(distanceMeters(p, p)).toBe(0);
  });

  it('computes bearing north and east', () => {
    expect(bearingDegrees({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(0, 5);
    expect(bearingDegrees({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(90, 5);
  });

  it('validates coordinate ranges', () => {
    expect(isValidCoordinate({ latitude: 91, longitude: 0 })).toBe(false);
    expect(isValidCoordinate({ latitude: 0, longitude: -181 })).toBe(false);
    expect(isValidCoordinate({ latitude: Number.NaN, longitude: 0 })).toBe(false);
    expect(isValidCoordinate({ latitude: 10, longitude: -73 })).toBe(true);
  });

  it('builds padded bounds and handles empty input', () => {
    expect(boundsOf([])).toBeNull();
    const b = boundsOf([{ latitude: 10, longitude: -73 }])!;
    expect(b[0]).toBeLessThan(-73);
    expect(b[2]).toBeGreaterThan(-73);
  });

  it('creates a closed circle polygon whose vertices sit on the radius', () => {
    const c = { latitude: 10.47, longitude: -73.25 };
    const ring = circlePolygon(c, 300, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]![0]).toBeCloseTo(ring[32]![0], 9);
    for (const [lng, lat] of ring) {
      expect(distanceMeters(c, { latitude: lat, longitude: lng })).toBeCloseTo(300, 0);
    }
  });
});
