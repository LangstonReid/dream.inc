import type { Topic } from './types';

const STOP = new Set(
  'about after again also because been before being both could does doing done each even from have here into just know like make more most much need next only other over really right some still such than that their them then there these they thing think this those through very want what when where which while with would your yours someone something people anyone thing things help helps get getting first time year years month months week weeks good great real able work working'.split(' '),
);

const TOPIC_WORDS: Record<Exclude<Topic, 'general'>, string[]> = {
  customers: ['customer', 'client', 'buyer', 'sales', 'sell', 'selling', 'paying', 'pilot', 'demand', 'users', 'user'],
  funding: ['raise', 'raising', 'fund', 'funding', 'investor', 'investors', 'seed', 'capital', 'grant', 'foundation', 'money', 'financing', 'lender'],
  hiring: ['hire', 'hiring', 'engineer', 'engineers', 'recruit', 'team', 'designer'],
  career: ['role', 'career', 'interview', 'offer', 'switch', 'switching', 'leaving', 'manager'],
  mentorship: ['mentor', 'advice', 'honest', 'decide', 'clarity', 'direction', 'coach'],
  press: ['press', 'reporter', 'editor', 'story', 'book', 'agent', 'festival', 'newsletter', 'media'],
  partnerships: ['partner', 'partnership', 'enterprise', 'chain', 'department', 'district', 'school'],
  product: ['product', 'app', 'build', 'ship', 'version', 'returns', 'prototype', 'code'],
  skills: ['learn', 'learning', 'skill', 'skills', 'technical', 'review'],
  network: ['network', 'intro', 'introduce', 'introduction', 'meet', 'peers', 'cofounder', 'collaborator'],
  retail: ['retail', 'retailer', 'stocked', 'grocery', 'shelf', 'store'],
  distribution: ['distribution', 'referral', 'reach', 'restaurant', 'audience', 'channel'],
  manufacturing: ['manufacturer', 'manufacturing', 'production', 'modular', 'prefab', 'factory'],
  community: ['community', 'club', 'clubs', 'local', 'town', 'season'],
  pricing: ['pricing', 'price', 'freemium', 'margin', 'margins', 'rates'],
  'real-estate': ['lease', 'housing', 'space', 'building', 'property'],
};

export function stem(w: string): string {
  return w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w;
}

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []).map((w) => stem(w.replace(/'s$/, ''))).filter((w) => !STOP.has(w));
}

export function topicsOf(text: string): Topic[] {
  const lower = ` ${text.toLowerCase()} `;
  const found: Topic[] = [];
  for (const [topic, words] of Object.entries(TOPIC_WORDS) as [Exclude<Topic, 'general'>, string[]][]) {
    if (words.some((w) => new RegExp(`[^a-z]${w}[^a-z]`).test(lower))) found.push(topic);
  }
  return found;
}

export function topicOf(text: string): Topic {
  return topicsOf(text)[0] ?? 'general';
}

/** Trim to a readable clause, without inventing words. */
export function clip(text: string, maxWords = 12): string {
  const t = text.trim().replace(/\s+/g, ' ').replace(/^(i'm|i am|im)\s+(trying|hoping|looking)\s+to\s+/i, '').replace(/^i\s+(want|need)\s+to\s+/i, '').replace(/[.!?]+$/, '');
  const words = t.split(' ');
  const out = words.length > maxWords ? words.slice(0, maxWords).join(' ') : t;
  return out.replace(/[,;:]$/, '');
}

export function lowerFirst(s: string): string {
  return s ? s[0].toLowerCase() + s.slice(1) : s;
}

export function upperFirst(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function sentence(s: string): string {
  const t = upperFirst(s.trim());
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

let n = 0;
export function uid(prefix = 'id'): string {
  n += 1;
  return `${prefix}-${Date.now().toString(36)}-${n.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

export function hashKey(parts: unknown): string {
  const s = JSON.stringify(parts);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
