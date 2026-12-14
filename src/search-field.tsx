import {useLayoutEffect, useRef, useState, type RefObject} from 'react';
import {ChevronLeft, Search, X} from 'lucide-react';

const hints: Record<string, string> = {
  customers: '회사명, 이름, 연락처 검색',
  deals: '프로젝트, 거래처, 담당자 검색',
  meetings: '미팅, 거래처, 담당자 검색',
  resources: '자료명, 용도 검색',
  activity: '회사명, 담당자, 내용 검색',
};

export function hasPageSearch(page: string) {
  return Object.hasOwn(hints, page);
}

interface SearchFieldProps {
  inputRef: RefObject<HTMLInputElement | null>;
  page: string;
  value: string;
  onChange: (query: string) => void;
}

export function SearchField({inputRef, page, value, onChange}: SearchFieldProps) {
  const [searching, setSearching] = useState(false);
  const hint = hints[page] ?? '검색';

  const before = useRef<{node: HTMLElement; top: number}[]>([]);

  // Measure only on entry and exit. Moving the existing field keeps Korean IME input intact.
  function changeMode(active: boolean) {
    if (active === searching) return;
    const input = inputRef.current;
    if (input && matchMedia('(max-width: 760px)').matches) {
      const content = input.closest('.content');
      const line = input.closest<HTMLElement>('.search-line');
      const list = content?.querySelector<HTMLElement>('.directory, .activity-section');
      if (line && list && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        before.current = [
          {node: line, top: line.getBoundingClientRect().top},
          {node: list, top: list.getBoundingClientRect().top},
        ];
      }
      window.scrollTo(0, 0);
    }
    setSearching(active);
  }

  useLayoutEffect(() => {
    const animations: Animation[] = [];
    for (const {node, top} of before.current) {
      const dy = top - node.getBoundingClientRect().top;
      if (!node.animate || Math.abs(dy) < 1 || Math.abs(dy) > 320) continue;
      const isField = node.classList.contains('search-line');
      const elevation = isField ? {zIndex: '24'} : {};
      animations.push(node.animate(
        [{transform: 'translateY(' + dy + 'px)', ...elevation}, {transform: 'none', ...elevation}],
        {duration: 245, easing: 'cubic-bezier(.2,.76,.25,1)'},
      ));
      // Let the field pass the header before restoring its controls.
      if (!searching && isField) {
        const returning = node.closest('.app')?.querySelectorAll<HTMLElement>(
          '.sidebar > :not(nav,dialog), .page-heading > :not(.search-line)',
        );
        returning?.forEach(control => animations.push(control.animate(
          [{opacity: 0, translate: '0 -5px'}, {opacity: 1, translate: '0 0'}],
          {delay: 115, duration: 155, easing: 'ease-out', fill: 'backwards'},
        )));
      }
    }
    before.current = [];
    return () => animations.forEach(animation => animation.cancel());
  }, [searching]);

  function closeSearch() {
    inputRef.current?.blur();
    changeMode(false);
    onChange('');
  }

  return (
    <div className="search-line" role="search" aria-label={hint} data-searching={searching || undefined}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
        } else if (event.key === 'Enter' && event.target === inputRef.current) {
          event.preventDefault();
          inputRef.current?.blur();
        }
      }}>
      <button type="button" className="search-back" aria-label="검색 닫기" onClick={closeSearch}>
        <ChevronLeft size={29} strokeWidth={1.95} aria-hidden="true"/>
      </button>
      <div className="searchbox" onClick={event => {
        if (event.target === event.currentTarget) inputRef.current?.focus();
      }}>
        <Search size={18} strokeWidth={2.2} aria-hidden="true"/>
        <input ref={inputRef} type="search" enterKeyHint="search" aria-label="검색"
          placeholder={hint} value={value} autoComplete="off" autoCapitalize="none" spellCheck={false}
          onFocus={() => changeMode(true)}
          onChange={event => onChange(event.target.value)}/>
        {value && <button type="button" className="search-clear" aria-label="검색 지우기"
          onPointerDown={event => event.preventDefault()}
          onClick={() => {onChange(''); inputRef.current?.focus()}}>
          <X size={13} strokeWidth={2.65} aria-hidden="true"/>
        </button>}
      </div>
    </div>
  );
}
