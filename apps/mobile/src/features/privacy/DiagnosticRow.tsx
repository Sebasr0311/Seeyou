import type { LucideIcon } from 'lucide-react-native';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react-native';
import { useStrings } from '@/core/i18n/i18n';
import { Badge, ListRow } from '@/shared/ui';
import { privacyStrings } from './strings';

export type DiagnosticLevel = 'ok' | 'warning' | 'error';
export function DiagnosticRow({
  title,
  value,
  level,
  icon,
}: {
  title: string;
  value: string;
  level: DiagnosticLevel;
  icon?: LucideIcon;
}) {
  const t = useStrings(privacyStrings);
  return (
    <ListRow
      title={title}
      subtitle={value}
      icon={icon}
      divider
      trailing={
        <Badge
          label={t(level)}
          tone={level === 'ok' ? 'success' : level === 'error' ? 'danger' : 'warning'}
          icon={level === 'ok' ? CheckCircle2 : level === 'error' ? AlertCircle : AlertTriangle}
        />
      }
    />
  );
}
