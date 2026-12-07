import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { countUpFrame } from '@/shared/domain/count-up';

/**
 * Counts a small integer from its previous value to the new one (ease-out).
 * JS-driven and only active during a change; under reduced motion the new
 * value is shown immediately.
 */
export function useCountUp(value: number, durationMs = 400): number {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const shown = useRef(value);

  useEffect(() => {
    const from = shown.current;
    const show = (v: number) => {
      if (v === shown.current) return;
      shown.current = v;
      setDisplay(v);
    };
    if (reduceMotion || from === value) {
      show(value);
      return;
    }
    const start = Date.now();
    let raf = requestAnimationFrame(function step() {
      const t = (Date.now() - start) / durationMs;
      show(countUpFrame(from, value, t));
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, reduceMotion]);

  return reduceMotion ? value : display;
}
