import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, SectionList, StyleSheet, View } from 'react-native';
import { Bell, CloudOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useNotifications } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { toAppError, type AppErrorCode } from '@/core/supabase/rpc';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { useSession } from '@/features/auth/session-store';
import { NotificationRow } from '@/features/notifications/components/NotificationRow';
import { groupNotifications } from '@/features/notifications/components/notification-model';
import { notificationStrings } from '@/features/notifications/strings';
import { Button, EmptyState, Screen, Section, SkeletonRow, Text, toast } from '@/shared/ui';

const errorKeys: Record<AppErrorCode, keyof typeof notificationStrings.en> = {
  network: 'network',
  not_authenticated: 'authError',
  not_allowed: 'denied',
  rate_limited: 'limited',
  not_found: 'missing',
  invitation_invalid: 'invalid',
  invalid_input: 'invalid',
  not_connected: 'disconnected',
  device_revoked: 'revoked',
  unknown: 'failed',
};

export default function NotificationsScreen() {
  const t = useStrings(notificationStrings);
  const { colors } = useAppTheme();
  const query = useNotifications();
  const userId = useSession((s) => s.userId);
  const markedFor = useRef<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const markRead = useApiMutation(api.markNotificationsRead, [qk.notifications]);
  const { mutate } = markRead;
  const errorMessage = (error: unknown) => toast.error(t(errorKeys[toAppError(error).code]));
  useEffect(() => {
    if (userId && markedFor.current !== userId) {
      markedFor.current = userId;
      mutate(undefined);
    }
  }, [userId, mutate]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const sections = useMemo(() => groupNotifications(query.data ?? [], now), [query.data, now]);
  return (
    <Screen title={t('title')} subtitle={t('subtitle')} nav="back" scroll={false} testID="notifications-screen">
      {query.isPending ? (
        <Section>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonRow key={i} leading="square" style={i > 0 ? styles.skeleton : undefined} />
          ))}
        </Section>
      ) : query.isError ? (
        <EmptyState
          icon={CloudOff}
          title={t('errorTitle')}
          body={t('errorBody')}
          action={<Button label={t('retry')} onPress={() => void query.refetch()} testID="notifications-retry" />}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <NotificationRow item={item} />}
          renderSectionHeader={({ section }) => (
            <Text variant="overline" tone="tertiary" style={styles.heading}>
              {t(section.key)}
            </Text>
          )}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          initialNumToRender={12}
          ListHeaderComponent={
            markRead.isError ? (
              <View style={styles.retry}>
                <Text variant="footnote" tone="secondary">
                  {t(errorKeys[toAppError(markRead.error).code])}
                </Text>
                <Button
                  label={t('markRead')}
                  size="sm"
                  variant="secondary"
                  loading={markRead.isPending}
                  onPress={() => mutate(undefined, { onError: errorMessage })}
                  testID="notifications-mark-read"
                />
              </View>
            ) : undefined
          }
          ListEmptyComponent={<EmptyState icon={Bell} title={t('emptyTitle')} body={t('emptyBody')} />}
          style={{ flex: 1, backgroundColor: colors.background }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.huge },
  heading: { paddingTop: spacing.lg, paddingBottom: spacing.sm },
  skeleton: { marginTop: spacing.md },
  retry: { gap: spacing.sm, marginBottom: spacing.md },
});
