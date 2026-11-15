import { createClient } from '@supabase/supabase-js';

// Only the public project URL and publishable key may enter the browser bundle.
export const liveEnabled = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
export const supabase = liveEnabled
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : null;
export const requireSupabase = () => {
  if (!supabase) throw new Error('Live data storage is not configured.');
  return supabase;
};
