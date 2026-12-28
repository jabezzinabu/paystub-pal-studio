import { useEffect, useRef, useState } from 'react';

/** Turns true the first time an element is well on screen. */
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      watcher.disconnect();
    }, { threshold: 0.35 });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);

  return [ref, seen] as const;
}
