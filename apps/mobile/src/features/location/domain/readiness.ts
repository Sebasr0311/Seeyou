export type ReadinessWarning = 'permissionAlways' | 'servicesOff' | 'powerSaver' | 'iosKeepOpen';

/**
 * What keeps this phone from being seen while the app is closed. The iOS tip (do not
 * swipe the app away) is only added alongside a real warning, never on its own.
 */
export function backgroundReadiness(input: {
  platform: string;
  permission: 'none' | 'foreground' | 'background';
  servicesEnabled: boolean;
  lowPower: boolean;
}): ReadinessWarning[] {
  if (input.platform === 'web') return [];
  const out: ReadinessWarning[] = [];
  if (input.permission !== 'background') out.push('permissionAlways');
  if (!input.servicesEnabled) out.push('servicesOff');
  if (input.lowPower) out.push('powerSaver');
  if (out.length && input.platform === 'ios') out.push('iosKeepOpen');
  return out;
}
