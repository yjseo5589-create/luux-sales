import {useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {moveTaskToDay, reorderTasks, taskDay, type TaskRecord} from './tasks';

type Target = {id: string; day: string; after: boolean};
type Preview = {id: string; rows: TaskRecord[]; day: string};

export function taskMove(rows: TaskRecord[], id: string, target: Target) {
  const source = rows.find(t => t.id === id);
  if (!source) return [];
  return target.day && target.day !== taskDay(source)
    ? moveTaskToDay(rows, id, target.day, target.id, target.after)
    : reorderTasks(rows, id, target.id, target.after);
}

// Keep the dragged row under the pointer even when React moves it to a new day.
function follow(root: HTMLElement, top: number) {
  const row = root.querySelector<HTMLElement>('.task-dragging');
  if (!row) return;
  const offset = parseFloat(row.style.getPropertyValue('--lift-y')) || 0;
  const slot = row.getBoundingClientRect().top - offset;
  row.style.setProperty('--lift-y', top - slot + 'px');
  return {top: slot, bottom: slot + row.offsetHeight};
}

export function useTaskDrag(rows: TaskRecord[], save: (changes: TaskRecord[], crossDay: boolean) => Promise<void>) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const session = useRef<{cancel: () => void; place: () => void} | null>(null);
  useLayoutEffect(() => { session.current?.place(); });
  useLayoutEffect(() => () => session.current?.cancel(), [rows]);

  function start(event: ReactPointerEvent<HTMLButtonElement>, task: TaskRecord) {
    if (session.current || preview || event.button !== 0 || !event.isPrimary) return;
    const root = event.currentTarget.closest<HTMLElement>('.tasks-section')!;
    const origin = event.currentTarget.closest<HTMLElement>('.task-row')!.getBoundingClientRect();
    const {pointerId, clientY: startY, clientX: startX} = event;
    const controller = new AbortController();
    const options = {signal: controller.signal};
    const day = taskDay(task);
    let x = startX, y = startY, active = false, frame = 0;
    let target: Target | null = null;
    let changes: TaskRecord[] = [];
    const place = () => follow(root, origin.top + y - startY);

    function project(next: Target | null) {
      if (next?.id === target?.id && next?.day === target?.day && next?.after === target?.after) return;
      target = next;
      changes = next ? taskMove(rows, task.id, next) : [];
      const byId = new Map(changes.map(t => [t.id, t]));
      setPreview({id: task.id, day: next?.day || day, rows: changes.length ? rows.map(t => byId.get(t.id) ?? t) : rows});
    }

    function update() {
      const slot = place();
      const hit = document.elementFromPoint(x, y);
      const area = hit?.closest<HTMLElement>('[data-task-day]');
      const destination = area?.dataset.taskDay;
      if (!area || destination === undefined) return project(null);
      // The lifted row is transparent to hit testing. Its moving neighbours
      // must not cause it to swap back while the pointer rests in its slot.
      if (slot && y >= slot.top && y <= slot.bottom) return;
      // A closed group would hide the lifted row when it changes parent.
      if (area instanceof HTMLDetailsElement && !area.open) area.open = true;
      const peer = hit?.closest<HTMLElement>('[data-task-id]');
      if (peer && peer.classList.contains('task-done') === !!task.done) {
        const rect = peer.getBoundingClientRect();
        const after = y >= rect.top + rect.height / 2;
        if (slot && (y > slot.bottom) !== after) return;
        project({id: peer.dataset.taskId!, day: destination, after});
      } else if (destination && destination !== day) {
        project({id: '', day: destination, after: false});
      } else if (target && target.day !== day) {
        project(null);
      }
    }

    function tick() {
      frame = 0;
      const edge = Math.min(112, innerHeight / 4);
      const speed = Math.max(-14, Math.min(14, (Math.min(0, y - edge) + Math.max(0, y - innerHeight + edge)) / 4));
      const before = scrollY;
      if (speed) window.scrollBy({top: speed, behavior: 'instant'});
      update();
      if (scrollY !== before) frame = requestAnimationFrame(tick);
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      x = e.clientX; y = e.clientY;
      if (!active) {
        if (Math.hypot(x - startX, y - startY) < 6) return;
        active = true;
        setPreview({id: task.id, day, rows});
      }
      if (!frame) frame = requestAnimationFrame(tick);
    }
    function finish(commit: boolean) {
      if (controller.signal.aborted) return;
      controller.abort();
      cancelAnimationFrame(frame);
      session.current = null;
      if (root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId);
      if (!active) return;
      if (commit && changes.length && target) {
        // Keep the projected order while the existing save/undo flow commits.
        setPreview(p => p && {...p, id: ''});
        void save(changes, target.day !== day).finally(() => setPreview(null));
      } else setPreview(null);
    }
    const cancel = () => finish(false);
    session.current = {place, cancel};
    root.setPointerCapture(pointerId);
    root.addEventListener('pointermove', move, options);
    root.addEventListener('pointerup', e => {
      if (e.pointerId !== pointerId) return;
      if (active) { x = e.clientX; y = e.clientY; update(); }
      finish(true);
    }, options);
    root.addEventListener('lostpointercapture', e => { if (e.pointerId === pointerId) cancel(); }, options);
    root.addEventListener('pointercancel', e => { if (e.pointerId === pointerId) cancel(); }, options);
    window.addEventListener('blur', cancel, options);
    window.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); }, options);
  }
  return {start, preview};
}
