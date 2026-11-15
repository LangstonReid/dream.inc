import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal typing for the browser Web Speech API (not in lib.dom for all targets).
interface SpeechResultEvent { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechSupported = () => ctor() !== null;

let activeStop: (() => void) | null = null;

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. You can type instead, or allow the mic in your browser settings.',
  'service-not-allowed': 'Voice input is turned off in this browser. You can type instead.',
  'no-speech': 'We did not hear anything. Tap the mic and try again.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice input needs a connection in this browser. You can type instead.',
};

export function useSpeech(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;
  const mounted = useRef(true);

  const stop = useCallback(() => {
    try {
      rec.current?.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  const start = useCallback(() => {
    const C = ctor();
    if (!C) return;
    activeStop?.();
    setError(null);
    try {
      const r = new C();
      r.lang = navigator.language || 'en-US';
      r.continuous = true;
      r.interimResults = false;
      r.onresult = (e) => {
        let text = '';
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript;
        if (text.trim() && mounted.current) cb.current(text.trim());
      };
      r.onerror = (e) => {
        if (mounted.current && e.error !== 'aborted') setError(ERRORS[e.error] ?? 'Voice input stopped. You can keep typing.');
      };
      r.onend = () => {
        if (rec.current === r) rec.current = null;
        if (activeStop === localStop) activeStop = null;
        if (mounted.current) setListening(false);
      };
      const localStop = () => {
        try {
          r.stop();
        } catch {
          /* ignore */
        }
      };
      rec.current = r;
      activeStop = localStop;
      r.start();
      setListening(true);
    } catch {
      setError('Voice input could not start. You can type instead.');
      setListening(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      try {
        rec.current?.abort();
      } catch {
        /* ignore */
      }
      rec.current = null;
    };
  }, []);

  return { listening, error, start, stop, supported: speechSupported() };
}
