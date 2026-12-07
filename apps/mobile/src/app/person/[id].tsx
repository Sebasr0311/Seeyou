import { router, useLocalSearchParams } from 'expo-router';
import {
  Ban,
  ChevronRight,
  EyeOff,
  Flag,
  MapPin,
  MapPinned,
  Pencil,
  Share2,
  UserMinus,
  UserX,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts, useVisiblePeople } from '@/core/api/hooks';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { toAppError } from '@/core/supabase/rpc';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { useFreshnessColor } from '@/features/map/components/freshness';
import { usePresenceAlert } from '@/features/map/components/presence';
import { toPersonView } from '@/features/map/domain/person-view';
import { mapStrings } from '@/features/map/strings';
import { isOutgoingActive } from '@/features/people/domain/contacts';
import { peopleStrings } from '@/features/people/strings';
import { formatClock, formatRelativeTime, freshnessOf } from '@/shared/domain/format';
import { useNow } from '@/shared/hooks/useNow';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  haptic,
  ListRow,
  PressableScale,
  Screen,
  Section,
  Text,
  toast,
} from '@/shared/ui';

const REPORT_CATEGORIES = ['harassment', 'stalking', 'impersonation', 'spam', 'other'] as const;
type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useStrings(peopleStrings);
  const tm = useStrings(mapStrings);
  const lang = useLang();
  const { colors } = useAppTheme();
  const now = useNow(15_000);
  const contacts = useContacts();
  const visible = useVisiblePeople();
  const [reporting, setReporting] = useState(false);

  const contact = contacts.data?.find((c) => c.id === id) ?? null;
  const seen = visible.data?.find((p) => p.id === id) ?? null;
  const invalidate = [qk.contacts, qk.audience, qk.visible, qk.blocked] as const;

  const revoke = useApiMutation(() => api.revokeGrant(id!), invalidate);
  const remove = useApiMutation(() => api.removeContact(id!), invalidate);
  const block = useApiMutation(() => api.blockUser(id!), invalidate);
  const report = useApiMutation((c: ReportCategory) => api.reportUser(id!, c, ''), []);

  // Every hook runs before the early return below (rules of hooks): inputs are
  // computed defensively so they are valid while contacts are still loading.
  const loc = seen?.location ?? null;
  const observed = loc ? Date.parse(loc.observed_at) : null;
  const fresh = observed ? freshnessOf(observed, now) : null;
  const ringColor = useFreshnessColor(fresh ?? 'none');
  const seenView = seen ? toPersonView(seen, null, now) : null;
  const presenceAlert = usePresenceAlert(seenView, now);

  if (!contact) {
    return (
      <Screen nav="back" title="">
        {contacts.isSuccess ? <EmptyState icon={UserX} title={t('notFound')} /> : null}
      </Screen>
    );
  }

  const name = contact.display_name;
  const first = name.split(' ')[0] ?? name;
  const out = contact.outgoing;
  const sharing = isOutgoingActive(out, now) || out?.status === 'paused';
  const onError = (e: unknown) => toast.error(toAppError(e).message);

  const confirm = (message: string, label: string, run: () => void) =>
    Alert.alert(name, message, [
      { text: t('cancel'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: run },
    ]);

  const leave = (msg: string) => {
    haptic('success');
    toast.success(msg);
    router.back();
  };

  const attrs = out
    ? [
        out.speed_allowed && t('attrSpeed'),
        out.activity_allowed && t('attrActivity'),
        out.battery_allowed && t('attrBattery'),
        out.eta_allowed && t('attrEta'),
      ].filter(Boolean)
    : [];

  return (
    <Screen nav="back" title="">
      <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.hero}>
        <Avatar
          name={name}
          hue={contact.avatar_hue}
          path={contact.avatar_path}
          size={96}
          ring={seen ? (presenceAlert?.color ?? ringColor) : null}
        />
        <Text variant="title" align="center">
          {name}
        </Text>
        {contact.connected_at && (
          <Text variant="footnote" tone="tertiary">
            {t('connectedSince', {
              date: new Date(contact.connected_at).toLocaleDateString(localeTag(lang), {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }),
            })}
          </Text>
        )}
      </Animated.View>

      <Section title={t('receiving')}>
        <Card>
          {loc ? (
            <View style={styles.block}>
              <View style={styles.row}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        fresh === 'live' ? colors.success : fresh === 'delayed' ? colors.warning : colors.textTertiary,
                    },
                  ]}
                />
                <Text variant="bodyStrong" style={styles.flex}>
                  {fresh === 'live'
                    ? tm('live')
                    : seenView?.stationary
                      ? tm('stillSince', { time: formatRelativeTime(observed!, now, lang) })
                      : fresh === 'delayed'
                        ? tm('updated', { time: formatRelativeTime(observed!, now, lang) })
                        : tm('lastKnown', { time: formatRelativeTime(observed!, now, lang) })}
                </Text>
                {loc.scope === 'approximate' && <Badge label={t('approximate')} tone="warning" />}
              </View>
              {presenceAlert && (
                <View style={styles.row}>
                  <presenceAlert.icon size={16} color={presenceAlert.color} strokeWidth={2.4} />
                  <Text variant="callout" tone="warning" style={styles.flex}>
                    {presenceAlert.short}
                  </Text>
                </View>
              )}
              {seen?.expires_at && (
                <Text variant="footnote" tone="secondary">
                  {tm('until', { time: formatClock(Date.parse(seen.expires_at)) })}
                </Text>
              )}
              <Button
                label={t('viewOnMap')}
                icon={MapPin}
                variant="secondary"
                size="md"
                onPress={() => router.dismissTo({ pathname: '/(tabs)', params: { focus: contact.id } })}
              />
            </View>
          ) : (
            <View style={styles.row}>
              <EyeOff size={18} color={colors.textTertiary} />
              <Text variant="callout" tone="secondary" style={styles.flex}>
                {t('notSharingWithYou', { name: first })}
              </Text>
            </View>
          )}
        </Card>
      </Section>

      <Section title={t('sharing')}>
        <Card style={{ paddingVertical: spacing.xs }}>
          {sharing && out ? (
            <ListRow
              icon={Share2}
              title={`${t(out.location_scope)}${out.status === 'paused' ? ` · ${t('paused')}` : ''}`}
              subtitle={[
                attrs.length ? attrs.join(', ') : null,
                out.expires_at ? t('until', { time: formatClock(Date.parse(out.expires_at)) }) : t('dInf'),
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={<Pencil size={18} color={colors.primary} />}
              onPress={() => router.push({ pathname: '/share/[id]', params: { id: contact.id } })}
              divider
            />
          ) : (
            <ListRow
              icon={Share2}
              title={t('shareLocation')}
              subtitle={t('youDontShare')}
              chevron
              onPress={() => router.push({ pathname: '/share/[id]', params: { id: contact.id } })}
              divider
            />
          )}
          <ListRow
            icon={MapPinned}
            title={t('places')}
            chevron
            onPress={() => router.push('/(tabs)/places')}
            divider={sharing}
          />
          {sharing && (
            <ListRow
              icon={EyeOff}
              title={t('stopSharing')}
              destructive
              onPress={() =>
                confirm(t('stopSharingConfirm', { name: first }), t('stopSharing'), () =>
                  revoke.mutate(undefined, { onSuccess: () => haptic('success'), onError }),
                )
              }
            />
          )}
        </Card>
      </Section>

      <Section>
        <Card style={{ paddingVertical: spacing.xs }}>
          <ListRow
            icon={UserMinus}
            title={t('remove')}
            destructive
            divider
            onPress={() =>
              confirm(t('removeConfirm', { name: first }), t('remove'), () =>
                remove.mutate(undefined, { onSuccess: () => leave(t('removed', { name: first })), onError }),
              )
            }
          />
          <ListRow
            icon={Ban}
            title={t('block')}
            destructive
            divider
            onPress={() =>
              confirm(t('blockConfirm', { name: first }), t('block'), () =>
                block.mutate(undefined, { onSuccess: () => leave(t('blocked', { name: first })), onError }),
              )
            }
          />
          <ListRow
            icon={Flag}
            title={t('report')}
            destructive
            trailing={
              <ChevronRight
                size={18}
                color={colors.textTertiary}
                style={{ transform: [{ rotate: reporting ? '90deg' : '0deg' }] }}
              />
            }
            onPress={() => setReporting((v) => !v)}
          />
        </Card>
        {reporting && (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.report}>
            <Text variant="footnote" tone="secondary">
              {t('reportBody')}
            </Text>
            <View style={styles.chips}>
              {REPORT_CATEGORIES.map((c) => (
                <PressableScale
                  key={c}
                  disabled={report.isPending}
                  accessibilityRole="button"
                  accessibilityLabel={t(c)}
                  onPress={() =>
                    report.mutate(c, {
                      onSuccess: () => {
                        haptic('success');
                        setReporting(false);
                        toast.success(t('reported'));
                      },
                      onError,
                    })
                  }
                  style={[styles.chip, { backgroundColor: colors.dangerSoft }]}
                >
                  <Text variant="callout" tone="danger">
                    {t(c)}
                  </Text>
                </PressableScale>
              ))}
            </View>
          </Animated.View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  block: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1 },
  report: { gap: spacing.sm, marginTop: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill },
});
