import * as Location from 'expo-location';
import { Bell, MapPin, Navigation, ShieldCheck, Activity, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '@/core/i18n/i18n';
import { usePreferences } from '@/core/preferences/preferences-store';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { useSession } from '@/features/auth/session-store';
import { registerDevice } from '@/features/location/data/device-registry';
import { getPushToken } from '@/features/notifications/push';
import { Button, Text } from '@/shared/ui';

const strings = {
  es: {
    step: 'Paso {n} de {total}',
    privacyTitle: 'Privado por defecto',
    privacyBody:
      'Nadie ve tu ubicación hasta que tú lo decidas, persona por persona. Puedes elegir precisión aproximada, ponerle fin a cualquier hora y pausar todo con un toque.',
    locTitle: 'Ubicación mientras usas la app',
    locBody:
      'La usamos para mostrarte en el mapa y calcular distancias. Nunca la vendemos ni la usamos para publicidad.',
    bgTitle: 'Compartir con la app cerrada',
    bgBody:
      'Solo si compartes con alguien, tu teléfono podrá enviar tu ubicación en segundo plano. Verás un indicador mientras esté activo y puedes desactivarlo cuando quieras.',
    bgIos: 'En la siguiente ventana elige «Cambiar a Permitir siempre».',
    bgAndroid: 'En ajustes elige «Permitir todo el tiempo».',
    motionTitle: 'Contexto de movimiento (opcional)',
    motionBody: 'Nos ayuda a saber si vas a pie o en vehículo para ahorrar batería. Se procesa en tu teléfono.',
    notifTitle: 'Avisos importantes',
    notifBody:
      'Llegadas que autorizaste, invitaciones y alertas SOS. Sin spam y sin coordenadas en la pantalla bloqueada.',
    allow: 'Permitir',
    notNow: 'Ahora no',
    continue: 'Continuar',
    finish: 'Empezar',
  },
  en: {
    step: 'Step {n} of {total}',
    privacyTitle: 'Private by default',
    privacyBody:
      'Nobody sees your location until you decide, person by person. Choose approximate precision, set an end time and pause everything with one tap.',
    locTitle: 'Location while using the app',
    locBody: 'Used to show you on the map and compute distances. We never sell it or use it for ads.',
    bgTitle: 'Share while the app is closed',
    bgBody:
      'Only if you share with someone can your phone send your location in the background. You will see an indicator while it is active and can turn it off any time.',
    bgIos: 'In the next prompt choose “Change to Always Allow”.',
    bgAndroid: 'In settings choose “Allow all the time”.',
    motionTitle: 'Motion context (optional)',
    motionBody: 'Helps tell walking from driving to save battery. Processed on your phone.',
    notifTitle: 'Important alerts',
    notifBody: 'Arrivals you authorised, invitations and SOS alerts. No spam and no coordinates on the lock screen.',
    allow: 'Allow',
    notNow: 'Not now',
    continue: 'Continue',
    finish: 'Get started',
  },
};

type StepKey = 'privacy' | 'location' | 'background' | 'motion' | 'notifications';
const STEPS: { key: StepKey; icon: LucideIcon }[] = [
  { key: 'privacy', icon: ShieldCheck },
  { key: 'location', icon: MapPin },
  { key: 'background', icon: Navigation },
  { key: 'motion', icon: Activity },
  { key: 'notifications', icon: Bell },
];

/** S05 — Progressive, explained permission requests (never all at once). */
export default function Onboarding() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const t = useStrings(strings);
  const setDone = usePreferences((s) => s.setOnboardingDone);
  const userId = useSession((s) => s.userId);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const step = STEPS[i]!;
  const Icon = step.icon;
  const last = i === STEPS.length - 1;

  const next = () => (last ? setDone(true) : setI((v) => v + 1));

  const allow = async () => {
    setBusy(true);
    try {
      if (step.key === 'location') await Location.requestForegroundPermissionsAsync();
      if (step.key === 'background') {
        const fg = await Location.getForegroundPermissionsAsync();
        if (fg.status === 'granted') await Location.requestBackgroundPermissionsAsync();
      }
      if (step.key === 'motion') await Location.requestMotionActivityPermissionsAsync().catch(() => undefined);
      if (step.key === 'notifications') {
        const token = await getPushToken(true);
        if (token && userId) await registerDevice(userId, token).catch(() => undefined);
      }
    } finally {
      setBusy(false);
      next();
    }
  };

  const content = {
    privacy: [t('privacyTitle'), t('privacyBody')],
    location: [t('locTitle'), t('locBody')],
    background: [t('bgTitle'), `${t('bgBody')}\n\n${Platform.OS === 'ios' ? t('bgIos') : t('bgAndroid')}`],
    motion: [t('motionTitle'), t('motionBody')],
    notifications: [t('notifTitle'), t('notifBody')],
  }[step.key];

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + spacing.xl,
          paddingBottom: insets.bottom + spacing.xl,
        },
      ]}
    >
      <View style={styles.progress}>
        {STEPS.map((s, idx) => (
          <View
            key={s.key}
            style={[
              styles.dot,
              { backgroundColor: idx <= i ? colors.primary : colors.border, flex: idx === i ? 2 : 1 },
            ]}
          />
        ))}
      </View>
      {/* Scrolls only when needed (small phones, large text) so copy never slides under the buttons. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Animated.View
          key={step.key}
          entering={FadeInRight.springify().damping(20)}
          exiting={FadeOutLeft.duration(160)}
          style={styles.body}
        >
          <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
            <Icon size={44} color={colors.primary} strokeWidth={1.8} />
          </View>
          <Text variant="overline" tone="tertiary">
            {t('step', { n: i + 1, total: STEPS.length })}
          </Text>
          <Text variant="title" align="center">
            {content[0]}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {content[1]}
          </Text>
        </Animated.View>
      </ScrollView>
      <Animated.View entering={FadeInDown.delay(150)} style={{ gap: spacing.sm }}>
        {step.key === 'privacy' ? (
          <Button testID="onboarding-continue" label={t('continue')} onPress={next} />
        ) : (
          <>
            <Button testID="onboarding-allow" label={last ? t('finish') : t('allow')} onPress={allow} loading={busy} />
            <Button testID="onboarding-skip" label={t('notNow')} variant="ghost" onPress={next} />
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: 'space-between' },
  progress: { flexDirection: 'row', gap: 6 },
  scroll: { flex: 1, marginVertical: spacing.lg },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  dot: { height: 5, borderRadius: 3 },
  body: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.sm },
  iconWrap: {
    width: 104,
    height: 104,
    borderRadius: radius.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
});
