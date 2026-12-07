import { MapPinOff, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useLang, useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { formatRelativeTime } from '@/shared/domain/format';
import type { PersonView } from '../domain/person-view';
import { mapStrings } from '../strings';
import { useFreshnessColor } from './freshness';

export interface PresenceAlert {
  icon: LucideIcon;
  /** Full sentence for detail views (includes the last location time when known). */
  text: string;
  /** Short label for compact rows. */
  short: string;
  color: string;
}

/**
 * Only server-confirmed problems are surfaced. `unreachable` / `unknown` stay neutral:
 * the normal "last update" text is shown, never an alarm.
 */
export function usePresenceAlert(person: PersonView | null, now: number): PresenceAlert | null {
  const t = useStrings(mapStrings);
  const lang = useLang();
  const { colors } = useAppTheme();
  if (!person) return null;
  if (person.offline) {
    const ago = person.observedAt ? formatRelativeTime(person.observedAt, now, lang) : null;
    return {
      icon: WifiOff,
      text: ago ? t('personOfflineSince', { time: ago }) : t('personOffline'),
      short: t('personOffline'),
      color: colors.warning,
    };
  }
  if (person.locationOff) {
    return { icon: MapPinOff, text: t('locationOff'), short: t('locationOff'), color: colors.warning };
  }
  return null;
}

/**
 * Avatar ring colour for a person: the single source used by the map pin, the
 * people sheet and the People tab so the same person never shows two states.
 * Confirmed presence problems win; otherwise the location freshness decides.
 */
export function usePresenceRingColor(person: PersonView | null): string {
  const { colors } = useAppTheme();
  const fresh = useFreshnessColor(person?.freshness ?? 'none');
  if (person && (person.offline || person.locationOff)) return colors.warning;
  return fresh;
}
