import {
  LayoutDashboard, House,
  Building2,
  BriefcaseBusiness,
  ListChecks,
  CalendarDays,
  FolderOpen, Newspaper,
} from 'lucide-react';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { menuItems, moveMenu, NAVIGATION_KEY, normalizeMenuOrder } from './navigation-order';
const icons = {
  customers: Building2,
  deals: BriefcaseBusiness,
  tasks: ListChecks,
  meetings: CalendarDays,
  resources: FolderOpen,
  newsroom: Newspaper,
};
const shortNames = {
  customers: '거래처',
  deals: '프로젝트',
  tasks: '업무',
  meetings: '미팅',
  resources: '자료실',
  newsroom: '뉴스룸',
};
const mobileQuery = '(max-width: 960px)';
type Props = { page: string; onNavigate: (id: string) => void };
type Drag = { id: string; startX: number; startY: number; active: boolean; target: string; after: boolean };
const loadOrder = () => {
  try {
    return normalizeMenuOrder(JSON.parse(localStorage.getItem(NAVIGATION_KEY) || 'null'));
  } catch {
    return normalizeMenuOrder(null);
  }
};
export default function Navigation({ page, onNavigate }: Props) {
  const [order, setOrder] = useState(loadOrder),
    [dragging, setDragging] = useState(''),
    [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null),
    [announcement, setAnnouncement] = useState('');
  const [mobile, setMobile] = useState(() => matchMedia(mobileQuery).matches);
  const pan = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const nav = useRef<HTMLElement>(null),
    drag = useRef<Drag | null>(null),
    ignoreClickUntil = useRef(0);
  useEffect(() => {
    const listener = (event: StorageEvent) => {
      if (event.key === NAVIGATION_KEY) setOrder(loadOrder());
    };
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  }, []);
  useLayoutEffect(() => {
    const media = matchMedia(mobileQuery);
    const change = () => setMobile(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useLayoutEffect(() => {
    const bar = nav.current;
    if (!bar || !mobile) return;
    const reveal = () => {
      const active = bar.querySelector<HTMLButtonElement>('.active');
      if (!active) return;
      // Keep the selected item visible without scrolling the page or resetting a swipe.
      const item = active.getBoundingClientRect();
      const frame = bar.getBoundingClientRect();
      const inset = bar.clientLeft + parseFloat(getComputedStyle(bar).paddingLeft);
      if (item.left < frame.left + inset - 1)
        bar.scrollTo({ left: bar.scrollLeft + item.left - frame.left - inset, behavior: 'instant' });
      else if (item.right > frame.right - inset + 1)
        bar.scrollTo({ left: bar.scrollLeft + item.right - frame.right + inset, behavior: 'instant' });
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [mobile, page, order]);

  // Touch uses native momentum and scroll snapping. Support mouse drags in narrow windows too.
  function panStart(event: PointerEvent<HTMLElement>) {
    if (!mobile || !event.isPrimary || event.button !== 0) return;
    ignoreClickUntil.current = 0;
    if (event.pointerType === 'mouse') {
      pan.current = { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
    }
  }
  function panMove(event: PointerEvent<HTMLElement>) {
    const state = pan.current;
    if (!state || event.pointerType !== 'mouse' || !(event.buttons & 1)) return;
    const dx = event.clientX - state.x;
    if (!state.moved) {
      if (Math.abs(dx) < 6) return;
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.panning = '';
    }
    event.currentTarget.scrollLeft = state.left - dx;
  }
  function panEnd(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || !pan.current) return;
    if (pan.current.moved) {
      delete event.currentTarget.dataset.panning;
      ignoreClickUntil.current = Date.now() + 300;
    }
    pan.current = null;
  }

  function persist(next: string[], id: string) {
    if (next.join() === order.join()) return;
    setOrder(next);
    const label = menuItems.find((item) => item.id === id)?.label || '';
    try {
      localStorage.setItem(NAVIGATION_KEY, JSON.stringify(next));
      setAnnouncement(`${label}, ${next.indexOf(id) + 2}번째 메뉴로 이동했습니다.`);
    } catch {
      setAnnouncement('메뉴 순서를 저장하지 못했습니다.');
    }
  }
  function start(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (mobile || event.button !== 0 || event.isPrimary === false) return;
    drag.current = {
      id,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      target: '',
      after: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current) return;
    if (!current.active && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 6)
      return;
    current.active = true;
    setDragging(current.id);
    event.preventDefault();
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>('[data-nav-id]');
    if (!target || !nav.current?.contains(target) || target.dataset.navId === current.id) {
      current.target = '';
      setDrop(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    current.target = target.dataset.navId!;
    current.after =
      getComputedStyle(nav.current).flexDirection === 'column'
        ? event.clientY >= rect.top + rect.height / 2
        : event.clientX >= rect.left + rect.width / 2;
    setDrop({ id: current.target, after: current.after });
  }
  function end(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setDragging('');
    setDrop(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (current.active) {
      ignoreClickUntil.current = Date.now() + 300;
      if (!cancel && current.target)
        persist(moveMenu(order, current.id, current.target, current.after), current.id);
    }
  }
  const activeIndex = page === 'dashboard' || page === 'activity' ? 0 : order.indexOf(page) + 1;
  return (
    <nav
      style={{ '--active-index': activeIndex, '--nav-count': order.length + 1 } as CSSProperties}
      ref={nav}
      aria-label="주 메뉴"
      aria-describedby={mobile ? 'navigation-reorder-help' : undefined}
      onPointerDown={panStart}
      onPointerMove={panMove}
      onPointerUp={panEnd}
      onPointerCancel={panEnd}
      onLostPointerCapture={panEnd}
      onClickCapture={(event) => {
        if (mobile && event.detail && Date.now() < ignoreClickUntil.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      className={dragging ? 'navigation-dragging' : ''}
    >
      <button
        className={activeIndex === 0 ? 'nav active' : 'nav'}
        aria-label="대시보드"
        aria-current={page === 'dashboard' ? 'page' : undefined}
        onClick={() => onNavigate('dashboard')}
      >
        <LayoutDashboard className="full-label" aria-hidden="true" />
        <House className="short-label" aria-hidden="true" />
        <span className="full-label">대시보드</span>
        <span className="short-label">홈</span>
      </button>
      {order.map((id) => {
        const item = menuItems.find((item) => item.id === id)!;
        const Icon = icons[item.id];
        return (
          <button
            key={id}
            data-nav-id={id}
            aria-label={item.label}
            className={
              'nav nav-reorder' +
              (page === id ? ' active' : '') +
              (dragging === id ? ' nav-dragging' : '') +
              (drop?.id === id ? (drop.after ? ' nav-drop-after' : ' nav-drop-before') : '')
            }
            aria-current={page === id ? 'page' : undefined}
            aria-describedby={mobile ? undefined : 'navigation-reorder-help'}
            title={mobile ? undefined : '드래그하여 순서 변경'}
            onPointerDown={(event) => start(event, id)}
            onPointerMove={move}
            onPointerUp={(event) => end(event)}
            onPointerCancel={(event) => end(event, true)}
            onLostPointerCapture={() => {
              if (drag.current) {
                drag.current = null;
                setDragging('');
                setDrop(null);
              }
            }}
            onClick={(event) => {
              if (!mobile && Date.now() < ignoreClickUntil.current) {
                event.preventDefault();
                return;
              }
              onNavigate(id);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && drag.current) {
                drag.current = null;
                setDragging('');
                setDrop(null);
                ignoreClickUntil.current = Date.now() + 300;
                return;
              }
              if (!event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
                return;
              event.preventDefault();
              const index = order.indexOf(id),
                delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1,
                target = order[index + delta];
              if (target) persist(moveMenu(order, id, target, delta > 0), id);
            }}
          >
            <Icon aria-hidden="true" />
            <span className="full-label">{item.label}</span>
            <span className="short-label">{shortNames[item.id]}</span>
          </button>
        );
      })}
      <span className="sr-only" id="navigation-reorder-help">
        {mobile ? '좌우로 밀어 다른 메뉴를 볼 수 있습니다.' : '메뉴를 드래그해 순서를 바꿀 수 있습니다.'}
        키보드는 Alt와 방향키를 함께 눌러 순서를 바꿀 수 있습니다. 대시보드는 고정입니다.
      </span>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </nav>
  );
}
