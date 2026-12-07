import type { BottomTabBarProps } from 'expo-router/tabs';
import { BlurView } from 'expo-blur';
import { Map, MapPinned, Route, User, Users, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, motion, radius } from '@/core/theme/tokens';
import { haptic, Text } from '@/shared/ui';

const strings = {
  es: { index: 'Mapa', people: 'Personas', trips: 'Trayectos', places: 'Lugares', profile: 'Perfil' },
  en: { index: 'Map', people: 'People', trips: 'Trips', places: 'Places', profile: 'Profile' },
};

const ICONS: Record<string, LucideIcon> = { index: Map, people: Users, trips: Route, places: MapPinned, profile: User };

function TabItem({
  name,
  focused,
  onPress,
  label,
}: {
  name: string;
  focused: boolean;
  onPress: () => void;
  label: string;
}) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const Icon = ICONS[name] ?? Map;
  const p = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    p.value = reduceMotion
      ? withTiming(focused ? 1 : 0, { duration: 0 })
      : withSpring(focused ? 1 : 0, motion.springSnappy);
  }, [focused, p, reduceMotion]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -p.value * 1.5 }, { scale: 1 + p.value * 0.06 }],
  }));
  return (
    <Pressable
      testID={`tab-${name}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={() => {
        if (!focused) haptic('selection');
        onPress();
      }}
      style={styles.item}
    >
      <Animated.View style={iconStyle}>
        <Icon size={23} color={focused ? colors.primary : colors.textTertiary} strokeWidth={focused ? 2.3 : 1.9} />
      </Animated.View>
      <Text
        variant="caption"
        align="center"
        style={[styles.label, { color: focused ? colors.primary : colors.textTertiary }]}
        numberOfLines={1}
        ellipsizeMode="clip"
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.15}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Floating glass tab bar: five stable tabs (spec §05). */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, dark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const t = useStrings(strings);
  const reduceMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const count = state.routes.length;
  // Tabs flex equally inside the bar's horizontal padding, so slots are derivable from its width.
  const slot = barWidth > 0 ? (barWidth - BAR_PADDING * 2) / count : 0;
  const pillWidth = Math.min(PILL_MAX_WIDTH, Math.max(0, slot - 6));
  const x = useSharedValue(0);
  useEffect(() => {
    if (slot === 0) return;
    const target = BAR_PADDING + state.index * slot + (slot - pillWidth) / 2;
    x.value = reduceMotion ? withTiming(target, { duration: 0 }) : withSpring(target, motion.spring);
  }, [state.index, slot, pillWidth, reduceMotion, x]);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {/* The shadow lives on an unclipped wrapper: iOS drops shadows on views with overflow hidden. */}
      <View
        style={[
          styles.shadow,
          elevation(3, colors.shadow),
          // Android elevation needs a fill; on iOS a fill would hide the blur, and the shadow follows the bar's alpha.
          { backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.surface },
        ]}
      >
        <View
          onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}
          style={[styles.bar, { borderColor: colors.border }]}
        >
          {Platform.OS === 'ios' ? (
            <BlurView intensity={80} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surface, opacity: 0.98 }]} />
          )}
          {slot > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.pill, { width: pillWidth, backgroundColor: colors.primarySoft }, pillStyle]}
            />
          ) : null}
          {state.routes.map((route, i) => (
            <TabItem
              key={route.key}
              name={route.name}
              focused={state.index === i}
              label={t(route.name as keyof typeof strings.es)}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (state.index !== i && !event.defaultPrevented) navigateToTab(route.key);
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const BAR_PADDING = 6;
const PILL_MAX_WIDTH = 58;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  shadow: { borderRadius: radius.xxl },
  bar: {
    flexDirection: 'row',
    borderRadius: radius.xxl,
    overflow: 'hidden',
    height: 70,
    paddingHorizontal: BAR_PADDING,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: '100%',
    paddingHorizontal: 2,
  },
  label: { fontSize: 11, alignSelf: 'stretch' },
  pill: { position: 'absolute', left: 0, top: 9, height: 52, borderRadius: 18 },
});
