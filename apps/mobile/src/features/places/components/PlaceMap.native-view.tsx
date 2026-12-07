import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { useMapStyle } from '@/features/map/hooks/useMapStyle';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { circlePolygon, boundsOf } from '@/features/location/domain/geo';
import { placesStrings } from '../strings';
import { MapFailure, type PlaceMapProps } from './PlaceMap';
import { PlaceIcon } from './PlaceIcon';

export const BOGOTA: [number, number] = [-74.08, 4.65];
export function NativePlaceMap({
  places = [],
  center = BOGOTA,
  radiusM,
  picker,
  onCenterChange,
  segments = [],
  onRetry,
}: PlaceMapProps & { onRetry: () => void }) {
  const { colors, dark } = useAppTheme();
  const { mapStyle, ready: styleReady } = useMapStyle();
  const t = useStrings(placesStrings);
  const [failed, setFailed] = useState(false);
  const bounds = useMemo(
    () =>
      boundsOf([
        ...places.map((p) => ({ latitude: p.lat, longitude: p.lng })),
        ...segments.flat().map((p) => ({ latitude: p.lat, longitude: p.lng })),
      ]),
    [places, segments],
  );
  const circles = useMemo<GeoJSON.FeatureCollection<GeoJSON.Polygon>>(
    () => ({
      type: 'FeatureCollection',
      features: (picker && radiusM
        ? [{ id: 'picker', lat: center[1], lng: center[0], radius_m: radiusM }]
        : places
      ).map((p) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [circlePolygon({ latitude: p.lat, longitude: p.lng }, p.radius_m)] },
      })),
    }),
    [places, center, picker, radiusM],
  );
  const lines = useMemo<GeoJSON.FeatureCollection<GeoJSON.LineString>>(
    () => ({
      type: 'FeatureCollection',
      features: segments
        .filter((s) => s.length > 1)
        .map((s) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: s.map((p) => [p.lng, p.lat]) },
        })),
    }),
    [segments],
  );
  if (failed) return <MapFailure retry={onRetry} />;
  return (
    <>
      {styleReady ? (
        <Map
          style={styles.fill}
          mapStyle={mapStyle}
          logo={false}
          attribution
          compass={false}
          accessibilityLabel={t(picker ? 'pickerLabel' : 'mapLabel')}
          onDidFailLoadingMap={() => setFailed(true)}
          onRegionDidChange={(e) => {
            if (picker && e.nativeEvent.userInteraction) onCenterChange?.(e.nativeEvent.center);
          }}
        >
          <Camera
            initialViewState={
              !picker && bounds ? { bounds, padding: { top: 40, right: 40, bottom: 40, left: 40 } } : { center, zoom: 14 }
            }
          />
          <GeoJSONSource id="place-circles" data={circles}>
            <Layer id="place-fill" type="fill" paint={{ 'fill-color': colors.primary, 'fill-opacity': 0.14 }} />
            <Layer
              id="place-outline"
              type="line"
              paint={{ 'line-color': colors.primary, 'line-width': 1.5, 'line-opacity': 0.5 }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="history-lines" data={lines}>
            <Layer
              id="history-line"
              type="line"
              paint={{ 'line-color': colors.primary, 'line-width': 4 }}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            />
          </GeoJSONSource>
          {!picker
            ? places.map((p) => (
                <Marker key={p.id} lngLat={[p.lng, p.lat]}>
                  <PlaceIcon name={p.icon} size={36} />
                </Marker>
              ))
            : null}
        </Map>
      ) : null}
      {picker ? (
        <View pointerEvents="none" style={styles.pin}>
          <MapPin size={42} fill={colors.primarySoft} color={colors.primary} />
        </View>
      ) : null}
    </>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  pin: { position: 'absolute', top: '50%', left: '50%', marginLeft: -21, marginTop: -42 },
});
