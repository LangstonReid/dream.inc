/** One geometry model for the active screen and the rail, in either direction.
 * Interpolate between actual step centres, not equal slices of section height.
 */
export function stepProgress(centres: readonly number[], readingLine: number) {
  const last = centres.length - 1;
  if (last <= 0 || readingLine <= centres[0]) return { active: 0, progress: 0 };
  if (readingLine >= centres[last]) return { active: last, progress: 1 };
  for (let i = 0; i < last; i++) {
    if (readingLine <= centres[i + 1]) {
      const gap = centres[i + 1] - centres[i];
      const fraction = gap > 0 ? (readingLine - centres[i]) / gap : 0;
      return { active: fraction < 0.5 ? i : i + 1, progress: (i + fraction) / last };
    }
  }
  return { active: last, progress: 1 };
}
