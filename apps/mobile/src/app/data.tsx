import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { Download, Trash2 } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { spacing } from '@/core/theme/tokens';
import { signOutDevice } from '@/features/auth/sign-out';
import { ExportUnavailableError, shareDataExport } from '@/features/profile/export-data';
import { useProfileFeedback } from '@/features/profile/feedback';
import { profileStrings } from '@/features/profile/strings';
import { confirmsAccountDeletion } from '@/features/profile/validation';
import { Button, Card, Screen, Section, Text, TextField, toast } from '@/shared/ui';

export default function DataScreen() {
  const t = useStrings(profileStrings);
  const feedback = useProfileFeedback();
  const [confirming, setConfirming] = useState(false);
  const [word, setWord] = useState('');
  const exportData = useApiMutation(async () => shareDataExport(await api.exportMyData(), t('exportTitle')), []);
  const history = useApiMutation(api.deleteHistory, [['history']]);
  const account = useApiMutation(async () => {
    await api.deleteAccount();
    await signOutDevice({ accountDeleted: true });
  }, []);
  const busy = exportData.isPending || history.isPending || account.isPending;
  const deleteHistory = () =>
    Alert.alert(t('deleteHistory'), t('deleteHistoryBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteHistory'),
        style: 'destructive',
        onPress: () =>
          history.mutate(undefined, {
            onSuccess: () => toast.success(t('historyDeleted')),
            onError: feedback,
          }),
      },
    ]);
  const confirmAccount = () =>
    Alert.alert(t('deleteAccount'), t('deleteAccountBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('continue'),
        style: 'destructive',
        onPress: () => {
          setWord('');
          setConfirming(true);
        },
      },
    ]);
  return (
    <Screen title={t('data')} subtitle={t('dataIntro')} nav="back" testID="data-screen">
      <Section>
        <Card style={styles.stack}>
          <Text variant="headline">{t('export')}</Text>
          <Text tone="secondary">{t('exportBody')}</Text>
          <Button
            label={t('export')}
            icon={Download}
            testID="data-export"
            loading={exportData.isPending}
            disabled={busy}
            onPress={() =>
              exportData.mutate(undefined, {
                onSuccess: () => toast.success(t('exportReady')),
                onError: (error) =>
                  error instanceof ExportUnavailableError ? toast.info(t('exportUnavailable')) : feedback(error),
              })
            }
          />
        </Card>
      </Section>
      <Section>
        <Card style={styles.stack}>
          <Text variant="headline">{t('deleteHistory')}</Text>
          <Text tone="secondary">{t('deleteHistoryBody')}</Text>
          <Button
            label={t('deleteHistory')}
            icon={Trash2}
            variant="dangerSoft"
            testID="data-delete-history"
            onPress={deleteHistory}
            loading={history.isPending}
            disabled={busy}
          />
        </Card>
      </Section>
      <Section>
        <Card tone="danger" style={styles.stack}>
          <Text variant="headline" tone="danger">
            {t('deleteAccount')}
          </Text>
          <Text tone="secondary">{t('deleteAccountBody')}</Text>
          {confirming ? (
            <>
              <TextField
                label={t('confirmDelete', { word: t('deleteWord') })}
                value={word}
                onChangeText={setWord}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!busy}
                testID="data-delete-confirmation"
              />
              <Button
                label={t('finalDelete')}
                variant="danger"
                testID="data-delete-account-confirm"
                loading={account.isPending}
                disabled={busy || !confirmsAccountDeletion(word, t('deleteWord'))}
                onPress={() => {
                  if (confirmsAccountDeletion(word, t('deleteWord'))) account.mutate(undefined, { onError: feedback });
                }}
              />
              <Button
                label={t('deleteCancelled')}
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setConfirming(false);
                  setWord('');
                }}
                testID="data-delete-account-cancel"
              />
            </>
          ) : (
            <Button
              label={t('deleteAccount')}
              variant="dangerSoft"
              icon={Trash2}
              disabled={busy}
              onPress={confirmAccount}
              testID="data-delete-account"
            />
          )}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
