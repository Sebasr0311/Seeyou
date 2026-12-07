import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/core/theme/theme';
import { hueColor } from '@/core/theme/tokens';
import { initials } from '@/shared/domain/format';
import { useAvatarUrl } from '@/shared/hooks/useAvatarUrl';
import { Text } from './Text';

export interface AvatarProps {
  name: string;
  hue: number;
  path?: string | null;
  size?: number;
  ring?: string | null;
  style?: StyleProp<ViewStyle>;
}

/** Avatar with private, signed-URL images and a deterministic colour fallback. */
export const Avatar = memo(function Avatar({ name, hue, path, size = 44, ring, style }: AvatarProps) {
  const { dark } = useAppTheme();
  const url = useAvatarUrl(path ?? null);
  const c = hueColor(hue, dark);
  const ringWidth = ring ? Math.max(2, Math.round(size / 18)) : 0;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name}
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.bg,
          borderWidth: ringWidth,
          borderColor: ring ?? 'transparent',
        },
        style,
      ]}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          style={{ width: size - ringWidth * 2, height: size - ringWidth * 2, borderRadius: size / 2 }}
          contentFit="cover"
          transition={180}
          cachePolicy="memory-disk"
          recyclingKey={path ?? undefined}
        />
      ) : (
        <Text
          style={{ color: c.fg, fontSize: size * 0.38, lineHeight: size * 0.46, fontFamily: 'Inter_700Bold' }}
          allowFontScaling={false}
        >
          {initials(name)}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
