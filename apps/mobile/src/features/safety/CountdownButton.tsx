import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { Button, haptic, PressableScale, Text } from '@/shared/ui';
import { safetyStrings } from './strings';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const CIRCUMFERENCE = 2 * Math.PI * 100;

/** Accessible one-tap countdown; leaving or backgrounding cancels before dispatch. */
export function CountdownButton({ onElapsed, disabled }: { onElapsed: () => void; disabled: boolean }) {
  const t = useStrings(safetyStrings);
  const { colors } = useAppTheme();
  const [deadline, setDeadline] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(5);
  const progress = useSharedValue(0);
  const callback = useRef(onElapsed);
  callback.current = onElapsed;
  const cancel = useCallback(() => {
    setDeadline(null);
    cancelAnimation(progress);
    progress.value = 0;
  }, [progress]);
  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') cancel();
    });
    return () => subscription.remove();
  }, [cancel]);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      const remaining = deadline - Date.now();
      setSeconds(Math.max(0, Math.ceil(remaining / 1000)));
      if (remaining <= 0) {
        clearInterval(timer);
        cancel();
        if (AppState.currentState === 'active' || AppState.currentState == null) callback.current();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [deadline, cancel]);
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled, cancel]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: CIRCUMFERENCE * (1 - progress.value) }));

  return (
    <View style={styles.wrap}>
      <View style={[styles.halo, { backgroundColor: colors.dangerSoft }]}>
        <PressableScale
          testID="sos-start-countdown"
          accessibilityLabel={deadline ? t('countdown', { seconds }) : t('start')}
          accessibilityHint={t('countdownInfo')}
          accessibilityState={{ disabled: disabled || !!deadline }}
          disabled={disabled}
          haptic="none"
          onPress={() => {
            if (deadline) return;
            haptic('warning');
            setSeconds(5);
            setDeadline(Date.now() + 5000);
            progress.value = withTiming(1, { duration: 5000, easing: Easing.linear });
          }}
          style={[styles.circle, { backgroundColor: colors.dangerSolid, shadowColor: colors.dangerSolid }]}
        >
          <Svg width={220} height={220} style={StyleSheet.absoluteFill} accessible={false}>
            <Circle cx={110} cy={110} r={100} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={6} />
            <AnimatedCircle
              cx={110}
              cy={110}
              r={100}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={6}
              strokeDasharray={[CIRCUMFERENCE, CIRCUMFERENCE]}
              animatedProps={ring}
              rotation={-90}
              origin="110,110"
              strokeLinecap="round"
            />
          </Svg>
          <Text variant="display" style={styles.onDanger}>
            {deadline ? seconds : t('sos')}
          </Text>
          <Text variant="caption" align="center" style={[styles.label, styles.onDanger]}>
            {deadline ? t('countdown', { seconds }) : t('start')}
          </Text>
        </PressableScale>
      </View>
      {deadline ? (
        <Button
          label={t('cancelCountdown')}
          variant="dangerSoft"
          testID="sos-cancel-countdown"
          onPress={() => {
            cancel();
            haptic('light');
          }}
        />
      ) : null}
      <Text tone="secondary" variant="footnote" align="center">
        {t('countdownInfo')}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xl },
  circle: {
    width: 220,
    height: 220,
    borderRadius: 110,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  label: { maxWidth: 150, opacity: 0.92 },
  onDanger: { color: '#FFFFFF' },
  halo: { padding: 14, borderRadius: 999 },
});
