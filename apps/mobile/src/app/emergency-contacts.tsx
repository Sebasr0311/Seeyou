import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Check, Circle, Users } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts, useEmergencyContacts } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { safetyError } from '@/features/safety/feedback';
import { safetyStrings } from '@/features/safety/strings';
import { Avatar, Button, EmptyState, PressableScale, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

export default function EmergencyContactsScreen() {
  const t = useStrings(safetyStrings);
  const { colors } = useAppTheme();
  const contacts = useContacts();
  const emergency = useEmergencyContacts();
  const [draft, setDraft] = useState<string[] | null>(null);
  const selected = draft ?? emergency.data ?? [];
  const save = useApiMutation(api.setEmergencyContacts, [qk.emergency]);
  const loading = contacts.isPending || emergency.isPending;
  const error = contacts.error ?? emergency.error;

  return (
    <Screen
      title={t('contacts')}
      nav="back"
      scroll={false}
      testID="emergency-contacts-screen"
      footer={
        <Button
          label={t('save')}
          testID="emergency-contacts-save"
          disabled={loading || !!error}
          loading={save.isPending}
          onPress={() =>
            save.mutate(selected, {
              onSuccess: () => {
                toast.success(t('saved'));
                if (router.canGoBack()) router.back();
              },
              onError: (e) => toast.error(safetyError(e, t)),
            })
          }
        />
      }
    >
      <Section>
        <Text tone="secondary">{t('contactsInfo')}</Text>
      </Section>
      {loading ? (
        <Section>
          <Skeleton height={72} />
          <Skeleton height={72} style={styles.gap} />
        </Section>
      ) : error ? (
        <EmptyState
          icon={Users}
          title={t('error')}
          body={safetyError(error, t)}
          action={
            <Button
              label={t('retry')}
              onPress={() => {
                void contacts.refetch();
                void emergency.refetch();
              }}
            />
          }
        />
      ) : (
        <FlatList
          data={contacts.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon={Users} title={t('noContacts')} body={t('noContactsBody')} />}
          renderItem={({ item }) => {
            const checked = selected.includes(item.id);
            const Icon = checked ? Check : Circle;
            return (
              <PressableScale
                testID={`emergency-contact-${item.id}`}
                accessibilityRole="checkbox"
                accessibilityLabel={item.display_name}
                accessibilityState={{ checked, disabled: save.isPending }}
                disabled={save.isPending}
                onPress={() => setDraft(checked ? selected.filter((id) => id !== item.id) : [...selected, item.id])}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: checked ? colors.primary : colors.border },
                ]}
              >
                <Avatar name={item.display_name} hue={item.avatar_hue} path={item.avatar_path} />
                <View style={styles.name}>
                  <Text variant="bodyStrong">{item.display_name}</Text>
                  <Text variant="caption" tone="secondary">
                    {t(checked ? 'selected' : 'notSelected')}
                  </Text>
                </View>
                <Icon color={checked ? colors.primary : colors.textTertiary} size={22} />
              </PressableScale>
            );
          }}
        />
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.lg,
  },
  name: { flex: 1, gap: spacing.xs },
  gap: { marginTop: spacing.md },
});
