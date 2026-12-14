import { useEffect } from 'react';

// A phone keyboard can shrink the visual viewport without resizing the layout viewport.
export function useMobileViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const compact = window.matchMedia('(max-width: 960px)');
    const root = document.documentElement;
    let frame = 0;
    let reveal = false;

    function reset() {
      root.removeAttribute('data-keyboard');
      root.style.removeProperty('--visible-height');
      root.style.removeProperty('--visible-top');
    }

    function update() {
      frame = 0;
      const field = document.activeElement;
      const shouldReveal = reveal;
      reveal = false;
      if (!compact.matches || !viewport || viewport.scale > 1.02) {
        reset();
        return;
      }
      const keyboard = root.clientHeight - viewport.height > 100;
      if (keyboard) {
        root.setAttribute('data-keyboard', '');
        root.style.setProperty('--visible-height', viewport.height + 'px');
        root.style.setProperty('--visible-top', viewport.offsetTop + 'px');
      } else if (root.hasAttribute('data-keyboard')) reset();

      if (!shouldReveal || !(field instanceof HTMLElement) || !field.matches('input,select,textarea')) return;
      const scroller = field.closest<HTMLElement>('.modal-fields');
      const rect = field.getBoundingClientRect();
      if (scroller) {
        const bounds = scroller.getBoundingClientRect();
        if (rect.bottom > bounds.bottom || rect.top < bounds.top) {
          scroller.scrollTop += rect.top - bounds.top - Math.max(0, (bounds.height - rect.height) / 2);
        }
      } else if (keyboard && field.closest('.tasks-section')) {
        const editor = field.closest('.task-inline-form,.task-entry')?.getBoundingClientRect() ?? rect;
        if (editor.bottom > viewport.offsetTop + viewport.height || rect.top < viewport.offsetTop) {
          window.scrollBy(0, editor.top - viewport.offsetTop - Math.max(0, (viewport.height - editor.height) / 2));
        }
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    function revealField() {
      reveal = true;
      schedule();
    }
    revealField();
    viewport.addEventListener('resize', revealField);
    viewport.addEventListener('scroll', schedule);
    document.addEventListener('focusin', revealField);
    compact.addEventListener('change', revealField);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', revealField);
      viewport.removeEventListener('scroll', schedule);
      document.removeEventListener('focusin', revealField);
      compact.removeEventListener('change', revealField);
      reset();
    };
  }, []);
}
