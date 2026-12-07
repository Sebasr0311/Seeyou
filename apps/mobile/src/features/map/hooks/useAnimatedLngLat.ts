import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import {
  easeOutCubic,
  GLIDE_DURATION_MS,
  interpolateLngLat,
  shouldGlide,
  type LngLat,
} from '../domain/marker-glide';

/** ~30 fps: plenty for a marker glide, half the bridge traffic of 60 fps. */
const FRAME_MS = 33;

/**
 * Glides a marker position from its previous fix to the new one (ease-out,
 * ~600 ms). Runs requestAnimationFrame only while a transition is in flight and
 * jumps straight to the target under reduced motion, when `enabled` is false
 * (marker off-screen) or for moves beyond the glide threshold. Interruptible:
 * a new fix mid-glide continues from the currently displayed position.
 */
export function useAnimatedLngLat(target: LngLat | null, enabled = true): LngLat | null {
  const reduceMotion = useReducedMotion();
  const [pos, setPos] = useState<LngLat | null>(target);
  const posRef = useRef<LngLat | null>(target);
  const lng = target?.[0];
  const lat = target?.[1];

  useEffect(() => {
    const to: LngLat | null = lng != null && lat != null ? [lng, lat] : null;
    const from = posRef.current;
    const settle = (p: LngLat | null) => {
      posRef.current = p;
      setPos(p);
    };
    if (!to || !from || !enabled || reduceMotion || !shouldGlide(from, to)) {
      if (!from || !to || from[0] !== to[0] || from[1] !== to[1]) settle(to);
      return;
    }
    const start = Date.now();
    let lastEmit = 0;
    let raf = requestAnimationFrame(function step() {
      const now = Date.now();
      const t = (now - start) / GLIDE_DURATION_MS;
      if (t >= 1) {
        settle(to);
        return;
      }
      raf = requestAnimationFrame(step);
      if (now - lastEmit < FRAME_MS) return;
      lastEmit = now;
      settle(interpolateLngLat(from, to, easeOutCubic(t)));
    });
    return () => cancelAnimationFrame(raf);
  }, [lng, lat, enabled, reduceMotion]);

  return pos;
}
