// Short Gives are usually third-person summaries. Only conjugate recognised
// verbs; keep arbitrary offers as quotations rather than guessing their grammar.
const verbs = 'help run write plan make source edit own work lend develop sit hire farm test sell lead teach coach review introduce arrange know offer share build support mentor advise design organise organize connect'.split(' ');
const thirdPerson = new Map(verbs.map(verb => [
  /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ies` : /(?:s|sh|ch|x|z|o)$/.test(verb) ? `${verb}es` : `${verb}s`, verb,
]));
thirdPerson.set('has', 'have'); thirdPerson.set('does', 'do'); thirdPerson.set('is', 'are');
const unchanged = new Set([...verbs, 'can', 'could', 'will', 'would', 'have', 'do', 'are',
  'ran', 'spent', 'built', 'sold', 'owned', 'cut', 'programmed', 'spun', 'took', 'got', 'moved', 'grew', 'led', 'worked']);

export function openingLine(firstName: string, giveShort: string, dreamShort: string): string {
  const original = giveShort.trim().replace(/[.!?]+$/, '');
  if (!original) return `Hi ${firstName}. We were introduced through our community, and I'm ${dreamShort}. Would you have 20 minutes this week?`;
  const firstPerson = /^I(?:\b|['’])/i.test(original);
  let give = original.replace(/^I['’]m\s+/i, 'are ').replace(/^I['’]ve\s+/i, 'have ')
    .replace(/^(?:I|you)\s+/i, '').replace(/^am\s+/i, 'are ');
  const first = give.match(/^\S+/)?.[0].toLowerCase() ?? '';
  const recognised = thirdPerson.has(first) || unchanged.has(first);
  if (recognised && !/\b(?:who|that|which)\b/i.test(give)) {
    give = give.replace(/^\S+/, thirdPerson.get(first) ?? first)
      .replace(/\b(and|or)\s+(\w+)\b/gi, (whole, join: string, verb: string) => thirdPerson.has(verb.toLowerCase()) ? `${join} ${thirdPerson.get(verb.toLowerCase())}` : whole)
      .replace(/\b(your|you|my|mine|me)\b/gi, word => ({
        your: 'my', you: 'me', ...(firstPerson ? { my: 'your', mine: 'yours', me: 'you' } : {}),
      })[word.toLowerCase()] ?? word);
    return `Hi ${firstName}. We were matched because you ${give}, and I'm ${dreamShort}. Would you have 20 minutes this week?`;
  }
  return `Hi ${firstName}. Your offer caught my eye: “${original}”. I'm ${dreamShort}. Would you have 20 minutes this week?`;
}
