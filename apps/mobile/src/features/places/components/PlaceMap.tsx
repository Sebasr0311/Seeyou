import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { radius } from '@/core/theme/tokens';
import { Button, Text } from '@/shared/ui';
import { placesStrings } from '../strings';
import type { Place } from '@/core/api/types';
import type { HistoryPoint } from '@/core/api/types';

export type MapPlace = Pick<Place, 'id' | 'lat' | 'lng' | 'radius_m' | 'icon'>;
export interface PlaceMapProps {
  places?: MapPlace[];
  center?: [number, number];
  radiusM?: number;
  picker?: boolean;
  onCenterChange?: (center: [number, number]) => void;
  segments?: HistoryPoint[][];
  height?: number;
}

/** Native-only module is loaded lazily so web never imports native MapLibre. */
export function PlaceMap(props: PlaceMapProps) {
  const t = useStrings(placesStrings);
  const [attempt, setAttempt] = useState(0);
  const Native = useMemo(
    () =>
      Platform.OS === 'web'
        ? null
        : (require('./PlaceMap.native-view') as typeof import('./PlaceMap.native-view')).NativePlaceMap,
    [],
  );
  return (
    <View style={[styles.map, { height: props.height ?? 220 }]}>
      {Native ? (
        <Native key={attempt} {...props} onRetry={() => setAttempt((v) => v + 1)} />
      ) : (
        <View style={styles.fallback}>
          <MapPin size={28} />
          <Text align="center" tone="secondary">
            {t('mapUnavailable')}
          </Text>
          {props.picker ? (
            <Text align="center" variant="caption">
              {t('center')}: {props.center?.[1].toFixed(4)}, {props.center?.[0].toFixed(4)}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
}
export function MapFailure({ retry }: { retry: () => void }) {
  const t = useStrings(placesStrings);
  return (
    <View style={styles.fallback}>
      <Text align="center">{t('mapFailed')}</Text>
      <Button variant="secondary" label={t('mapRetry')} onPress={retry} />
    </View>
  );
}
const styles = StyleSheet.create({
  map: { overflow: 'hidden', borderRadius: radius.xl },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 },
});
