import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Re-renders every `intervalMs` while the app is active (freshness labels). */
export function useNow(intervalMs = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = setInterval(() => setNow(Date.now()), intervalMs);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        setNow(Date.now());
        if (!id) id = setInterval(() => setNow(Date.now()), intervalMs);
      } else if (id) {
        clearInterval(id);
        id = null;
      }
    });
    return () => {
      if (id) clearInterval(id);
      sub.remove();
    };
  }, [intervalMs]);
  return now;
}
