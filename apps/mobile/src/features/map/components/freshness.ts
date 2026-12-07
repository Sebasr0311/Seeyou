import { useAppTheme } from '@/core/theme/theme';
import type { PersonView } from '../domain/person-view';

export function useFreshnessColor(f: PersonView['freshness']): string {
  const { colors } = useAppTheme();
  switch (f) {
    case 'live':
      return colors.success;
    case 'delayed':
      return colors.warning;
    default:
      return colors.textTertiary;
  }
}
