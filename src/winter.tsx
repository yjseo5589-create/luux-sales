import {useEffect, useRef, useState} from 'react';
import {inSeason} from './winter-settings';
import {mountSnow} from './snow';

const motionQuery = '(prefers-reduced-motion: reduce), (forced-colors: active)';

export function useWinter() {
  const [enabled, setEnabled] = useState(() => inSeason());
  const [reduced, setReduced] = useState(() => matchMedia(motionQuery).matches);
  useEffect(() => {
    const query = matchMedia(motionQuery);
    const update = () => {
      setReduced(query.matches);
      setEnabled(inSeason());
    };
    query.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    const timer = window.setInterval(update, 60 * 60 * 1000);
    return () => {
      query.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      clearInterval(timer);
    };
  }, []);
  return {enabled, reduced};
}

// Decorative only. The artwork never takes focus or intercepts a tap.
export function WinterScene({season}: {season: ReturnType<typeof useWinter>}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const {enabled, reduced} = season;
  useEffect(() => {
    if (!enabled || !canvas.current) return;
    return mountSnow(canvas.current, reduced);
  }, [reduced, enabled]);
  if (!enabled) return null;
  return (
    <figure className="winter-scene" aria-hidden="true">
      <canvas className="snowfall" ref={canvas}/>
    </figure>
  );
}
