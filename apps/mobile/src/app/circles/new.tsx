import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Users, WifiOff } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Badge, Button, Card, EmptyState, Screen, Section, Skeleton, Text, TextField, toast } from '@/shared/ui';
import { ContactChoice } from '@/features/circles/ContactChoice';
import { selectedCircleMembers, toggleCircleMember } from '@/features/circles/domain';
import { EmojiPicker } from '@/features/circles/EmojiPicker';
import { circleStrings } from '@/features/circles/strings';
import { useCircleError } from '@/features/circles/errors';

export default function NewCircleScreen() {
  const t = useStrings(circleStrings);
  const contacts = useContacts();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏡');
  const [members, setMembers] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);
  const showError = useCircleError();
  const create = useApiMutation(
    (args: { name: string; emoji: string; members: string[] }) => api.createCircle(args.name, args.emoji, args.members),
    [qk.circles],
  );
  const selected = selectedCircleMembers(members, contacts.data ?? []);
  const toggle = (id: string) => setMembers((current) => toggleCircleMember(current, id));
  const submit = () => {
    setTouched(true);
    if (!name.trim() || create.isPending || contacts.isPending || contacts.isError) return;
    create.mutate(
      { name: name.trim(), emoji, members: selected },
      {
        onSuccess: (id) => {
          toast.success(t('created'));
          router.replace({ pathname: '/circle/[id]', params: { id } });
        },
        onError: showError,
      },
    );
  };
  return (
    <Screen
      nav="back"
      title={t('createTitle')}
      subtitle={t('createSubtitle')}
      scroll={false}
      testID="circle-new-screen"
      footer={
        <Button
          label={t('create')}
          icon={Users}
          testID="circle-create"
          loading={create.isPending}
          disabled={!name.trim() || contacts.isPending || contacts.isError}
          onPress={submit}
        />
      }
    >
      <FlatList
        data={contacts.isError ? [] : (contacts.data ?? [])}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <Section>
              <Card style={styles.form}>
                <TextField
                  label={t('name')}
                  placeholder={t('nameHint')}
                  value={name}
                  onChangeText={setName}
                  editable={!create.isPending}
                  testID="circle-name"
                  maxLength={40}
                  autoCapitalize="words"
                  returnKeyType="done"
                  onBlur={() => setTouched(true)}
                  error={touched && !name.trim() ? t('nameRequired') : undefined}
                />
                <Text variant="caption" tone="secondary">
                  {t('emoji')}
                </Text>
                <EmojiPicker value={emoji} onChange={setEmoji} disabled={create.isPending} />
              </Card>
            </Section>
            <Section>
              <Card tone="primary">
                <Text variant="callout" tone="secondary">
                  {t('privacy')}
                </Text>
              </Card>
            </Section>
            <Section>
              <View style={styles.heading}>
                <Text variant="headline">{t('members')}</Text>
                <Badge label={t('selected', { n: selected.length })} />
              </View>
            </Section>
          </>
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
                  testID="circle-contacts-retry"
                  onPress={() => {
                    void contacts.refetch();
                  }}
                />
              }
            />
          ) : (
            <EmptyState icon={Users} title={t('noContacts')} body={t('noContactsBody')} />
          )
        }
        renderItem={({ item }) => (
          <ContactChoice
            contact={item}
            selected={selected.includes(item.id)}
            onPress={() => toggle(item.id)}
            disabled={create.isPending}
          />
        )}
      />
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { paddingBottom: spacing.xxl },
  form: { gap: spacing.md },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
});
