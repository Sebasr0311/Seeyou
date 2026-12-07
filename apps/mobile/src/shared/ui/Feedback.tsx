import type { LucideIcon } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { Text } from './Text';

/** Calm empty state: icon, title, guidance and an optional action. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  style,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <Animated.View entering={FadeInUp.duration(360)} style={[styles.empty, style]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
        <Icon size={30} color={colors.primary} strokeWidth={1.8} />
      </View>
      <Text variant="headline" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="callout" tone="secondary" align="center" style={{ maxWidth: 300 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: spacing.sm, alignSelf: 'stretch' }}>{action}</View> : null}
    </Animated.View>
  );
}

/**
 * Shimmering placeholder used while queries load: a soft highlight sweeps
 * across the block every 1.2 s. Static under reduced motion; the loop is
 * cancelled on unmount.
 */
export function Skeleton({
  width = '100%',
  height = 16,
  rounded,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, dark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const [w, setW] = useState(0);
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || w === 0) return;
    p.value = 0;
    p.value = withRepeat(withTiming(1, { duration: SHIMMER_MS, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => cancelAnimation(p);
  }, [p, reduceMotion, w]);
  const band = Math.max(80, w * 0.6);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -band + p.value * (w + band) }] }));
  // Large blocks stand in for cards, so they take the card radius by default.
  const corner = rounded ?? (height >= 48 ? radius.xl : radius.sm);
  const base = colors.surfaceMuted;
  const highlight = dark ? colors.border : colors.surface;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width))}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: corner, backgroundColor: base, overflow: 'hidden' }, style]}
    >
      {w > 0 && !reduceMotion ? (
        <Animated.View style={[styles.sweep, { width: band }, sweep]}>
          <LinearGradient
            colors={[base, highlight, base]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const SHIMMER_MS = 1200;

/** List-row placeholder (leading avatar/icon + two text lines) inside a surface card. */
export function SkeletonRow({
  leading = 'circle',
  style,
}: {
  leading?: 'circle' | 'square';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.skeletonRow, { backgroundColor: colors.surface }, style]}>
      <Skeleton width={44} height={44} rounded={leading === 'circle' ? 22 : radius.md} />
      <View style={styles.skeletonLines}>
        <Skeleton width="55%" height={14} />
        <Skeleton width="80%" height={12} />
      </View>
    </View>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  icon: Icon,
}: {
  label: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
  icon?: LucideIcon;
}) {
  const { colors } = useAppTheme();
  const t = {
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
    primary: { bg: colors.primarySoft, fg: colors.primary },
    success: { bg: colors.successSoft, fg: colors.successText },
    warning: { bg: colors.warningSoft, fg: colors.warningText },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {Icon ? <Icon size={13} color={t.fg} strokeWidth={2.4} /> : null}
      <Text variant="caption" style={{ color: t.fg }} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </View>
  );
}

/** Pulsing dot that signals "live" without relying on colour alone (paired with a label). */
export function LiveDot({ color, size = 8 }: { color: string; size?: number }) {
  const reduceMotion = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      s.value = 1;
      return;
    }
    s.value = withRepeat(withSequence(withTiming(1.9, { duration: 900 }), withTiming(1, { duration: 0 })), -1);
    return () => cancelAnimation(s);
  }, [s, reduceMotion]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 2 - s.value }));
  return (
    <View style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color }, halo]}
      />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
  },
  skeletonLines: { flex: 1, gap: spacing.sm },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.huge, paddingHorizontal: spacing.xxl },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
});
