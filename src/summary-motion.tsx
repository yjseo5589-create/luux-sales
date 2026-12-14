import { useLayoutEffect, useRef } from 'react';

// Keep the accessible value stable while the visible digits settle.
export function NumberRoll({ value }: { value: number }) {
  const display = useRef<HTMLElement>(null);
  const previous = useRef(0);
  useLayoutEffect(() => {
    const node = display.current!;
    const from = previous.current;
    previous.current = value;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    if (from === value || preference.matches) {
      node.textContent = String(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    function draw(now: number) {
      const t = preference.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 600));
      node.textContent = String(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <bdi ref={display} aria-hidden="true">
      {value}
    </bdi>
  );
}
