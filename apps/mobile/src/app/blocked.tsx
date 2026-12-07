import { FlatList } from 'react-native';
import { ShieldCheck, ShieldOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useBlocked } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { privacyStrings } from '@/features/privacy/strings';
import { usePrivacyError } from '@/features/privacy/errors';

export default function BlockedScreen() {
  const t = useStrings(privacyStrings);
  const blocked = useBlocked();
  const showError = usePrivacyError();
  const unblock = useApiMutation(api.unblockUser, [qk.blocked, qk.contacts, qk.audience]);
  return (
    <Screen nav="back" title={t('blocked')} scroll={false} testID="blocked-screen">
      <FlatList
        data={blocked.isError ? [] : (blocked.data ?? [])}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: spacing.huge }}
        refreshing={blocked.isRefetching}
        onRefresh={() => {
          void blocked.refetch();
        }}
        ListHeaderComponent={
          <Section>
            <Text tone="secondary">{t('blockedInfo')}</Text>
          </Section>
        }
        ListEmptyComponent={
          blocked.isPending ? (
            <Section>
              <Skeleton height={100} />
            </Section>
          ) : blocked.isError ? (
            <EmptyState
              icon={ShieldOff}
              title={t('errorTitle')}
              body={t('errorBody')}
              action={
                <Button
                  label={t('retry')}
                  testID="blocked-retry"
                  onPress={() => {
                    void blocked.refetch();
                  }}
                />
              }
            />
          ) : (
            <EmptyState icon={ShieldCheck} title={t('noBlocked')} body={t('noBlockedBody')} />
          )
        }
        renderItem={({ item }) => (
          <Section>
            <Card>
              <ListRow
                title={item.display_name}
                leading={<Avatar name={item.display_name} hue={220} />}
                trailing={
                  <Button
                    label={t('unblock')}
                    size="sm"
                    variant="secondary"
                    disabled={unblock.isPending}
                    testID={`unblock-${item.id}`}
                    onPress={() =>
                      unblock.mutate(item.id, { onSuccess: () => toast.success(t('unblocked')), onError: showError })
                    }
                  />
                }
              />
            </Card>
          </Section>
        )}
      />
    </Screen>
  );
}
