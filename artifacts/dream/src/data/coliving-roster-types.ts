export type ResidentTopic = 'friends' | 'career' | 'language' | 'settling' | 'food' | 'outdoors' | 'creative' | 'projects' | 'weekends' | 'travel';
export interface ResidentSeed {
  name: string; house: string; age: number; bio: string; ambassador?: boolean;
  dreams: [ResidentTopic, string][];
  gives: [ResidentTopic, string][];
}
export const residentTopics: Record<ResidentTopic, string> = {
  friends: 'Friends and belonging', career: 'Career introductions', language: 'Language exchange',
  settling: 'Settling into Brussels', food: 'Food and local tips', outdoors: 'Running and climbing',
  creative: 'Creative skills', projects: 'Freelance and new projects', weekends: 'Weekend plans', travel: 'Alumni and travel',
};
