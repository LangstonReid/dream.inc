export const DISPLAY_REASON_WORDS=12;
export const INTRODUCTION_REASON_WORDS=22;
// Full model reasons belong in match_scores, not public matching projections.
// The ellipsis is attached to the last word, so display remains <=12 words.
export function displayReason(value:string|null|undefined):string {
  return limitWords(value,DISPLAY_REASON_WORDS);
}
export function displayIntroductionReason(value:string|null|undefined):string {
  return limitWords(value,INTRODUCTION_REASON_WORDS);
}
function limitWords(value:string|null|undefined,limit:number):string {
  const words=(value??'').trim().split(/\s+/).filter(Boolean);
  return words.length>limit?`${words.slice(0,limit).join(' ')}…`:words.join(' ');
}
