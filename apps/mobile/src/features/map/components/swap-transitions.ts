import { Easing, FadeIn, FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';

const ENTER_MS = 250;
const EXIT_MS = 150;

/**
 * Bottom-area swap (people sheet <-> person panel): the outgoing card fades out
 * fast while the incoming one fades in with a slight rise. Under reduced motion
 * only the crossfade remains.
 */
export function swapEntering(reduceMotion: boolean) {
  if (reduceMotion) return FadeIn.duration(ENTER_MS).reduceMotion(ReduceMotion.Never);
  return FadeInDown.duration(ENTER_MS)
    .easing(Easing.out(Easing.cubic))
    .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] });
}

export const swapExiting = FadeOut.duration(EXIT_MS).reduceMotion(ReduceMotion.Never);
