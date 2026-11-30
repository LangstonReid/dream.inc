import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const GUIDANCE_ATTRIBUTE = 'data-demo-walkthrough-active';
export const messagesGuidanceActive = () => typeof document !== 'undefined' && document.documentElement.hasAttribute(GUIDANCE_ATTRIBUTE);
const observeGuidance = (notify: () => void) => {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [GUIDANCE_ATTRIBUTE] });
  return () => observer.disconnect();
};
export const useMessagesGuidance = () => useSyncExternalStore(observeGuidance, messagesGuidanceActive, () => false);

export type InboxDrafts = Map<string, string>;
export interface InboxRouteContext { defaultId?: string; loading?: boolean }

export function useDesktopInbox() {
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const query = matchMedia('(min-width: 1024px)');
    const change = () => setDesktop(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return desktop;
}

/** Reading requires two continuous seconds of visible, focused thread time. */
export function useFocusedRead(key: string | undefined, enabled: boolean, read: () => unknown, revision?: unknown) {
  const guided = useMessagesGuidance();
  const eligible = useRef(false), latestRead = useRef(read);
  latestRead.current = read;
  useEffect(() => {
    eligible.current = false;
    if (!key || !enabled || guided) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { clearTimeout(timer); eligible.current = false; };
    const schedule = () => {
      clear();
      if (document.visibilityState === 'visible' && document.hasFocus()) timer = setTimeout(() => {
        if (messagesGuidanceActive()) return;
        eligible.current = true;
        void latestRead.current();
      }, 2000);
    };
    schedule();
    window.addEventListener('focus', schedule);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clear();
      window.removeEventListener('focus', schedule);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [key, enabled, guided]);
  useEffect(() => {
    if (!guided && !messagesGuidanceActive() && eligible.current && enabled && document.visibilityState === 'visible' && document.hasFocus()) void read();
  }, [revision, read, enabled, guided]);
}

export function defaultInboxThread<T extends { id: string; unread?: boolean | number }>(threads: T[], date: (thread: T) => string | undefined) {
  const sorted = [...threads].sort((a, b) => (Date.parse(date(b) ?? '') || 0) - (Date.parse(date(a) ?? '') || 0));
  return (sorted.find(t => !!t.unread) ?? sorted[0])?.id;
}
