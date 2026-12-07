import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { MapPin } from 'lucide-react-native';
import { useMapStyle } from '@/features/map/hooks/useMapStyle';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius } from '@/core/theme/tokens';
import { Button, EmptyState } from '@/shared/ui';
import { accuracyPolygon, type SosPoint } from './sos-geometry';
import { safetyStrings } from './strings';

export function SosMap({ point }: { point: SosPoint }) {
  const { dark, colors } = useAppTheme();
  const { mapStyle, ready: styleReady } = useMapStyle();
  const t = useStrings(safetyStrings);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const polygon = accuracyPolygon(point);
  if (failed)
    return (
      <EmptyState
        icon={MapPin}
        title={t('mapUnavailable')}
        action={
          <Button
            label={t('retry')}
            onPress={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        }
      />
    );
  return (
    <View style={styles.map} accessibilityLabel={t('location')}>
      {styleReady ? (
        <Map
          key={attempt}
          mapStyle={mapStyle}
          style={StyleSheet.absoluteFill}
          logo={false}
          attribution
          compass={false}
          onDidFailLoadingMap={() => setFailed(true)}
        >
          <Camera initialViewState={{ center: [point.lng, point.lat], zoom: 15 }} />
          {polygon ? (
            <GeoJSONSource id="sos-accuracy" data={polygon}>
              <Layer id="sos-accuracy-fill" type="fill" paint={{ 'fill-color': colors.danger, 'fill-opacity': 0.12 }} />
              <Layer id="sos-accuracy-border" type="line" paint={{ 'line-color': colors.danger, 'line-width': 1.5 }} />
            </GeoJSONSource>
          ) : null}
          <Marker lngLat={[point.lng, point.lat]}>
            <View style={[styles.marker, { backgroundColor: colors.danger, borderColor: colors.surface }]} />
          </Marker>
        </Map>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  map: { height: 280, borderRadius: radius.xl, overflow: 'hidden' },
  marker: { width: 22, height: 22, borderRadius: 11, borderWidth: 4 },
});
