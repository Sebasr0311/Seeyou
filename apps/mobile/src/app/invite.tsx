import * as Clipboard from 'expo-clipboard';
import { Copy, RefreshCw, Share2, ShieldCheck } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import type { Invitation } from '@/core/api/types';
import { env } from '@/core/config/env';
import { useStrings } from '@/core/i18n/i18n';
import { toAppError } from '@/core/supabase/rpc';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, palette, radius, spacing } from '@/core/theme/tokens';
import { peopleStrings } from '@/features/people/strings';
import { useNow } from '@/shared/hooks/useNow';
import { Button, haptic, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function InviteScreen() {
  const t = useStrings(peopleStrings);
  const { colors, dark } = useAppTheme();
  const now = useNow(1000);
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [loading, setLoading] = useState(false);

  const create = useCallback(async () => {
    setLoading(true);
    try {
      setInvite(await api.createInvitation());
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void create();
  }, [create]);

  const left = invite ? Date.parse(invite.expires_at) - now : 0;
  const expired = !!invite && left <= 0;
  const link = invite ? `${env.inviteBaseUrl}/${invite.code}` : '';

  const copy = async () => {
    if (!invite) return;
    await Clipboard.setStringAsync(invite.code);
    haptic('success');
    toast.success(t('copied'));
  };

  const share = () => {
    if (!invite) return;
    void Share.share({ message: t('shareMessage', { code: invite.code, link }) });
  };

  return (
    <Screen nav="close" title={t('inviteTitle')} subtitle={t('inviteBody')}>
      <Section style={styles.body}>
        <View style={styles.center}>
          <Animated.View
            entering={ZoomIn.springify().damping(16)}
            style={[styles.qrCard, { backgroundColor: palette.white }, elevation(2, colors.shadow)]}
          >
            {invite && !expired ? (
              <Animated.View key={invite.code} entering={FadeIn.duration(300)}>
                <QRCode value={link} size={220} color={palette.ink800} backgroundColor={palette.white} ecl="M" />
              </Animated.View>
            ) : (
              <View style={styles.qrPlaceholder}>
                {loading ? (
                  <Skeleton width={220} height={220} rounded={radius.lg} />
                ) : (
                  <Text variant="callout" tone="secondary" align="center" style={{ color: palette.ink600 }}>
                    {t('expired')}
                  </Text>
                )}
              </View>
            )}
          </Animated.View>

          {invite && !expired ? (
            <Animated.View entering={FadeIn.delay(120)} style={styles.codeBlock}>
              <Text
                variant="title"
                tabular
                selectable
                testID="invite-code"
                accessibilityLabel={invite.code.split('').join(' ')}
                style={styles.code}
              >
                {invite.code}
              </Text>
              <Text variant="footnote" tone={left < 60_000 ? 'warning' : 'secondary'} tabular>
                {t('expiresIn', { time: mmss(left) })}
              </Text>
            </Animated.View>
          ) : null}
        </View>

        {expired || (!invite && !loading) ? (
          <Button label={t('newCode')} icon={RefreshCw} onPress={create} loading={loading} testID="invite-new-code" />
        ) : (
          <View style={styles.actions}>
            <Button
              label={t('copy')}
              testID="invite-copy"
              icon={Copy}
              variant="secondary"
              style={styles.flex}
              onPress={copy}
              disabled={!invite}
            />
            <Button
              label={t('share')}
              icon={Share2}
              style={styles.flex}
              onPress={share}
              disabled={!invite}
              testID="invite-share"
            />
          </View>
        )}

        <View style={[styles.note, { backgroundColor: dark ? colors.surface : colors.primarySoft }]}>
          <ShieldCheck size={18} color={colors.primary} />
          <Text variant="footnote" tone="secondary" style={styles.flex}>
            {t('inviteNote')}
          </Text>
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  center: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  qrCard: { padding: spacing.xl, borderRadius: radius.xxl },
  qrPlaceholder: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  codeBlock: { alignItems: 'center', gap: spacing.xs },
  code: { letterSpacing: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, alignItems: 'center' },
});
