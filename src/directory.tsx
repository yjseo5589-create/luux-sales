import {customerTypes} from './customer-types';
import { cloneElement, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type HTMLAttributes } from 'react';
import { ChevronDown, ChevronRight, Mail } from 'lucide-react';
import { advertiserName, projectStage, projectStages, type ProjectRecord } from './projects';
import { toggleDisclosure } from './disclosure';

type Person = { id:string; contact:string; position:string; department:string; phone:string; officePhone:string; sharedPhone?:string; email:string };
type ListProps = {
  logs: ProjectRecord[];
  customers: ProjectRecord[];
  query: string;
  filter: string;
  onFilter: (value:string) => void;
  onOpen: (id:string) => void;
  empty: ReactNode;
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The history array is already newest first. A contact with no dated history stays blank.
function useLatest(logs: ProjectRecord[], field: 'customer' | 'deal') {
  return useMemo(() => {
    const dates = new Map<string, string>();
    for (const log of logs) {
      if (log[field] && log.date && !dates.has(log[field])) dates.set(log[field], log.date);
    }
    return dates;
  }, [logs, field]);
}

function LastContact({ date }: { date?: string }) {
  return (
    <span className="last-contact">
      <span className="sr-only">최근 연락 </span>
      {date ? <time dateTime={date}>{date.replaceAll('-', '.')}</time> : <span aria-label="연락 기록 없음">없음</span>}
    </span>
  );
}

// Only animate the visible results. Repeated typing cancels the previous transition.
export function Results({ filter, query, children, className }: {
  filter:string; query:string; children:ReactNode; className:string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const previous = useRef({ filter, query });
  useLayoutEffect(() => {
    const tabs = filter !== previous.current.filter;
    const changed = tabs || query !== previous.current.query;
    previous.current = {filter, query};
    if (!changed || reduced() || !list.current?.animate) return;
    const rows = Array.from(list.current.children).slice(0, 16);
    const animations = rows.map((row, i) => row.animate(
      [{ opacity: tabs ? .24 : .65, transform: 'translateY(' + (tabs ? 5 : 2) + 'px)' },
       { opacity: 1, transform: 'none' }],
      { duration: tabs ? 240 : 135, delay: tabs ? Math.min(6, i) * 14 : 0,
        easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards' }
    ));
    return () => animations.forEach(a => a.cancel());
  }, [filter, query]);
  return <div className={className} ref={list}>{children}</div>;
}

export function ListTabs({filter, onFilter, options, label}: Pick<ListProps,'filter'|'onFilter'> & {
  options: readonly string[]; label: string;
}) {
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const parent = tabs.current!;
    const current = parent.querySelector('button.active') as HTMLButtonElement;
    if (!current) return;
    function align() {
      parent.style.setProperty('--tab-position', current.offsetLeft + 'px');
      parent.style.setProperty('--tab-width', String(current.offsetWidth));
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(parent);
    observer.observe(current);
    return () => observer.disconnect();
  }, [filter]);
  return (
    <div className="tabs inline directory-tabs" ref={tabs} role="group" aria-label={label}>
      {options.map(type => (
        <button key={type} className={type === filter ? 'active' : ''}
          aria-pressed={type === filter} onClick={() => onFilter(type)}>{type}</button>
      ))}
    </div>
  );
}

function Contact({person}: {person: Person}) {
  const missing = <i className="contact-missing" aria-hidden="true">—</i>;
  const role = [person.department, person.position].filter(Boolean).join(' · ');
  return (
    <article className="contact-record">
      <div className="contact-identity">
        <b>{person.contact || '이름 미등록'}</b>
        {role ? <span>{role}</span> : missing}
      </div>
      <div className="contact-numbers">
        {([['phone','휴대전화'],['officePhone','회사 전화']] as const).map(([field, label]) =>
          field==='officePhone' && person.sharedPhone ? (
            <span className="office-lines" key={field}>
              {([['officePhone','직통'],['sharedPhone','공용']] as const).map(([key,title]) => person[key] &&
                <a key={key} className="contact-value-link" href={'tel:'+person[key].replace(/[^+0-9]/g,'')}>
                  <small>{title}</small>{person[key]}
                </a>)}
            </span>
          ) : person[field] ? <a key={field} aria-label={label+' '+person[field]} className="contact-value-link" href={'tel:' + person[field].replace(/[^+0-9]/g,'')}>
            <small>{label}</small>{person[field]}
          </a> : cloneElement(missing, {key: field})
        )}
        {person.email ? <a className="contact-value-link contact-email" href={'mailto:' + person.email}>
          <Mail size={14} aria-hidden="true"/><span className="sr-only">이메일 </span>{person.email}
        </a> : missing}
      </div>
    </article>
  );
}

export function CustomerDirectory({ customers, logs, filter, onFilter, query, onOpen, empty, peopleOf, matched }: ListProps & {
  peopleOf: (customer: ProjectRecord) => Person[];
  matched: (person: Person) => boolean;
}) {
  const dates = useLatest(logs, 'customer');
  return (
    <section className="card directory customers-directory" aria-label="거래처 목록">
      <div className="list-toolbar">
        <ListTabs label="거래처 유형" options={['전체', ...customerTypes]} filter={filter} onFilter={onFilter}/>
        <span className="list-count" aria-live="polite">{customers.length}개사</span>
      </div>
      <div className="company-columns" aria-hidden="true">
        <span>거래처명</span><span>유형</span><span>담당자</span><span>최근 연락</span>
      </div>
      <Results className="company-list" filter={filter} query={query}>
        {customers.map(company => {
          const people = peopleOf(company);
          const hits = people.filter(matched);
          const shown = hits.length ? hits : people;
          const lead = shown[0]?.contact;
          return (
            <details key={company.id + ':' + query} className="company-accordion" open={hits.length > 0}>
              <summary onClick={toggleDisclosure}>
                <b>{company.name}</b>
                <span className="company-type">{company.type || '미등록'}</span>
                <span className="company-lead">
                  <span className="lead-label">담당자 </span>
                  <span className="lead-name">
                    {lead || (shown.length ? '이름 미등록' : '미등록')}
                    {shown.length > 1 && <small> 외 {shown.length - 1}명</small>}
                  </span>
                  <span className="lead-count">
                    {hits.length && hits.length < people.length ? hits.length + '명 일치 / ' : ''}
                    {people.length}명
                  </span>
                </span>
                <LastContact date={dates.get(company.id)} />
                <ChevronRight size={16} aria-hidden="true"/>
              </summary>
              <div className="company-contacts">
                <div className="contacts-inner">
                  <header className="contact-list-toolbar">
                    {shown.length > 0 && <>
                      <small>이름</small>
                      <small className="contact-role-title">부서 · 직책</small>
                      <small>휴대전화</small>
                      <small>회사 전화</small>
                      <small>이메일</small>
                    </>}
                    <button className="compact-action" aria-label={company.name + ' 상세 보기'} onClick={() => onOpen(company.id)}>
                      상세 보기<ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </header>
                  <div className="contact-people">
                    {shown.map(person => <Contact person={person} key={person.id}/>)}
                    {!shown.length && <p className="no-contact">등록된 담당자가 없습니다.</p>}
                  </div>
                  <p className="mobile-contact-date">최근 연락 {dates.get(company.id)?.replaceAll('-', '.') || '없음'}</p>
                </div>
              </div>
            </details>
          );
        })}
        {!customers.length && empty}
      </Results>
    </section>
  );
}

export function ProjectDirectory({ customers, logs, filter, onFilter, query, projects, onOpen, empty }: ListProps & {
  projects: ProjectRecord[];
}) {
  const dates = useLatest(logs, 'deal');
  const year = new Intl.DateTimeFormat('en', {year:'numeric', timeZone:'Asia/Seoul'}).format(new Date());
  const names = new Map(customers.map(company => [company.id, company.name]));
  return (
    <section className="projects-section directory" aria-label="프로젝트 목록">
      <div className="project-toolbar">
        <div className="project-filters">
          <label>
            <span className="select-control">
              <select aria-label="진행 단계 필터" value={filter} onChange={e => onFilter(e.target.value)}>
                {['진행 중','전체',...projectStages].map(value =>
                  <option key={value} value={value}>
                    {value === '전체' ? '모든 단계' : value === '진행 중' ? '진행 중 전체' : value}
                  </option>
                )}
              </select>
              <ChevronDown size={16}/>
            </span>
          </label>
        </div>
        <span className="list-count" aria-live="polite">{projects.length}건</span>
      </div>
      <div className="project-columns" aria-hidden="true">
        <span>프로젝트 · 광고주</span><span>대행사</span><span>렙사</span><span>진행 단계</span><span>최근 연락</span>
      </div>
      <Results className="project-list" query={query} filter={filter}>
        {projects.map(item => {
          const brand = advertiserName(item, customers);
          const shortName = brand || names.get(item.agency) || names.get(item.rep);
          const last = dates.get(item.id);
          return (
            <button className="project-row" key={item.id} onClick={() => onOpen(item.id)}>
              <span className="project-title">
                <b>{item.name}</b>
                {brand && <small className="project-brand"><span className="sr-only">광고주·브랜드 </span>{brand}</small>}
                <small className="project-brief">
                  {shortName || '거래처 미지정'}
                  {last && <time dateTime={last} title={last.replaceAll('-', '.')}> · 최근 연락 {last.slice(0, 4) === year ? last.slice(5).replace('-', '.') : last.replaceAll('-', '.')}</time>}
                </small>
              </span>
              {([['agency','대행사'],['rep','렙사']] as const).map(([field,label]) =>
                <span className="project-party" key={field}>
                  <small>{label}</small>{item[field] ? names.get(item[field]) || '미지정' : '미등록'}
                </span>
              )}
              <span className="project-stage" data-active={['협의 중', '집행 중'].includes(projectStage(item)) || undefined}>{projectStage(item)}</span>
              <LastContact date={dates.get(item.id)} />
              <ChevronRight size={16} aria-hidden="true"/>
            </button>
          );
        })}
        {!projects.length && empty}
      </Results>
    </section>
  );
}

// Retain only the exiting panel. It cannot intercept clicks or keyboard focus.
type Overlay = ReactElement<HTMLAttributes<HTMLDivElement>>;
export function OverlayPresence({ children }: {children?: Overlay | false | null}) {
  const [last, setLast] = useState<Overlay | null>(null);
  useLayoutEffect(() => {
    if (children) {
      setLast(children);
      return;
    }
    if (!last) return;
    if (reduced()) { setLast(null); return; }
    const duration = matchMedia('(max-width: 760px)').matches && last.props.className === 'overlay' ? 360 : 205;
    const timer = window.setTimeout(() => setLast(null), duration);
    return () => window.clearTimeout(timer);
  }, [children, last]);
  if (children) return children;
  return last && cloneElement(last, {className:last.props.className + ' overlay-exit', 'aria-hidden':true, inert:true});
}
