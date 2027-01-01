import { useCallback, useEffect, useRef, useState } from 'react';

// Speech to text built into the browser. It costs nothing, and the recording never reaches us.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const maker = (): (new () => Recognition) | undefined => {
  const here = window as unknown as Record<string, new () => Recognition>;
  return here.SpeechRecognition || here.webkitSpeechRecognition;
};

export type SpeechProblem = 'blocked' | 'nothing' | 'failed';

/** Hands over everything heard since the last start, again each time there's more. */
export function useSpeech(lang: string, onWords: (words: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const live = useRef<Recognition | null>(null);
  const hear = useRef(onWords);
  hear.current = onWords;

  const stop = useCallback(() => live.current?.stop(), []);
  const start = useCallback(() => {
    const Maker = maker();
    if (!Maker || live.current) return;
    const recognition = new Maker();
    recognition.lang = lang;
    // Chrome on Android repeats itself when it keeps listening, so there it takes one sentence per tap
    recognition.continuous = !/android/i.test(navigator.userAgent);
    recognition.interimResults = true;
    recognition.onresult = (event) => hear.current(Array.from(event.results).map((result) => result[0].transcript.trim()).filter(Boolean).join('. '));
    recognition.onerror = ({ error }) => {
      if (error === 'aborted') return;
      setProblem(error === 'not-allowed' || error === 'service-not-allowed' ? 'blocked' : error === 'no-speech' ? 'nothing' : 'failed');
    };
    recognition.onend = () => {
      live.current = null;
      setListening(false);
    };
    setProblem(null);
    try {
      recognition.start();
      live.current = recognition;
      setListening(true);
    } catch {
      setProblem('failed');
    }
  }, [lang]);

  useEffect(() => () => live.current?.abort(), []);

  return { supported: !!maker(), listening, problem, start, stop };
}
