import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { BatteryCharging, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { BrandMark } from '@/features/auth/components/BrandMark';
import { authStrings } from '@/features/auth/strings';
import { Button, Text } from '@/shared/ui';

function Value({ icon: Icon, text, delay }: { icon: LucideIcon; text: string; delay: number }) {
  const { colors } = useAppTheme();
  return (
    <Animated.View entering={FadeInDown.delay(delay).springify().damping(18)} style={styles.value}>
      <View style={[styles.valueIcon, { backgroundColor: colors.primarySoft }]}>
        <Icon size={20} color={colors.primary} />
      </View>
      <Text variant="callout" tone="secondary" style={{ flex: 1 }}>
        {text}
      </Text>
    </Animated.View>
  );
}

/** S01 — Welcome: value, privacy promise, start. */
export default function Welcome() {
  const { colors, dark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const t = useStrings(authStrings);
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={dark ? ['#0F1B3D', colors.background] : ['#DCE6FE', colors.background]}
        style={StyleSheet.absoluteFill}
        end={{ x: 0.5, y: 0.65 }}
      />
      {/* Scrollable so small phones and large text sizes never clip the buttons. */}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={[styles.hero, { paddingTop: insets.top + spacing.huge }]}>
          <Animated.View entering={FadeInUp.duration(500)}>
            <BrandMark size={84} />
          </Animated.View>
          <Animated.View
            entering={FadeInDown.delay(120).duration(420)}
            style={{ alignItems: 'center', gap: spacing.sm }}
          >
            <Text variant="display" style={{ fontSize: 40, lineHeight: 46 }}>
              Seeyou
            </Text>
            <Text variant="body" tone="secondary" align="center" style={{ maxWidth: 300 }}>
              {t('tagline')}
            </Text>
          </Animated.View>
        </View>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]}>
          <View style={[styles.values, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Value icon={ShieldCheck} text={t('valuePrivacy')} delay={220} />
            <Value icon={Smartphone} text={t('valueCross')} delay={300} />
            <Value icon={BatteryCharging} text={t('valueBattery')} delay={380} />
          </View>
          <Animated.View entering={FadeInDown.delay(460).springify()} style={{ gap: spacing.sm }}>
            <Button testID="welcome-signup" label={t('getStarted')} onPress={() => router.push('/(auth)/sign-up')} />
            <Button
              testID="welcome-signin"
              label={t('haveAccount')}
              variant="ghost"
              onPress={() => router.push('/(auth)/sign-in')}
            />
          </Animated.View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  hero: {
    flex: 1,
    minHeight: 280,
    paddingBottom: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingHorizontal: spacing.xxl,
  },
  bottom: { paddingHorizontal: spacing.xl, gap: spacing.xl },
  values: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, borderWidth: StyleSheet.hairlineWidth },
  value: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  valueIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
