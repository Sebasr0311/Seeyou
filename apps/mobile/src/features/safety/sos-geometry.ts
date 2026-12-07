export interface SosPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
}

export function validSosPoint(lat: number | null, lng: number | null, accuracy: number | null): SosPoint | null {
  if (
    lat == null ||
    lng == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return null;
  return { lat, lng, accuracy: accuracy != null && Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null };
}

/** Geodesic uncertainty ring in metres, rather than a misleading fixed pixel circle. */
export function accuracyPolygon(point: SosPoint): GeoJSON.Feature<GeoJSON.Polygon> | null {
  if (point.accuracy == null || point.accuracy === 0) return null;
  const angularDistance = Math.min(point.accuracy, Math.PI * 6_371_008.8) / 6_371_008.8;
  const lat = (point.lat * Math.PI) / 180;
  const lng = (point.lng * Math.PI) / 180;
  const coordinates: number[][] = [];
  for (let i = 0; i <= 64; i++) {
    const bearing = ((i % 64) * 2 * Math.PI) / 64;
    const y = Math.asin(
      Math.max(
        -1,
        Math.min(
          1,
          Math.sin(lat) * Math.cos(angularDistance) + Math.cos(lat) * Math.sin(angularDistance) * Math.cos(bearing),
        ),
      ),
    );
    const x =
      lng +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat),
        Math.cos(angularDistance) - Math.sin(lat) * Math.sin(y),
      );
    coordinates.push([(x * 180) / Math.PI, (y * 180) / Math.PI]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coordinates] } };
}
