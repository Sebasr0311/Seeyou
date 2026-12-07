import { useQuery } from '@tanstack/react-query';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import { Settings, TriangleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { profileStrings } from '@/features/profile/strings';
import { Button, Card, Text } from '@/shared/ui';
import { backgroundReadiness, type ReadinessWarning } from '../domain/readiness';
import { permissionLevel } from '../engine/location-engine';

const COPY: Record<ReadinessWarning, keyof (typeof profileStrings)['en']> = {
  permissionAlways: 'readinessPermissionAlways',
  servicesOff: 'readinessServicesOff',
  powerSaver: 'readinessPowerSaver',
  iosKeepOpen: 'readinessIosKeepOpen',
};

/** Tells the sharer what may keep others from seeing them while the app is closed. */
export function BackgroundReadinessCard({ enabled }: { enabled: boolean }) {
  const t = useStrings(profileStrings);
  const { colors } = useAppTheme();
  const query = useQuery({
    queryKey: ['background-readiness'],
    enabled: enabled && Platform.OS !== 'web',
    queryFn: async () => {
      const [permission, servicesEnabled, lowPower] = await Promise.all([
        permissionLevel().catch(() => 'none' as const),
        Location.hasServicesEnabledAsync().catch(() => true),
        Battery.isLowPowerModeEnabledAsync().catch(() => false),
      ]);
      return backgroundReadiness({ platform: Platform.OS, permission, servicesEnabled, lowPower });
    },
    retry: false,
  });
  const { refetch } = query;
  useEffect(() => {
    // Re-check when the person returns from the system settings.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);

  const warnings = query.data ?? [];
  if (!enabled || warnings.length === 0) return null;
  return (
    <Card tone="muted" style={styles.card}>
      <View style={styles.title}>
        <TriangleAlert size={18} color={colors.warning} />
        <Text variant="bodyStrong">{t('readinessTitle')}</Text>
      </View>
      {warnings.map((w) => (
        <Text key={w} tone="secondary" variant="footnote">
          {t(COPY[w])}
        </Text>
      ))}
      <Button
        label={t('readinessOpenSettings')}
        icon={Settings}
        variant="secondary"
        size="sm"
        onPress={() => void Linking.openSettings()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, marginTop: spacing.lg },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
