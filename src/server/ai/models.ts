// User-selected snapshots, verified against official model documentation.
// Both text snapshots retire 2026-12-11; replace before that date.
// https://developers.openai.com/api/docs/models/gpt-5-mini
// https://developers.openai.com/api/docs/models/gpt-5-nano
export const SCORING_MODEL='gpt-5-mini-2025-08-07';
export const LABEL_MODEL='gpt-5-mini-2025-08-07';
export const EMBEDDING_MODEL='text-embedding-3-small';
export const OPENAI_EMBEDDING_SPACE='openai-te3s-1536';
// USD per million tokens; no arbitrary overrides that could evade budgets.
export const MODEL_PRICES={
  [SCORING_MODEL]:{input:.25,output:2},
  'gpt-5-nano-2025-08-07':{input:.05,output:.4},
  [EMBEDDING_MODEL]:{input:.02,output:0},
} as const;
