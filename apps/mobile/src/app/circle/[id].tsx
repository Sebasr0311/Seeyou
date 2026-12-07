import { useState } from 'react';
import { Alert, FlatList, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { UserPlus, Users, WifiOff } from 'lucide-react-native';
import { circleIdSchema } from '@/features/circles/domain';
import { api } from '@/core/api/api';
import { useApiMutation, useCircles } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Badge, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { circleStrings } from '@/features/circles/strings';
import { useCircleError } from '@/features/circles/errors';
import { AddMemberModal } from '@/features/circles/AddMemberModal';

export default function CircleScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const parsed = circleIdSchema.safeParse(id);
  const t = useStrings(circleStrings);
  if (!parsed.success)
    return (
      <Screen nav="back" title={t('group')}>
        <EmptyState icon={Users} title={t('unavailable')} body={t('unavailableBody')} />
      </Screen>
    );
  return <CircleDetail circleId={parsed.data} />;
}

function CircleDetail({ circleId }: { circleId: string }) {
  const t = useStrings(circleStrings);
  const circles = useCircles();
  const circle = circles.data?.find((value) => value.id === circleId);
  const [adding, setAdding] = useState(false);
  const showError = useCircleError();
  const leave = useApiMutation(api.leaveCircle, [qk.circles]);
  const confirmLeave = () =>
    Alert.alert(t('leaveTitle'), t('leaveBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('leave'),
        style: 'destructive',
        onPress: () =>
          leave.mutate(circleId, {
            onError: showError,
            onSuccess: () => {
              toast.success(t('left'));
              router.replace('/(tabs)/profile');
            },
          }),
      },
    ]);
  return (
    <Screen
      nav="back"
      title={circle ? `${circle.emoji} ${circle.name}` : t('group')}
      scroll={false}
      testID="circle-detail-screen"
      footer={
        circle && !circles.isError ? (
          <Button
            label={t('leave')}
            variant="dangerSoft"
            testID="circle-leave"
            loading={leave.isPending}
            onPress={confirmLeave}
          />
        ) : undefined
      }
    >
      <FlatList
        data={circles.isError ? [] : (circle?.members ?? [])}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshing={circles.isRefetching}
        onRefresh={() => {
          void circles.refetch();
        }}
        ListHeaderComponent={
          circle && !circles.isError ? (
            <>
              <Section>
                <Card tone="primary">
                  <Text tone="secondary">{t('privacy')}</Text>
                </Card>
              </Section>
              <Section title={t('members')}>
                {circle.is_admin ? (
                  <Button
                    label={t('add')}
                    icon={UserPlus}
                    variant="secondary"
                    disabled={leave.isPending}
                    testID="circle-open-add"
                    onPress={() => setAdding(true)}
                  />
                ) : null}
              </Section>
            </>
          ) : undefined
        }
        ListEmptyComponent={
          circles.isPending ? (
            <Section>
              <Skeleton height={200} />
            </Section>
          ) : circles.isError ? (
            <EmptyState
              icon={WifiOff}
              title={t('errorTitle')}
              body={t('errorBody')}
              action={
                <Button
                  label={t('retry')}
                  testID="circle-retry"
                  onPress={() => {
                    void circles.refetch();
                  }}
                />
              }
            />
          ) : !circle ? (
            <EmptyState
              icon={Users}
              title={t('unavailable')}
              body={t('unavailableBody')}
              action={
                <Button
                  label={t('retry')}
                  testID="circle-missing-retry"
                  onPress={() => {
                    void circles.refetch();
                  }}
                />
              }
            />
          ) : (
            <EmptyState icon={Users} title={t('noMembers')} body={t('noMembersBody')} />
          )
        }
        renderItem={({ item }) => (
          <Section style={styles.member}>
            <Card style={styles.memberCard}>
              <ListRow
                title={item.display_name}
                leading={<Avatar name={item.display_name} hue={item.avatar_hue} path={item.avatar_path} />}
                trailing={
                  <Badge
                    label={t(item.role === 'admin' ? 'admin' : 'member')}
                    tone={item.role === 'admin' ? 'primary' : 'neutral'}
                  />
                }
              />
            </Card>
          </Section>
        )}
      />
      {adding && circle?.is_admin ? (
        <AddMemberModal
          circleId={circleId}
          memberIds={circle.members.map((member) => member.id)}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  member: { marginBottom: spacing.sm },
  memberCard: { paddingVertical: spacing.xs },
});
