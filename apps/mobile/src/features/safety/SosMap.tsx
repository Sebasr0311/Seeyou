import { MapPin } from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { Card, Text } from '@/shared/ui';
import { safetyStrings } from './strings';
import type { SosPoint } from './sos-geometry';

/** MapLibre React Native is native-only; web keeps the point and directions usable. */
export function SosMap({ point }: { point: SosPoint }) {
  const t = useStrings(safetyStrings);
  return (
    <Card tone="muted">
      <MapPin size={24} />
      <Text>
        {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
      </Text>
      <Text tone="secondary" variant="footnote">
        {t('mapUnavailable')}
      </Text>
    </Card>
  );
}
