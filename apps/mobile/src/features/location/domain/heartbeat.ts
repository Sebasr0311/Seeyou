import { PROFILES } from './power-profile';
import type { PowerProfile } from './types';

/**
 * A stationary phone produces no new samples, so it would also stop talking to the
 * server. A periodic check-in proves the device is still online; the server derives
 * presence ("online", "offline"...) from the cadence the device promises.
 */
export const HEARTBEAT_MS = 5 * 60_000;

/** iOS may suspend a backgrounded app for long stretches: promise a conservative hour. */
export const IOS_BACKGROUND_CHECK_IN_S = 3600;
const MAX_CHECK_IN_S = 7200;
const MIN_CHECK_IN_S = 60;

export function isHeartbeatDue(lastContactAt: number, now: number): boolean {
  return now - lastContactAt >= HEARTBEAT_MS;
}

/** Seconds until this device promises its next check-in (server accepts 60..7200). */
export function nextCheckInSeconds(
  profile: PowerProfile,
  platform: string,
  appState: 'active' | 'background',
): number {
  if (platform === 'ios' && appState === 'background') return IOS_BACKGROUND_CHECK_IN_S;
  const cfg = PROFILES[profile];
  const cadence = Math.max(cfg.timeIntervalMs, cfg.uploadIntervalMs) / 1000;
  return Math.min(MAX_CHECK_IN_S, Math.max(MIN_CHECK_IN_S, Math.round(cadence * 2 + 60)));
}
