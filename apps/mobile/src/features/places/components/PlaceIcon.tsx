import { Briefcase, Coffee, Dumbbell, GraduationCap, Heart, House, MapPin, Trees } from 'lucide-react-native';
import { View } from 'react-native';
import type { PlaceIcon as PlaceIconName } from '@/core/api/types';
import { useAppTheme } from '@/core/theme/theme';
import { radius } from '@/core/theme/tokens';

export const placeIcons = {
  home: House,
  work: Briefcase,
  school: GraduationCap,
  gym: Dumbbell,
  cafe: Coffee,
  park: Trees,
  heart: Heart,
  pin: MapPin,
};
export function PlaceIcon({ name, size = 44 }: { name: PlaceIconName; size?: number }) {
  const { colors } = useAppTheme();
  const Icon = placeIcons[name];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.md,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon color={colors.primary} size={size * 0.48} />
    </View>
  );
}
