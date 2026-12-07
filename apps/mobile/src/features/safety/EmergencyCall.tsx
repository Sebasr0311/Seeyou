import { Linking } from 'react-native';
import { Phone } from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { Button, Section, Text, toast } from '@/shared/ui';
import { safetyStrings } from './strings';

export function EmergencyCall() {
  const t = useStrings(safetyStrings);
  return (
    <Section>
      <Button
        icon={Phone}
        label={t('emergency')}
        variant="dangerSoft"
        testID="sos-call-emergency"
        onPress={() => {
          void Linking.openURL('tel:123').catch(() => toast.error(t('generic')));
        }}
      />
      <Text tone="secondary" variant="footnote" align="center" style={{ marginTop: 12 }}>
        {t('disclaimer')}
      </Text>
    </Section>
  );
}
