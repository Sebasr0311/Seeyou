import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useMe } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { useSession } from '@/features/auth/session-store';
import { AvatarFormatError, uploadAvatar } from '@/features/profile/avatar-upload';
import { ProfileError, ProfileLoading, useProfileFeedback } from '@/features/profile/feedback';
import { profileStrings } from '@/features/profile/strings';
import { isValidDisplayName } from '@/features/profile/validation';
import { Avatar, Button, Card, Screen, Section, TextField, toast } from '@/shared/ui';

export default function EditProfileScreen() {
  const t = useStrings(profileStrings);
  const me = useMe();
  const userId = useSession((s) => s.userId);
  const feedback = useProfileFeedback();
  const [name, setName] = useState('');
  const [dirty, setDirty] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    if (!dirty && me.data) setName(me.data.display_name);
  }, [me.data, dirty]);
  const mutation = useApiMutation(async () => {
    if (!userId || !me.data) throw new Error('not_authenticated');
    const path = photo ? await uploadAvatar(userId, photo) : me.data.avatar_path;
    await api.updateProfile({ display_name: name.trim(), avatar_path: path });
  }, [qk.me, qk.contacts]);
  const pickPhoto = async () => {
    setPicking(true);
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          toast.info(t('photoPermission'));
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0].uri);
    } catch (error) {
      feedback(error);
    } finally {
      setPicking(false);
    }
  };
  const valid = isValidDisplayName(name);
  const save = () => {
    setAttempted(true);
    if (!valid || mutation.isPending) return;
    mutation.mutate(undefined, {
      onSuccess: () => {
        toast.success(t('saved'));
        router.back();
      },
      onError: (error) => (error instanceof AvatarFormatError ? toast.error(t('photoFormat')) : feedback(error)),
    });
  };
  return (
    <Screen title={t('edit')} nav="back" testID="edit-profile-screen">
      <Section>
        {me.isPending ? (
          <ProfileLoading />
        ) : me.isError || !me.data ? (
          <ProfileError retry={() => void me.refetch()} />
        ) : (
          <Card style={styles.stack}>
            <View style={styles.avatar}>
              {photo ? (
                <Image source={{ uri: photo }} style={styles.preview} accessibilityLabel={t('preview')} />
              ) : (
                <Avatar name={me.data.display_name} hue={me.data.avatar_hue} path={me.data.avatar_path} size={96} />
              )}
            </View>
            <Button
              label={t('photo')}
              icon={Camera}
              variant="secondary"
              loading={picking}
              disabled={mutation.isPending}
              onPress={() => void pickPhoto()}
              testID="profile-choose-avatar"
            />
            <TextField
              label={t('displayName')}
              value={name}
              maxLength={40}
              editable={!mutation.isPending}
              onChangeText={(value) => {
                setDirty(true);
                setName(value);
              }}
              autoCapitalize="words"
              hint={t('nameHint')}
              error={attempted && !valid ? t('nameError') : undefined}
              testID="profile-display-name"
            />
            <Button
              label={t('save')}
              loading={mutation.isPending}
              disabled={picking || !userId}
              onPress={save}
              testID="profile-save"
            />
          </Card>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xl },
  avatar: { alignItems: 'center' },
  preview: { width: 96, height: 96, borderRadius: 48 },
});
