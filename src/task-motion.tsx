import { Component, createRef, type ReactNode } from 'react';
import type { TaskRecord } from './tasks';

const ease = 'cubic-bezier(.22,.72,.18,1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
type Props = { className?: string; rows: TaskRecord[]; editing?: string; dragging?: string; children: ReactNode };
type Position = { top: number; done: boolean };
type Snapshot = Map<string, Position> | null;

function positions(root: HTMLElement) {
  const base = root.getBoundingClientRect().top;
  const items = root.querySelectorAll<HTMLElement>('.task-day-group > summary, .task-row');
  return Array.from(items).flatMap(node => {
    const rect = node.getBoundingClientRect();
    if (!rect.height) return [];
    const key = node.dataset.taskId ? 'task-' + node.dataset.taskId : 'day-' + node.parentElement!.dataset.taskDay;
    return [{node, key, top: rect.top - base, done: node.classList.contains('task-done')}];
  });
}

// Measure only on list mutations. React has not moved the old rows yet in this lifecycle.
export class TaskSection extends Component<Props, {}, Snapshot> {
  private root = createRef<HTMLElement>();
  private running = new Set<Animation>();

  getSnapshotBeforeUpdate(prev: Props): Snapshot {
    const {rows, editing} = this.props;
    if (rows === prev.rows && editing === prev.editing && this.props.dragging === prev.dragging) return null;
    const root = this.root.current!;
    if (reduced() || !root.animate) return null;
    return new Map(positions(root).map(({key, top, done}) => [key, {top, done}]));
  }

  private stop() {
    for (const animation of this.running) animation.cancel();
    this.running.clear();
  }

  componentWillUnmount() { this.stop(); }

  componentDidUpdate(prev: Props, _state: {}, before?: Snapshot) {
    if (!before) return;
    this.stop();
    const items = positions(this.root.current!);
    const changed = items.some(item => before.has(item.key) && before.get(item.key)!.done !== item.done);
    const play = (node: HTMLElement, frames: Keyframe[], duration: number, delay = 0) => {
      const animation = node.animate(frames, { duration, delay, easing: ease, fill: 'backwards' });
      this.running.add(animation);
      animation.onfinish = () => this.running.delete(animation);
    };
    for (const {node, key, top, done} of items) {
      if (node.classList.contains('task-dragging')) continue;
      const old = before.get(key);
      if (!old) {
        play(node, [{opacity: 0, transform: 'translateY(-5px)'}, {opacity: 1, transform: 'none'}],
          210, 85);
        continue;
      }
      const toggled = old.done !== done;
      if (toggled) {
        const input = node.querySelector('input');
        if (input) play(input, [{transform: 'scale(.84)'}, {transform: 'scale(1.06)'}, {transform: 'scale(1)'}], 210);
      }
      const dy = old.top - top;
      if (Math.abs(dy) < .5) continue;
      // A long list should never fly across the viewport.
      if (Math.abs(dy) > Math.min(innerHeight * .65, 480)) {
        play(node, [{opacity: .5}, {opacity: 1}], 155);
        continue;
      }
      const raised = toggled ? {zIndex: 2, backgroundColor: 'var(--paper)'} : {};
      play(node, [
        {transform: 'translateY(' + dy + 'px)', ...raised},
        {transform: 'translateY(0)', ...raised}
      ], this.props.dragging || prev.dragging ? 180 : changed ? 345 : 265, changed ? 95 : 0);
    }
  }

  render() {
    return <section className={this.props.className ?? 'tasks-section'} aria-label="업무 목록" ref={this.root}>{this.props.children}</section>;
  }
}
