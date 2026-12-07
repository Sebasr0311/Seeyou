/** Friendly device naming for the devices list. Pure, unit tested. */

export type DevicePlatform = 'ios' | 'android' | 'web';

const PLATFORM_NAMES: Record<DevicePlatform, string | null> = {
  ios: 'iPhone',
  android: 'Android',
  web: null,
};

/** True for emulator / build identifiers such as `sdk_gphone64_x86_64`. */
export function looksLikeRawModel(model: string): boolean {
  const m = model.trim().toLowerCase();
  return m.startsWith('sdk_') || m.includes('_x86');
}

/**
 * Title + secondary detail for a device. `title` is null when the caller should
 * use its generic "Device" copy.
 */
export function deviceLabel(
  model: string | null | undefined,
  platform: DevicePlatform,
): { title: string | null; detail: string | null } {
  const trimmed = model?.trim() ?? '';
  const platformName = PLATFORM_NAMES[platform];
  if (trimmed === '') return { title: platformName, detail: null };
  if (looksLikeRawModel(trimmed)) return { title: platformName, detail: trimmed };
  return { title: trimmed, detail: null };
}
