import { FlatList, Modal, Platform, StyleSheet } from 'react-native';
import { Users, WifiOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';
import { circleStrings } from './strings';
import { useCircleError } from './errors';

export function AddMemberModal({
  circleId,
  memberIds,
  onClose,
}: {
  circleId: string;
  memberIds: readonly string[];
  onClose: () => void;
}) {
  const t = useStrings(circleStrings);
  const contacts = useContacts();
  const showError = useCircleError();
  const add = useApiMutation((memberId: string) => api.addCircleMember(circleId, memberId), [qk.circles]);
  const candidates = contacts.data?.filter((contact) => !memberIds.includes(contact.id)) ?? [];
  const close = () => {
    if (!add.isPending) onClose();
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <Screen
        title={t('add')}
        insetTop={Platform.OS !== 'ios'}
        scroll={false}
        testID="circle-add-modal"
        footer={
          <Button
            label={t('cancel')}
            variant="ghost"
            disabled={add.isPending}
            testID="circle-add-cancel"
            onPress={close}
          />
        }
      >
        <FlatList
          data={contacts.isError ? [] : candidates}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Section>
              <Card tone="primary">
                <Text variant="callout" tone="secondary">
                  {t('privacy')}
                </Text>
              </Card>
            </Section>
          }
          ListEmptyComponent={
            contacts.isPending ? (
              <Section>
                <Skeleton height={140} />
              </Section>
            ) : contacts.isError ? (
              <EmptyState
                icon={WifiOff}
                title={t('errorTitle')}
                body={t('errorBody')}
                action={
                  <Button
                    label={t('retry')}
                    testID="circle-add-retry"
                    onPress={() => {
                      void contacts.refetch();
                    }}
                  />
                }
              />
            ) : (
              <EmptyState icon={Users} title={t('noCandidates')} body={t('noCandidatesBody')} />
            )
          }
          renderItem={({ item }) => (
            <Section>
              <Card>
                <ListRow
                  title={item.display_name}
                  leading={<Avatar name={item.display_name} hue={item.avatar_hue} path={item.avatar_path} />}
                  trailing={
                    <Button
                      label={t('add')}
                      size="sm"
                      variant="secondary"
                      testID={`circle-add-${item.id}`}
                      disabled={add.isPending}
                      onPress={() =>
                        add.mutate(item.id, {
                          onError: showError,
                          onSuccess: () => {
                            toast.success(t('added'));
                            onClose();
                          },
                        })
                      }
                    />
                  }
                />
              </Card>
            </Section>
          )}
        />
      </Screen>
    </Modal>
  );
}
const styles = StyleSheet.create({ list: { paddingBottom: spacing.xxl } });
