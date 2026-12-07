import { Check, Circle, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { authStrings } from '@/features/auth/strings';
import { PASSWORD_MIN, passwordChecks, type PasswordRule } from '@/features/auth/validation';
import { Text } from '@/shared/ui';

const RULES: PasswordRule[] = ['length', 'letter', 'digit'];

/**
 * Live checklist under a new-password field: each rule turns green as it is met.
 * After a failed submit (`showErrors`), unmet rules turn red so it is obvious what is missing.
 */
export function PasswordRules({ password, showErrors }: { password: string; showErrors?: boolean }) {
  const t = useStrings(authStrings);
  const { colors } = useAppTheme();
  const checks = passwordChecks(password);
  const label: Record<PasswordRule, string> = {
    length: t('ruleLength', { min: PASSWORD_MIN }),
    letter: t('ruleLetter'),
    digit: t('ruleDigit'),
  };
  return (
    <View style={styles.wrap} testID="password-rules" accessibilityRole="summary">
      <Text variant="caption" tone="secondary">
        {t('rulesTitle')}
      </Text>
      {RULES.map((r) => {
        const ok = checks[r];
        const bad = !ok && showErrors;
        const Icon = ok ? Check : bad ? X : Circle;
        const color = ok ? colors.successText : bad ? colors.danger : colors.textTertiary;
        return (
          <View
            key={r}
            style={styles.row}
            testID={`password-rule-${r}`}
            accessible
            accessibilityLabel={`${label[r]}: ${ok ? t('ruleMet') : t('ruleMissing')}`}
          >
            <Icon size={14} color={color} strokeWidth={ok || bad ? 3 : 2} />
            <Text variant="caption" style={{ color }}>
              {label[r]}
            </Text>
          </View>
        );
      })}
      <Text variant="caption" tone="tertiary">
        {t('ruleSymbols')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4, marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
