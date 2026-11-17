export const LABEL_VERSION = 4;
export const SCORER_VERSION = 1;
export const relationalEnabled = () => ['true','1'].includes(process.env.DREAM_RELATIONAL_BACKEND ?? '');
// D remains off until its own checkpoint is explicitly authorized.
export const organizerDigestsEnabled = (env:NodeJS.ProcessEnv=process.env) => env.DREAM_ORGANIZER_DIGESTS_ENABLED==='true';
export const CATEGORIES = ['investors','customers','cofounder','hiring','job','mentor','feedback','learning','intro','advice','help','partners','collab','space_tools','stage','life','impact'] as const;
export const MODALITIES = ['money','intro','conversation','ongoing','work','access','commitment'] as const;

export function matchingMinMembers(env:NodeJS.ProcessEnv=process.env):number {
  const raw=env.MATCHING_MIN_MEMBERS??'20';
  if(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw new Error('MATCHING_MIN_MEMBERS must be a positive integer');
  return Number(raw);
}
export function providerMode(env: NodeJS.ProcessEnv = process.env): 'stub'|'openai' {
  const mode = env.AI_PROVIDER ?? 'stub';
  if (mode !== 'stub' && mode !== 'openai') throw new Error('AI_PROVIDER must be stub or openai');
  if (mode === 'openai' && !env.OPENAI_API_KEY) throw new Error('AI_PROVIDER=openai requires OPENAI_API_KEY at startup');
  return mode;
}
export function databaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Server requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  return {url,key};
}
