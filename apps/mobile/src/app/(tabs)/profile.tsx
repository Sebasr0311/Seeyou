import { Alert, Linking, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import {
  Bell,
  CircleHelp,
  CircleUserRound,
  Database,
  Heart,
  LogOut,
  MapPin,
  Pause,
  Play,
  Settings,
  Shield,
  ShieldBan,
  Siren,
  Smartphone,
  Users,
} from 'lucide-react-native';
import { api } from '@/core/api/api';
import { env } from '@/core/config/env';
import { useApiMutation, useCircles, useMe } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Badge, Button, Card, ListRow, Screen, Section, Text, toast } from '@/shared/ui';
import { ProfileError, ProfileLoading, useProfileFeedback } from '@/features/profile/feedback';
import { profileStrings } from '@/features/profile/strings';
import { signOutDevice } from '@/features/auth/sign-out';
import { BackgroundReadinessCard } from '@/features/location/components/BackgroundReadinessCard';

export default function ProfileScreen() {
  const t = useStrings(profileStrings);
  const { colors } = useAppTheme();
  const me = useMe();
  const circles = useCircles();
  const feedback = useProfileFeedback();
  const pause = useApiMutation(api.setPaused, [qk.me, qk.audience]);
  const signOut = useApiMutation(() => signOutDevice(), []);
  const confirmSignOut = () =>
    Alert.alert(t('signOut'), t('signOutBody'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('signOut'), style: 'destructive', onPress: () => signOut.mutate(undefined, { onError: feedback }) },
    ]);
  const paused = me.data?.settings.sharing_paused ?? false;
  return (
    <Screen title={t('profile')} tabBarInset testID="profile-screen">
      <Section>
        {me.isPending ? (
          <ProfileLoading />
        ) : me.isError || !me.data ? (
          <ProfileError retry={() => void me.refetch()} />
        ) : (
          <>
            <Card style={styles.header}>
              <Avatar
                name={me.data.display_name}
                hue={me.data.avatar_hue}
                path={me.data.avatar_path}
                size={88}
                ring={paused ? colors.warning : colors.primary}
              />
              <Text variant="title" numberOfLines={1} style={styles.name}>
                {me.data.display_name}
              </Text>
              <Button
                label={t('edit')}
                variant="secondary"
                size="sm"
                icon={CircleUserRound}
                onPress={() => router.push('/edit-profile')}
                testID="profile-edit"
              />
            </Card>
            <Card tone={paused ? 'muted' : 'primary'} style={styles.control}>
              <Badge
                label={t(paused ? 'paused' : 'sharing')}
                icon={paused ? Pause : Shield}
                tone={paused ? 'warning' : 'primary'}
              />
              <Text tone="secondary">{t('pauseBody')}</Text>
              {/* Only worth saying when history is on: pausing sharing does not stop it. */}
              {me.data.settings.history_enabled ? (
                <Text variant="footnote" tone="secondary">
                  {t('historyOn')}
                </Text>
              ) : null}
              <Button
                label={t(paused ? 'resume' : 'pause')}
                icon={paused ? Play : Pause}
                loading={pause.isPending}
                testID="profile-pause-sharing"
                onPress={() =>
                  pause.mutate(!paused, {
                    onSuccess: () => toast.success(t(paused ? 'resumeSaved' : 'pauseSaved')),
                    onError: feedback,
                  })
                }
              />
            </Card>
            <BackgroundReadinessCard enabled={!paused} />
          </>
        )}
      </Section>
      <Section>
        <Card tone="danger">
          <ListRow
            title={t('sos')}
            subtitle={t('sosBody')}
            icon={Siren}
            iconTone="danger"
            chevron
            testID="profile-sos"
            onPress={() => router.push('/sos')}
          />
        </Card>
      </Section>
      <Section title={t('safety')}>
        <Card>
          <ListRow
            title={t('notifications')}
            icon={Bell}
            chevron
            onPress={() => router.push('/notifications')}
            divider
          />
          <ListRow title={t('privacy')} icon={Shield} chevron onPress={() => router.push('/privacy')} divider />
          <ListRow
            title={t('emergency')}
            icon={Heart}
            chevron
            onPress={() => router.push('/emergency-contacts')}
            divider
          />
          <ListRow title={t('blocked')} icon={ShieldBan} chevron onPress={() => router.push('/blocked')} />
        </Card>
      </Section>
      <Section title={t('circles')}>
        <Card>
          <ListRow
            title={t('newCircle')}
            icon={Users}
            subtitle={t('noCircles')}
            chevron
            onPress={() => router.push('/circles/new')}
            divider={(circles.data?.length ?? 0) > 0}
          />
          {circles.isPending ? (
            <ProfileLoading />
          ) : circles.isError ? (
            <ProfileError retry={() => void circles.refetch()} />
          ) : (
            circles.data?.map((circle, i) => (
              <ListRow
                key={circle.id}
                divider={i < circles.data.length - 1}
                title={circle.name}
                leading={<Text variant="headline">{circle.emoji}</Text>}
                chevron
                onPress={() => router.push({ pathname: '/circle/[id]', params: { id: circle.id } })}
              />
            ))
          )}
        </Card>
      </Section>
      <Section title={t('account')}>
        <Card>
          <ListRow title={t('devices')} icon={Smartphone} chevron onPress={() => router.push('/devices')} divider />
          <ListRow title={t('diagnostics')} icon={MapPin} chevron onPress={() => router.push('/diagnostics')} divider />
          <ListRow title={t('settings')} icon={Settings} chevron onPress={() => router.push('/settings')} divider />
          <ListRow
            title={t('data')}
            icon={Database}
            chevron
            onPress={() => router.push('/data')}
            divider={!!env.supportEmail}
          />
          {env.supportEmail ? (
            <ListRow
              title={t('help')}
              icon={CircleHelp}
              chevron
              onPress={() => void Linking.openURL(`mailto:${env.supportEmail}`).catch(feedback)}
            />
          ) : null}
        </Card>
      </Section>
      <Section>
        <Button
          label={t('signOut')}
          variant="ghost"
          icon={LogOut}
          loading={signOut.isPending}
          testID="profile-sign-out"
          onPress={confirmSignOut}
          style={{ borderColor: colors.border, borderWidth: 1 }}
        />
        <Text variant="caption" tone="tertiary" align="center" style={{ marginTop: spacing.lg }}>
          {t('version', { version: Constants.expoConfig?.version ?? '—' })}
        </Text>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  name: { textAlign: 'center' },
  control: { marginTop: spacing.lg, gap: spacing.md },
});
