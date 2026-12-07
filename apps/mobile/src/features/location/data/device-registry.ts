import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { rpc } from '@/core/supabase/rpc';
import { secrets } from '@/core/supabase/secure-storage';
import { kv } from '@/core/storage/kv';

/**
 * Random per-installation identifier (never IMEI/ad id, spec §06). Only its SHA-256
 * leaves the device. Registration returns the device id + source epoch used by ingest.
 */
const INSTALL_KEY = 'seeyou.installation';
const DEVICE_STATE = 'seeyou.device';

export interface DeviceState {
  deviceId: string;
  sourceEpoch: number;
  isLocationSource: boolean;
  sequence: number;
  userId: string;
}

async function installationId(): Promise<string> {
  let id = await secrets.get(INSTALL_KEY);
  if (!id) {
    id = Crypto.randomUUID();
    await secrets.set(INSTALL_KEY, id);
  }
  return id;
}

export function readDeviceState(userId: string): DeviceState | null {
  const raw = kv.get(DEVICE_STATE);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as DeviceState;
    return s.userId === userId ? s : null;
  } catch {
    return null;
  }
}

export function writeDeviceState(s: DeviceState) {
  kv.set(DEVICE_STATE, JSON.stringify(s));
}

export function clearDeviceState() {
  kv.remove(DEVICE_STATE);
}

/** Monotonic per-installation sequence, persisted so restarts never reuse numbers. */
export function nextSequence(s: DeviceState): number {
  s.sequence += 1;
  writeDeviceState(s);
  return s.sequence;
}

export async function registerDevice(userId: string, pushToken: string | null): Promise<DeviceState> {
  const id = await installationId();
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${userId}:${id}`);
  const res = await rpc<{
    device_id: string;
    source_epoch: number;
    is_location_source: boolean;
    last_sequence: number;
  }>('register_device', {
    p_installation_hash: hash,
    p_platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
    p_model: Device.modelName ?? null,
    p_app_version: Constants.expoConfig?.version ?? null,
    p_push_token: pushToken,
  });
  const prev = readDeviceState(userId);
  const state: DeviceState = {
    deviceId: res.device_id,
    sourceEpoch: res.source_epoch,
    isLocationSource: res.is_location_source,
    sequence: Math.max(prev?.deviceId === res.device_id ? prev.sequence : 0, Number(res.last_sequence) || 0),
    userId,
  };
  writeDeviceState(state);
  return state;
}
