import type { DreamEvent } from '@/data/types';

export const DEFAULT_HEADLINE = 'Tell us what you want. Tell us what you can offer. We connect you with the right people in this room.';
export const DEFAULT_BULLETS = [
  'You get matched with people who can actually help with what you\u2019re working toward',
  'You get introduced to people you can help, which is how you build real relationships here',
  'Your matches keep coming after the event ends, not just tonight',
];
export const DEFAULT_GIVES_INTRO =
  'This community works because everyone brings something. You can\u2019t only take. Share your background and we\u2019ll figure out what you can give to the people around you. That\u2019s what gets your dreams matched.';

export function welcomeCopy(ev: DreamEvent) {
  const bullets = DEFAULT_BULLETS.map((b, i) => ev.welcomeBullets?.[i]?.trim() || b);
  return {
    headline: ev.welcomeHeadline?.trim() || DEFAULT_HEADLINE,
    bullets,
    givesIntro: ev.givesIntro?.trim() || DEFAULT_GIVES_INTRO,
  };
}
