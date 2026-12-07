import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { IconButton } from './IconButton';
import { uiStrings } from './strings';
import { Text } from './Text';

export interface ScreenProps extends PropsWithChildren {
  title?: string;
  subtitle?: string;
  /** 'back' shows a chevron, 'close' an X (for modals), 'none' hides it. */
  nav?: 'back' | 'close' | 'none';
  right?: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  testID?: string;
  /** Extra bottom padding when the floating tab bar overlaps content. */
  tabBarInset?: boolean;
  /** Wrap children in the standard horizontal gutter with vertical rhythm. */
  padded?: boolean;
  /** Pad for the status bar. Off inside iOS page-sheet modals, which already sit below it. */
  insetTop?: boolean;
}

export function Screen({
  title,
  subtitle,
  nav = 'none',
  right,
  scroll = true,
  contentStyle,
  footer,
  children,
  refreshing,
  onRefresh,
  testID,
  tabBarInset,
  padded,
  insetTop = true,
}: ScreenProps) {
  const { colors } = useAppTheme();
  const t = useStrings(uiStrings);
  const safe = useSafeAreaInsets();
  const insets = insetTop ? safe : { ...safe, top: spacing.sm };
  const bottomPad = (tabBarInset ? 110 : spacing.xxl) + (footer ? 0 : insets.bottom);

  const content = padded ? <View style={styles.padded}>{children}</View> : children;

  const header =
    title || nav !== 'none' || right ? (
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.headerRow}>
          {nav !== 'none' ? (
            <IconButton
              testID="screen-nav"
              icon={nav === 'back' ? ChevronLeft : X}
              accessibilityLabel={nav === 'back' ? t('back') : t('close')}
              variant="surface"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          ) : null}
          <View style={{ flex: 1 }} />
          {right}
        </View>
        {title ? (
          <Animated.View entering={FadeInDown.duration(320).springify().damping(18)} style={styles.titleBlock}>
            <Text variant="display" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="callout" tone="secondary">
                {subtitle}
              </Text>
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    ) : (
      <View style={{ height: insets.top }} />
    );

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: bottomPad }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        ) : undefined
      }
    >
      {header}
      {content}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, contentStyle]}>
      {header}
      {content}
    </View>
  );

  return (
    <KeyboardAvoidingView
      testID={testID}
      style={[styles.root, { backgroundColor: colors.background }]}
      // Edge-to-edge Android no longer resizes the window for the keyboard, so pad on both platforms.
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + spacing.md,
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  titleBlock: { gap: spacing.xs },
  content: { paddingHorizontal: 0 },
  padded: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
});

/** Horizontal padding wrapper for screen sections. */
export function Section({
  children,
  style,
  title,
  action,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; title?: string; action?: ReactNode }>) {
  return (
    <View style={[{ paddingHorizontal: spacing.xl, marginBottom: spacing.xl }, style]}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
          <Text variant="overline" tone="tertiary" style={{ flex: 1 }}>
            {title}
          </Text>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}
