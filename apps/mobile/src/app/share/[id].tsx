import { router, useLocalSearchParams } from 'expo-router';
import { Battery, Clock, Crosshair, EyeOff, Footprints, Gauge, MapPinned, Route } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts } from '@/core/api/hooks';
import type { LocationScope } from '@/core/api/types';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { toAppError } from '@/core/supabase/rpc';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { DURATIONS, durationFromGrant, type DurationChoice } from '@/features/people/domain/contacts';
import { peopleStrings } from '@/features/people/strings';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  haptic,
  ListRow,
  Screen,
  Section,
  Segmented,
  Text,
  toast,
  Toggle,
} from '@/shared/ui';

type Attr = 'speed' | 'activity' | 'battery' | 'eta';

export default function ShareEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useStrings(peopleStrings);
  const { colors } = useAppTheme();
  const contacts = useContacts();
  const contact = contacts.data?.find((c) => c.id === id) ?? null;
  const g = contact?.outgoing ?? null;

  const [scope, setScope] = useState<LocationScope>('precise');
  const [attrs, setAttrs] = useState<Record<Attr, boolean>>({
    speed: false,
    activity: false,
    battery: false,
    eta: true,
  });
  const [duration, setDuration] = useState<DurationChoice>(60);
  const [hydrated, setHydrated] = useState(false);

  // Start from the current grant (if any) exactly once.
  useEffect(() => {
    if (hydrated || !contacts.isSuccess) return;
    if (g && g.status !== 'revoked' && g.status !== 'expired') {
      setScope(g.location_scope);
      setAttrs({
        speed: g.speed_allowed,
        activity: g.activity_allowed,
        battery: g.battery_allowed,
        eta: g.eta_allowed,
      });
      setDuration(durationFromGrant(g, Date.now()));
    }
    setHydrated(true);
  }, [contacts.isSuccess, g, hydrated]);

  const save = useApiMutation(
    () =>
      api.setGrant({
        viewerId: id!,
        scope,
        speed: attrs.speed,
        activity: attrs.activity,
        battery: attrs.battery,
        eta: attrs.eta,
        durationMinutes: scope === 'none' ? null : duration,
      }),
    [qk.contacts, qk.audience, qk.me],
  );

  const scopeHint = useMemo(
    () =>
      scope === 'precise' ? t('scopePreciseHint') : scope === 'approximate' ? t('scopeApproxHint') : t('scopeNoneHint'),
    [scope, t],
  );

  if (!contact && contacts.isSuccess) {
    return (
      <Screen nav="close" title={t('shareLocation')}>
        <EmptyState icon={EyeOff} title={t('notFound')} />
      </Screen>
    );
  }

  const name = contact?.display_name ?? '';
  const onSave = () => {
    save.mutate(undefined, {
      onSuccess: () => {
        haptic('success');
        toast.success(t('saved'));
        router.back();
      },
      onError: (e) => toast.error(toAppError(e).message),
    });
  };

  const attrRows: { key: Attr; icon: typeof Gauge; label: string; hint: string }[] = [
    { key: 'activity', icon: Footprints, label: t('attrActivity'), hint: t('activityHint') },
    { key: 'speed', icon: Gauge, label: t('attrSpeed'), hint: t('speedHint') },
    { key: 'battery', icon: Battery, label: t('attrBattery'), hint: t('batteryHint') },
    { key: 'eta', icon: Route, label: t('attrEta'), hint: t('etaHint') },
  ];

  return (
    <Screen
      nav="close"
      title={t('shareTitle', { name: name.split(' ')[0] ?? name })}
      footer={
        <Button label={t('save')} onPress={onSave} loading={save.isPending} disabled={!hydrated} testID="share-save" />
      }
    >
      <Animated.View entering={FadeIn} style={styles.intro}>
        {contact && <Avatar name={name} hue={contact.avatar_hue} path={contact.avatar_path} size={56} />}
        <Text variant="footnote" tone="secondary" style={styles.flex}>
          {t('shareIntro')}
        </Text>
      </Animated.View>

      <Section title={t('scope')}>
        <Segmented<LocationScope>
          value={scope}
          onChange={setScope}
          options={[
            { value: 'precise', label: t('precise'), icon: Crosshair },
            { value: 'approximate', label: t('approximate'), icon: MapPinned },
            { value: 'none', label: t('none'), icon: EyeOff },
          ]}
          testID="share-scope"
        />
        <Animated.View key={scope} entering={FadeInDown.duration(220)}>
          <Text variant="footnote" tone="secondary" style={styles.hint}>
            {scopeHint}
          </Text>
        </Animated.View>
      </Section>

      {scope !== 'none' && (
        <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.sections}>
          <Section title={t('details')}>
            <Card style={{ paddingVertical: spacing.xs }}>
              {attrRows.map((r, i) => (
                <ListRow
                  key={r.key}
                  icon={r.icon}
                  title={r.label}
                  subtitle={r.hint}
                  divider={i < attrRows.length - 1}
                  trailing={
                    <Toggle
                      value={attrs[r.key]}
                      onChange={(v) => setAttrs((a) => ({ ...a, [r.key]: v }))}
                      accessibilityLabel={r.label}
                    />
                  }
                />
              ))}
            </Card>
          </Section>

          <Section title={t('duration')}>
            <Segmented<string>
              value={String(duration)}
              onChange={(v) => setDuration(v === 'null' ? null : (Number(v) as DurationChoice))}
              options={DURATIONS.map((d) => ({
                value: String(d),
                label: d === 15 ? t('d15') : d === 60 ? t('d60') : d === 480 ? t('d480') : t('dInf'),
              }))}
            />
            <View style={[styles.note, { backgroundColor: colors.surfaceMuted }]}>
              <Clock size={16} color={colors.textSecondary} />
              <Text variant="footnote" tone="secondary" style={styles.flex}>
                {duration == null
                  ? t('untilRevoked')
                  : t('endsIn', { time: duration < 60 ? `${duration} min` : `${duration / 60} h` })}
              </Text>
            </View>
          </Section>
        </Animated.View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.xl,
  },
  flex: { flex: 1 },
  hint: { marginTop: spacing.sm },
  sections: { gap: spacing.xxl },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
});
