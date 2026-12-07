import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/core/theme/theme';
import { motion, radius } from '@/core/theme/tokens';
import { haptic } from './PressableScale';
import { Text } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

export interface SegmentedProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
  size?: 'md' | 'sm';
  testID?: string;
  /**
   * Hide segment icons when a segment is narrower than this many dp (scaled by
   * the system font scale) so labels never collide with their neighbours.
   */
  iconsCollapseBelow?: number;
}

/** Segmented control with a spring-animated selection pill. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
  size = 'md',
  testID,
  iconsCollapseBelow = 116,
}: SegmentedProps<T>) {
  const { colors, dark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const x = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const segW = width > 0 ? (width - 8) / options.length : 0;
  // Icons are decorative: drop them before the label has to shrink into a neighbour.
  const showIcons = segW === 0 || segW >= iconsCollapseBelow * Math.min(PixelRatio.getFontScale(), 1.6);

  useEffect(() => {
    x.value = reduceMotion ? withTiming(index * segW, { duration: 0 }) : withSpring(index * segW, motion.spring);
  }, [index, segW, x, reduceMotion]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: segW }));
  const h = size === 'md' ? 46 : 38;

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.container, { backgroundColor: colors.surfaceMuted, height: h, borderRadius: radius.pill }, style]}
    >
      {width > 0 ? (
        <Animated.View
          style={[
            styles.pill,
            { backgroundColor: dark ? colors.primary : colors.primary, borderRadius: radius.pill, height: h - 8 },
            pill,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        const Icon = o.icon;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            testID={testID ? `${testID}-${o.value}` : undefined}
            style={styles.item}
            onPress={() => {
              if (!selected) {
                haptic('selection');
                onChange(o.value);
              }
            }}
          >
            {Icon && showIcons ? (
              <Icon
                size={size === 'md' ? 18 : 15}
                color={selected ? colors.onPrimary : colors.textSecondary}
                style={styles.icon}
              />
            ) : null}
            <Text
              variant={size === 'md' ? 'callout' : 'caption'}
              style={[styles.label, { color: selected ? colors.onPrimary : colors.textSecondary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={1.3}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', padding: 4, alignItems: 'center' },
  pill: { position: 'absolute', left: 4, top: 4 },
  item: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: '100%',
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  icon: { flexShrink: 0 },
  label: { flexShrink: 1 },
});
