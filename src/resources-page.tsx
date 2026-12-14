import {useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {HStack} from '@astryxdesign/core/HStack';
import {filterResources, resourceCategories} from './resources';
import {ListTabs, Results} from './directory';

import {MarkIcon, type Mark} from './marks';

const mark: Record<string, Mark> = {
  'campaign-media': 'video', 'mockup-videos': 'video', schedule: 'calendar',
  'delivery-request': 'sheet', 'placement-reports': 'chart', 'campaign-reports': 'chart',
};

export default function ResourcesPage({query}: {query: string}) {
  const [category, setCategory] = useState('전체');
  const visible = filterResources(query, category);
  return (
    <section className="resources-section directory" aria-label="업무 자료 목록">
      <HStack as="header" className="list-toolbar" vAlign="center" hAlign="between">
        <ListTabs label="자료 분류" options={resourceCategories} filter={category} onFilter={setCategory}/>
        <output className="list-count" aria-live="polite">{visible.length}개</output>
      </HStack>
      <header className="resource-columns" aria-hidden="true">
        <b>자료명</b><b>용도</b><b>분류</b>
      </header>
      <Results className="resource-results" query={query} filter={category}>
        {visible.map(r => (
          <article className="resource-item" key={r.id}>
            <a className="resource-row" href={r.url} target="_blank" rel="noreferrer"
              title={r.note} aria-label={r.title + ' 폴더 열기 (새 탭)'} aria-describedby={'purpose-' + r.id}>
              <MarkIcon name={mark[r.id] || 'folder'}/>
              <b className="resource-title">{r.title}</b>
              <p className="resource-purpose" id={'purpose-' + r.id}>
                {r.purpose}{r.note && <small className="sr-only">. {r.note}</small>}
              </p>
              <small className="resource-category">{r.category}</small>
              <ArrowUpRight className="folder-arrow" size={18} aria-hidden="true"/>
            </a>
          </article>
        ))}
        {!visible.length && <p className="dashboard-empty">조건에 맞는 자료가 없습니다.</p>}
      </Results>
    </section>
  );
}
