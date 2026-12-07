/** Integer frame of a count-up transition (ease-out). Pure, unit tested. */
export function countUpFrame(from: number, to: number, t: number): number {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const eased = 1 - (1 - t) ** 3;
  return Math.round(from + (to - from) * eased);
}
