import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '@/core/theme/theme';

const PULSES = 3;

/** Original Seeyou mark: two overlapping location rings forming a "meeting point". */
export function BrandMark({ size = 72, animated = true }: { size?: number; animated?: boolean }) {
  const { colors } = useAppTheme();
  const r1 = useSharedValue(0);
  const r2 = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const pulse = animated && !reduceMotion;
  useEffect(() => {
    if (!pulse) return;
    // A few calm pulses on arrival, then rest: infinite loops drain battery
    // and keep the UI thread busy (and block accessibility tree snapshots).
    const ring = () => withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }), PULSES, false);
    r1.value = ring();
    r2.value = withDelay(1200, ring());
    return () => {
      cancelAnimation(r1);
      cancelAnimation(r2);
    };
  }, [pulse, r1, r2]);
  const s1 = useAnimatedStyle(() => ({ transform: [{ scale: 0.7 + r1.value * 0.9 }], opacity: (1 - r1.value) * 0.5 }));
  const s2 = useAnimatedStyle(() => ({ transform: [{ scale: 0.7 + r2.value * 0.9 }], opacity: (1 - r2.value) * 0.5 }));

  return (
    <View style={{ width: size * 1.6, height: size * 1.6, alignItems: 'center', justifyContent: 'center' }}>
      {pulse ? (
        <>
          <Animated.View
            style={[
              { position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: colors.primary },
              s1,
            ]}
          />
          <Animated.View
            style={[
              { position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: colors.primary },
              s2,
            ]}
          />
        </>
      ) : null}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 48 48">
          <Circle cx={18} cy={22} r={10} stroke="#fff" strokeWidth={4} fill="none" />
          <Circle cx={30} cy={22} r={10} stroke="#fff" strokeOpacity={0.75} strokeWidth={4} fill="none" />
          <Path d="M24 34 L24 42" stroke="#fff" strokeWidth={4} strokeLinecap="round" />
          <Circle cx={24} cy={22} r={3} fill="#fff" />
        </Svg>
      </View>
    </View>
  );
}
