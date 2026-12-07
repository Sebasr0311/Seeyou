import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Supabase auth storage backed by the Keychain (iOS) / Keystore (Android).
 * SecureStore values are size-limited, so long sessions are split in chunks.
 * AFTER_FIRST_UNLOCK lets the background location task refresh the session
 * while the phone is locked, without migrating secrets to other devices.
 */
const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

async function getItem(key: string): Promise<string | null> {
  const k = safeKey(key);
  const countRaw = await SecureStore.getItemAsync(`${k}.n`, options);
  if (countRaw == null) return SecureStore.getItemAsync(k, options);
  const count = Number.parseInt(countRaw, 10);
  if (!Number.isFinite(count) || count <= 0 || count > 64) return null;
  const parts = await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`, options)),
  );
  if (parts.some((p) => p == null)) return null;
  return parts.join('');
}

async function removeItem(key: string): Promise<void> {
  const k = safeKey(key);
  const countRaw = await SecureStore.getItemAsync(`${k}.n`, options);
  const count = countRaw ? Number.parseInt(countRaw, 10) : 0;
  await Promise.all([
    SecureStore.deleteItemAsync(k, options),
    SecureStore.deleteItemAsync(`${k}.n`, options),
    ...Array.from({ length: Number.isFinite(count) ? Math.min(count, 64) : 0 }, (_, i) =>
      SecureStore.deleteItemAsync(`${k}.${i}`, options),
    ),
  ]);
}

async function setItem(key: string, value: string): Promise<void> {
  const k = safeKey(key);
  await removeItem(key);
  if (value.length <= CHUNK) {
    await SecureStore.setItemAsync(k, value, options);
    return;
  }
  const count = Math.ceil(value.length / CHUNK);
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), options);
  }
  await SecureStore.setItemAsync(`${k}.n`, String(count), options);
}

const webStorage = {
  getItem: async (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: async (key: string, value: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export const secureAuthStorage = Platform.OS === 'web' ? webStorage : { getItem, setItem, removeItem };

/** Small secrets used by the app itself (e.g. SQLCipher key, installation id). */
export const secrets = {
  get: (key: string) =>
    Platform.OS === 'web' ? webStorage.getItem(key) : SecureStore.getItemAsync(safeKey(key), options),
  set: (key: string, value: string) =>
    Platform.OS === 'web' ? webStorage.setItem(key, value) : SecureStore.setItemAsync(safeKey(key), value, options),
  remove: (key: string) =>
    Platform.OS === 'web' ? webStorage.removeItem(key) : SecureStore.deleteItemAsync(safeKey(key), options),
};
