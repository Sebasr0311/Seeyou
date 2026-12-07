import { MapPinOff, WifiOff } from 'lucide-react-native';
import { memo, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/core/theme/theme';
import { motion } from '@/core/theme/tokens';
import { Avatar } from '@/shared/ui';
import type { PersonView } from '../domain/person-view';
import { usePresenceRingColor } from './presence';

const SIZE = 46;
const TIP_H = 7; // 8 px triangle overlapping the ring by 1 px
const HIT_H = SIZE + 30;
const RIPPLE_MS = 700;

/**
 * Avatar pin. Ring colour encodes freshness (live / delayed / last known); a
 * soft pulse marks live positions. Approximate locations render without the
 * pointer tip, since there is no exact point to point at. A server-confirmed
 * offline / location-off status adds a small warning badge and stops the pulse.
 */
export const PersonMarker = memo(function PersonMarker({
  person,
  selected,
}: {
  person: PersonView;
  selected: boolean;
}) {
  const { colors } = useAppTheme();
  const alertIcon = person.offline ? WifiOff : person.locationOff ? MapPinOff : null;
  const ring = usePresenceRingColor(person);
  const scale = useSharedValue(0.6);
  const pulse = useSharedValue(0);
  const ripple = useSharedValue(1);

  useEffect(() => {
    scale.value = withSpring(selected ? 1.18 : 1, motion.springSnappy);
  }, [selected, scale]);

  const reduceMotion = useReducedMotion();
  const live = person.freshness === 'live' && !alertIcon && !reduceMotion;
  useEffect(() => {
    if (live) {
      pulse.value = 0;
      pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    } else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
    return () => cancelAnimation(pulse);
  }, [live, pulse]);

  // One soft ripple per fresh fix (never loops). Skipped on mount so the first
  // render of the map isn't a wall of ripples.
  const lastObserved = useRef(person.observedAt);
  useEffect(() => {
    const prev = lastObserved.current;
    lastObserved.current = person.observedAt;
    if (person.observedAt == null || prev == null || person.observedAt <= prev) return;
    if (alertIcon) return;
    ripple.value = 0;
    ripple.value = withTiming(1, { duration: RIPPLE_MS, easing: Easing.out(Easing.cubic) });
  }, [person.observedAt, alertIcon, ripple]);

  const bodyStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: live ? 0.45 * (1 - pulse.value) : 0,
    transform: [{ scale: 1 + pulse.value * 0.9 }],
  }));

  const rippleStyle = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - ripple.value),
    // Reduced motion keeps the fade (state feedback) but drops the expansion.
    transform: [{ scale: reduceMotion ? 1.15 : 1 + ripple.value * 1.3 }],
  }));

  // Exact pins are anchored at the bottom of this view, so the tip must sit on that edge;
  // approximate pins are anchored at the centre and have no tip.
  const exact = !person.approximate;
  const ringTop = exact ? HIT_H - SIZE - TIP_H : (HIT_H - SIZE) / 2;

  return (
    <View
      style={[styles.hit, exact ? styles.hitExact : styles.hitCentered]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={person.name}
    >
      <Animated.View pointerEvents="none" style={[styles.pulse, { top: ringTop, backgroundColor: ring }, pulseStyle]} />
      <Animated.View
        pointerEvents="none"
        style={[styles.pulse, styles.ripple, { top: ringTop, borderColor: ring }, rippleStyle]}
      />
      {/* Grow from the tip when selected so the pin keeps pointing at the same spot. */}
      <Animated.View style={[styles.body, exact ? styles.originTip : null, bodyStyle]}>
        <View
          style={[
            styles.ring,
            {
              borderColor: ring,
              backgroundColor: colors.surface,
              shadowColor: colors.shadow,
              opacity: person.freshness === 'last_known' ? 0.85 : 1,
            },
          ]}
        >
          <Avatar name={person.name} hue={person.hue} path={person.avatarPath} size={SIZE - 8} />
          {alertIcon && (
            <View style={[styles.badge, { backgroundColor: colors.warning, borderColor: colors.surface }]}>
              {(() => {
                const Icon = alertIcon;
                return <Icon size={10} color={colors.surface} strokeWidth={2.6} />;
              })()}
            </View>
          )}
        </View>
        {exact && <View style={[styles.tip, { borderTopColor: ring }]} />}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  hit: { width: SIZE + 24, height: HIT_H, alignItems: 'center' },
  hitExact: { justifyContent: 'flex-end' },
  hitCentered: { justifyContent: 'center' },
  pulse: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2 },
  originTip: { transformOrigin: 'bottom' },
  ripple: { borderWidth: 2 },
  body: { alignItems: 'center' },
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  badge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
