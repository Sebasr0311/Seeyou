import { Storage } from 'expo-sqlite/kv-store';

/**
 * Non-secret local key/value store (preferences, UI flags). Synchronous reads keep
 * startup fast. Never store tokens, coordinates or personal data here.
 */
export const kv = {
  get(key: string): string | null {
    try {
      return Storage.getItemSync(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      Storage.setItemSync(key, value);
    } catch {
      // Preferences are best-effort; failures must never crash the UI.
    }
  },
  remove(key: string): void {
    try {
      Storage.removeItemSync(key);
    } catch {
      // ignore
    }
  },
};
