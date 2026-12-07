import { CloudOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, radius, spacing } from '@/core/theme/tokens';
import { BrandMark } from '@/features/auth/components/BrandMark';
import { Button, Text } from '@/shared/ui';
import { mapStrings } from '../strings';

/**
 * Placeholder shown over the map area while the style loads: theme background
 * with a softly breathing brand mark. Never intercepts touches, so the sheet
 * and controls on top stay usable.
 */
export function MapLoadingPlaceholder() {
  const t = useStrings(mapStrings);
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    breathe.value = withRepeat(withTiming(0.45, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(breathe);
  }, [breathe, reduceMotion]);
  const markStyle = useAnimatedStyle(() => ({ opacity: breathe.value }));
  return (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(300)}
      accessible
      accessibilityLabel={t('mapLoading')}
      accessibilityRole="progressbar"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.background }]}
    >
      <Animated.View style={[styles.mark, markStyle]}>
        <BrandMark size={52} animated={false} />
      </Animated.View>
    </Animated.View>
  );
}

/** Compact floating card shown when the map style or tiles fail to load. */
export function MapLoadError({ onRetry, top }: { onRetry: () => void; top: number }) {
  const t = useStrings(mapStrings);
  const { colors, dark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  return (
    <View pointerEvents="box-none" style={[styles.errorWrap, { top }]}>
      <Animated.View
        entering={reduceMotion ? FadeIn.duration(200) : FadeInDown.duration(260)}
        exiting={FadeOut.duration(150)}
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: dark ? 1 : 0 },
          elevation(2, colors.shadow),
        ]}
      >
        <View style={[styles.icon, { backgroundColor: colors.surfaceMuted }]}>
          <CloudOff size={20} color={colors.textSecondary} />
        </View>
        <View style={styles.body}>
          <Text variant="bodyStrong">{t('mapLoadFailed')}</Text>
          <Text variant="footnote" tone="secondary">
            {t('mapLoadFailedBody')}
          </Text>
        </View>
        <Button label={t('mapRetry')} size="sm" variant="secondary" onPress={onRetry} testID="map-retry" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  // Lifted a little so the mark sits in the visible map area above the bottom sheet.
  mark: { marginBottom: 160 },
  errorWrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
  },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 140, gap: 2 },
});
