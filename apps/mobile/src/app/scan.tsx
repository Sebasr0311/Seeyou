import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { Camera as CameraIcon, KeyRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { peopleStrings } from '@/features/people/strings';
import { extractInviteCode, isPlausibleInviteCode, normalizeInviteCode } from '@/shared/domain/format';
import { Button, haptic, Screen, Text, TextField } from '@/shared/ui';

const FRAME = 240;

function ScanLine() {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0.5);
  useEffect(() => {
    if (reduceMotion) return;
    y.value = 0;
    y.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(y);
  }, [y, reduceMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * (FRAME - 4) }] }));
  return <Animated.View pointerEvents="none" style={[styles.line, { backgroundColor: colors.primary }, style]} />;
}

export default function ScanScreen() {
  const t = useStrings(peopleStrings);
  const { colors } = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  const go = (code: string) => {
    if (handled.current) return;
    handled.current = true;
    haptic('success');
    router.replace({ pathname: '/join/[code]', params: { code } });
  };

  const onScanned = ({ data }: { data: string }) => {
    const code = extractInviteCode(data);
    if (code) go(code);
  };

  const submitManual = () => {
    const code = extractInviteCode(manual) ?? (isPlausibleInviteCode(manual) ? normalizeInviteCode(manual) : null);
    if (!code) {
      haptic('error');
      setError(t('invalidCode'));
      return;
    }
    go(code);
  };

  const canScan = Platform.OS !== 'web' && permission?.granted;

  return (
    <Screen padded nav="close" title={t('scanTitle')} subtitle={canScan ? t('scanHint') : undefined}>
      <View style={[styles.viewport, { backgroundColor: colors.surfaceMuted }]}>
        {canScan ? (
          <Animated.View entering={FadeIn} style={StyleSheet.absoluteFill}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={onScanned}
            />
            <View style={styles.frameWrap} pointerEvents="none">
              <View style={[styles.frame, { borderColor: 'rgba(255,255,255,0.9)' }]}>
                <ScanLine />
              </View>
            </View>
          </Animated.View>
        ) : (
          <View style={styles.permission}>
            <CameraIcon size={32} color={colors.textSecondary} />
            <Text variant="callout" tone="secondary" align="center">
              {t('cameraNeeded')}
            </Text>
            {Platform.OS !== 'web' && permission?.canAskAgain !== false && (
              <Button label={t('allowCamera')} size="md" onPress={() => void requestPermission()} />
            )}
            {/* Permanently denied: the system won't prompt again, so offer the settings screen. */}
            {Platform.OS !== 'web' && permission?.canAskAgain === false && (
              <Button
                label={t('openSettings')}
                size="md"
                variant="secondary"
                onPress={() => void Linking.openSettings()}
              />
            )}
          </View>
        )}
      </View>

      <View style={styles.manual}>
        <TextField
          label={t('typeCode')}
          testID="scan-code-input"
          icon={KeyRound}
          placeholder={t('codePlaceholder')}
          value={manual}
          onChangeText={(v) => {
            setManual(v.toUpperCase());
            setError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={64}
          error={error}
          returnKeyType="go"
          onSubmitEditing={submitManual}
        />
        <Button
          label={t('continue')}
          onPress={submitManual}
          disabled={manual.trim().length < 10}
          testID="scan-continue"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  viewport: {
    height: 320,
    borderRadius: radius.xxl,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: { width: FRAME, height: FRAME, borderWidth: 3, borderRadius: radius.xl, overflow: 'hidden' },
  line: { height: 3, width: '100%', opacity: 0.9 },
  permission: { alignItems: 'center', gap: spacing.md, padding: spacing.xl },
  manual: { gap: spacing.md },
});
