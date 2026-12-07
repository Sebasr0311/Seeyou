import { Bike, Bus, Car, Footprints, Motorbike, Navigation } from 'lucide-react-native';
import type { TripModeLabel } from '@/core/api/types';
import { useAppTheme } from '@/core/theme/theme';

export const modeIcons = {
  car: Car,
  motorcycle: Motorbike,
  bus: Bus,
  bicycle: Bike,
  walking: Footprints,
  unspecified: Navigation,
};
export function ModeIcon({ mode, size = 24 }: { mode: TripModeLabel; size?: number }) {
  const { colors } = useAppTheme();
  const Icon = modeIcons[mode];
  return <Icon size={size} color={colors.primary} />;
}
