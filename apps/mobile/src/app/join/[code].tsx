import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, LinkIcon, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { toAppError } from '@/core/supabase/rpc';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { peopleStrings } from '@/features/people/strings';
import { isPlausibleInviteCode, normalizeInviteCode } from '@/shared/domain/format';
import { Avatar, Button, EmptyState, haptic, Screen, Skeleton, Text, toast } from '@/shared/ui';

export default function JoinScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeInviteCode(params.code ?? '');
  const valid = isPlausibleInviteCode(code);
  const t = useStrings(peopleStrings);
  const { colors } = useAppTheme();
  const client = useQueryClient();
  const [accepting, setAccepting] = useState(false);
  const [joined, setJoined] = useState<{ id: string; name: string } | null>(null);

  const preview = useQuery({
    queryKey: ['invitation-preview', code],
    queryFn: () => api.previewInvitation(code),
    enabled: valid,
    retry: false,
    staleTime: 30_000,
  });

  const accept = async () => {
    if (!preview.data) return;
    setAccepting(true);
    try {
      const res = await api.acceptInvitation(code);
      haptic('success');
      await Promise.all([qk.contacts, qk.circles, qk.visible].map((k) => client.invalidateQueries({ queryKey: k })));
      setJoined({ id: res.contact_id, name: preview.data.display_name });
    } catch (e) {
      haptic('error');
      toast.error(toAppError(e).message);
    } finally {
      setAccepting(false);
    }
  };

  if (!valid || preview.isError) {
    return (
      <Screen padded nav="close" title={t('joinTitle')}>
        <EmptyState
          icon={LinkIcon}
          title={t('inviteInvalid')}
          action={<Button label={t('scan')} variant="secondary" onPress={() => router.replace('/scan')} />}
        />
      </Screen>
    );
  }

  if (joined) {
    const first = joined.name.split(' ')[0] ?? joined.name;
    return (
      <Screen
        padded
        nav="none"
        title={t('joined', { name: first })}
        footer={
          <View style={styles.footer}>
            <Button
              label={t('setupSharing')}
              onPress={() => router.replace({ pathname: '/share/[id]', params: { id: joined.id } })}
            />
            <Button label={t('later')} variant="ghost" onPress={() => router.dismissTo('/(tabs)/people')} />
          </View>
        }
      >
        <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.success}>
          <CheckCircle2 size={72} color={colors.success} strokeWidth={1.6} />
        </Animated.View>
        <Text variant="callout" tone="secondary" align="center">
          {t('joinNote')}
        </Text>
      </Screen>
    );
  }

  const p = preview.data;
  return (
    <Screen
      padded
      nav="close"
      title={t('joinTitle')}
      footer={
        <View style={styles.footer}>
          <Button
            label={p?.already_connected ? t('alreadyConnected') : t('accept')}
            onPress={accept}
            loading={accepting}
            disabled={!p || p.already_connected}
            testID="join-accept"
          />
          <Button label={t('decline')} variant="ghost" onPress={() => router.back()} />
        </View>
      }
    >
      <View style={styles.card}>
        {p ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.identity}>
            <Avatar name={p.display_name} hue={p.avatar_hue} path={p.avatar_path} size={88} />
            <Text variant="title" align="center">
              {p.display_name}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {t('joinBody', { name: p.display_name.split(' ')[0] ?? p.display_name })}
            </Text>
          </Animated.View>
        ) : (
          <View style={styles.identity}>
            <Skeleton width={88} height={88} rounded={44} />
            <Skeleton width={180} height={24} />
            <Skeleton width={240} height={18} />
          </View>
        )}
      </View>
      <View style={[styles.note, { backgroundColor: colors.surface }]}>
        <ShieldCheck size={20} color={colors.primary} />
        <Text variant="footnote" tone="secondary" style={styles.flex}>
          {t('joinNote')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: spacing.xxl },
  identity: { alignItems: 'center', gap: spacing.md },
  success: { alignItems: 'center', paddingVertical: spacing.xxl },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, alignItems: 'center' },
  flex: { flex: 1 },
  footer: { gap: spacing.xs },
});
