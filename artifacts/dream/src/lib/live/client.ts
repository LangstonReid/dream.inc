import { createClient } from '@supabase/supabase-js';
import { captureAuthReturn, completeAuthReturn } from './auth-return';
import { demoMode } from '../runtime-mode';

// The application owns callback processing so that provider errors, recovery
// and the intended destination cannot disappear during SDK initialization.
export const incomingAuthReturn = typeof window === 'undefined' || demoMode ? null
  : captureAuthReturn(window.location.href, import.meta.env.BASE_URL, path => window.history.replaceState(window.history.state, '', path));

// Only the public project URL and publishable key may enter the browser bundle.
export const liveEnabled = !demoMode && Boolean(import.meta.env?.VITE_SUPABASE_URL && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
export const supabase = liveEnabled
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {auth:{detectSessionInUrl:false}})
  : null;
export const requireSupabase = () => {
  if (!supabase) throw new Error('Live data storage is not configured.');
  return supabase;
};

let completion: ReturnType<typeof completeAuthReturn> | undefined;
export function finishIncomingAuth() {
  if (completion) return completion;
  const attempt = completeAuthReturn(requireSupabase(), incomingAuthReturn);
  completion = attempt;
  void attempt.catch(() => {
    if (completion === attempt) completion = undefined;
  });
  return attempt;
}
