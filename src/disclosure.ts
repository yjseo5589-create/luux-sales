import type { MouseEvent } from 'react';

const ease = 'cubic-bezier(.22,.72,.18,1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const folds = new WeakMap<HTMLDetailsElement, Animation>();

// Keep native summary keyboard handling. A second click reverses from the visible height.
export function toggleDisclosure(event: MouseEvent<HTMLElement>) {
  const group = event.currentTarget.parentElement as HTMLDetailsElement;
  const list = event.currentTarget.nextElementSibling as HTMLElement;
  if (reduced() || !list.animate) return;
  event.preventDefault();
  const opening = !group.open || group.hasAttribute('data-closing');
  const height = group.open ? list.getBoundingClientRect().height : 0;
  const opacity = group.open ? getComputedStyle(list).opacity : '0';
  folds.get(group)?.cancel();
  group.open = true;
  group.toggleAttribute('data-closing', !opening);
  const end = opening ? list.scrollHeight : 0;
  const fold = list.animate(
    [{height: height + 'px', opacity, overflow: 'clip'},
     {height: end + 'px', opacity: opening ? 1 : 0, overflow: 'clip'}],
    {duration: Math.min(310, 170 + Math.abs(end-height) * .32), easing: ease}
  );
  folds.set(group, fold);
  fold.onfinish = () => {
    if (folds.get(group) !== fold) return;
    group.open = opening;
    group.removeAttribute('data-closing');
    folds.delete(group);
  };
}
