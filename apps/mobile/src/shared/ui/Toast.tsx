import { AlertTriangle, Info } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  FadeOut,
  FadeOutUp,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, radius, spacing } from '@/core/theme/tokens';
import { haptic } from './PressableScale';
import { Text } from './Text';

type ToastKind = 'success' | 'error' | 'info';
interface ToastState {
  current: { id: number; kind: ToastKind; message: string } | null;
  show: (kind: ToastKind, message: string) => void;
  hide: () => void;
}

let seq = 0;
export const useToast = create<ToastState>((set) => ({
  current: null,
  show: (kind, message) => {
    haptic(kind === 'success' ? 'success' : kind === 'error' ? 'error' : 'light');
    set({ current: { id: ++seq, kind, message } });
  },
  hide: () => set({ current: null }),
}));

export const toast = {
  success: (m: string) => useToast.getState().show('success', m),
  error: (m: string) => useToast.getState().show('error', m),
  info: (m: string) => useToast.getState().show('info', m),
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Length of the check stroke "m9 12 2 2 4-4" (2.83 + 5.66), rounded up. */
const CHECK_LENGTH = 9;

/** Success glyph whose check mark draws itself in once the toast lands. */
function DrawnCheck({ color, size = 20 }: { color: string; size?: number }) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(reduceMotion ? 0 : CHECK_LENGTH);
  useEffect(() => {
    if (reduceMotion) return;
    offset.value = withDelay(120, withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) }));
  }, [offset, reduceMotion]);
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}>
      <Circle cx={12} cy={12} r={10} strokeLinecap="round" />
      <AnimatedPath
        d="m9 12 2 2 4-4"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LENGTH}
        animatedProps={checkProps}
      />
    </Svg>
  );
}

export function ToastHost() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const current = useToast((s) => s.current);
  const reduceMotion = useReducedMotion();
  const hide = useToast((s) => s.hide);

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(hide, 2800);
    return () => clearTimeout(t);
  }, [current, hide]);

  if (!current) return null;
  const Icon = current.kind === 'error' ? AlertTriangle : Info;
  const tint = current.kind === 'success' ? colors.success : current.kind === 'error' ? colors.danger : colors.primary;
  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + spacing.sm }]}>
      <Animated.View
        key={current.id}
        entering={reduceMotion ? FadeIn.duration(150) : FadeInUp.springify().damping(16)}
        exiting={reduceMotion ? FadeOut.duration(120) : FadeOutUp.duration(180)}
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: colors.surfaceElevated }, elevation(3, colors.shadow)]}
      >
        {current.kind === 'success' ? <DrawnCheck color={tint} /> : <Icon size={20} color={tint} />}
        <Text variant="callout" style={{ flex: 1 }}>
          {current.message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
});
