import { supabase } from '@/core/supabase/client';
import { isJpeg } from './validation';

export class AvatarFormatError extends Error {}

export async function uploadAvatar(userId: string, uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Failed to read image');
  const buffer = await response.arrayBuffer();
  // The OS picker can preserve PNG/HEIC bytes even with JPEG quality requested.
  if (!isJpeg(buffer)) throw new AvatarFormatError();
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, buffer, {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  return path;
}
