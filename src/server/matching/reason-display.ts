export const DISPLAY_REASON_WORDS=12;
// Full model reasons belong in match_scores, not public matching projections.
// The ellipsis is attached to the last word, so display remains <=12 words.
export function displayReason(value:string|null|undefined):string {
  const words=(value??'').trim().split(/\s+/).filter(Boolean);
  return words.length>DISPLAY_REASON_WORDS?`${words.slice(0,DISPLAY_REASON_WORDS).join(' ')}…`:words.join(' ');
}
