import {QuickLinks} from './quick-links';
import {MarkIcon} from './marks';
import {groupTasks, setTaskCompletion, type TaskRecord} from './tasks';
import {TaskSection} from './task-motion';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { NumberRoll } from './summary-motion';
import { Fragment, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { meetingParties } from './meetings';
import { dashboardData, groupActivities } from './dashboard-data';
import { historyContactName } from './history';
import { projectStage, projectDisplayRoles, advertiserName, type ProjectRecord } from './projects';
export type DashboardScope = 'followups' | 'won' | 'lost';
type Props = {
  rows: ProjectRecord[];
  today: string;
  onProject: (id: string) => void;
  onLog: (r: ProjectRecord) => void;
  onStage: (stage: string) => void;
  onProjects: (kind: DashboardScope, label: string) => void;
  onActivities: () => void;
  onMeetings: () => void;
  onTasks: () => void;
  busy: boolean;
  onSaveTasks: (tasks: TaskRecord[], message?: string) => Promise<boolean>;
};

function Outcome({ won, lost, onProjects }: { won: number; lost: number; onProjects: Props['onProjects'] }) {
  return (
    <section className="results" aria-label="전체 수주 현황">
      <Heading level={2} color="inherit">
        수주 현황
      </Heading>
      <div className="result-legend">
        {(['수주', '미수주'] as const).map((name, i) => {
          const n = i ? lost : won;
          return (
            <button
              key={name}
              onClick={() => onProjects(i ? 'lost' : 'won', '전체 ' + name)}
              aria-label={`전체 ${name} ${n}건 보기`}
            >
              {name}
              <strong>
                <NumberRoll value={n} />
                <small>건</small>
              </strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Panel({
  title,
  count,
  countLabel,
  action,
  children,
}: {
  title: string;
  count: number;
  countLabel?: string;
  action: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="agenda" aria-label={title}>
      <HStack as="header" vAlign="center" hAlign="between" gap={1}>
        <h2
          title={
            title === '연락 확인 필요'
              ? '제안 완료·협의 중 프로젝트 중 마지막 연락 후 7일이 지났거나 연락일을 확인할 수 없는 건입니다.'
              : undefined
          }
        >
          {title}
          <small>{countLabel ?? count}</small>
        </h2>
        <button aria-label={title + ' 전체 보기'} onClick={action}>
          전체 보기
          <ChevronRight size={15} />
        </button>
      </HStack>
      {count > 3 ? (
        <section className="agenda-scroll" aria-label={title + ' 목록'} tabIndex={0}>
          {children}
        </section>
      ) : children}
    </section>
  );
}

function Blank({ text }: { text: string }) {
  return <p className="agenda-empty">{text}</p>;
}

export default function Dashboard({
  rows,
  today,
  onProject,
  onLog,
  onStage,
  onProjects,
  onActivities,
  onMeetings,
  onTasks,
  busy,
  onSaveTasks,
}: Props) {
  const data = dashboardData(rows, today);
  const activities = groupActivities(data.activities);
  const [expandedActivity, setExpandedActivity] = useState<string | null>(null);
  const due = groupTasks(rows).find(group => group.day === today)?.tasks ?? [];
  const remaining = due.filter(item => !item.done);
  const wideCounts = [data.won, data.lost, ...data.pipeline.map(({ projects }) => projects)]
    .some((group) => group.length >= 1000);
  const company = (id: string) =>
    rows.find((r) => r.kind === 'customer' && r.id === id)?.name || '거래처 미지정';
  const byCompanyAndName = (a: ProjectRecord, b: ProjectRecord) =>
    company(a.customer).localeCompare(company(b.customer), 'ko') ||
    historyContactName(a, rows).localeCompare(historyContactName(b, rows), 'ko');
  const parties = (p: ProjectRecord) =>
    [
      ...projectDisplayRoles
        .slice(0, 2)
        .filter((r) => p[r.key])
        .map((r) => company(p[r.key])),
      advertiserName(p, rows),
    ]
      .filter(Boolean)
      .join(' · ');
  const dateLabel = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date.slice(date.slice(0, 4) === today.slice(0, 4) ? 5 : 2).replaceAll('-', '.')
      : date;
  return (
    <div className="overview">
      <QuickLinks
        tasks={remaining.length} taskName={remaining[0]?.name}
        followups={data.followups.length} followupName={data.followups[0]?.project.name}
        onTasks={onTasks} onFollowups={() => onProjects('followups', '연락 확인 필요')}/>
      <div className="summary-band" data-wide-counts={wideCounts || undefined}>
        <section className="pipeline" aria-label="진행 현황">
          <Heading level={2} color="inherit">
            프로젝트 진행 현황
          </Heading>
          <div className="stages">
            {data.pipeline.map(({ stage, projects }) => (
              <button
                key={stage}
                aria-label={`${stage} ${projects.length}건 보기`}
                onClick={() => onStage(stage)}
              >
                <span>{stage}</span>
                <strong>
                  <NumberRoll value={projects.length} />
                  <small>건</small>
                </strong>
              </button>
            ))}
          </div>
        </section>
        <Outcome won={data.won.length} lost={data.lost.length} onProjects={onProjects} />
      </div>
      <Panel title="오늘 할 일" count={due.length} countLabel={due.length ? `${due.length - remaining.length}/${due.length} 완료` : undefined} action={onTasks}>
        {due.length ? (
          <TaskSection className="today-checklist" rows={rows}>
            {due.map(task => (
              <label className={`task-row task-checkbox${task.done ? ' task-done' : ''}`} data-task-id={task.id} key={task.id}>
                <input
                  type="checkbox"
                  checked={!!task.done}
                  disabled={busy}
                  onChange={event => {
                    const done = event.currentTarget.checked;
                    onSaveTasks(setTaskCompletion(rows, task.id, done), done ? '완료했습니다.' : '완료를 취소했습니다.');
                  }}
                />
                <b title={task.name}>{task.name}</b>
              </label>
            ))}
          </TaskSection>
        ) : <Blank text="오늘 등록된 업무가 없어요." />}
      </Panel>
      <Panel title="다가오는 미팅" action={onMeetings} count={data.upcomingMeetings.length}>
        {data.upcomingMeetings.map((m) => (
          <button
            className="agenda-row"
            key={m.id}
            onClick={onMeetings}
            aria-label={[m.date, m.time, m.name, meetingParties(m, rows), '미팅 일정 보기'].filter(Boolean).join(' ')}
          >
            <span className="slot">
              <time dateTime={m.date + 'T' + m.time}>{m.time}</time>
              <small title={m.date}>{dateLabel(m.date)}</small>
            </span>
            <span className="entry">
              <b title={m.name}>{m.name}</b>
              <span>
                {[meetingParties(m, rows), !/^https?:\/\//i.test(m.location || '') && m.location]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </button>
        ))}
        {!data.upcomingMeetings.length && <Blank text="예정된 미팅이 없습니다." />}
      </Panel>
      <Panel title="최근 활동" count={activities.length} action={onActivities}>
        {activities.map(({key, entries, companies, people}) => {
          const log = entries[0];
          const grouped = entries.length > 1;
          const expanded = grouped && expandedActivity === key;
          const title = companies > 1 ? companies + '개사' : company(log.customer);
          const person = grouped ? (people === entries.length ? people + '명' : entries.length + '건') : historyContactName(log, rows);
          return (
            <Fragment key={key}>
              <button className="agenda-row activity-preview"
                aria-expanded={grouped ? expanded : undefined}
                onClick={() => grouped ? setExpandedActivity(expanded ? null : key) : onLog(log)}>
                <MarkIcon name={log.channel === '메일' ? 'mail' : log.channel === '전화' ? 'phone' : 'people'}/>
                <span className="slot">
                  {log.date ? (
                    <time dateTime={log.date} title={log.date.replaceAll('-', '.')} aria-label={log.date}>
                      {dateLabel(log.date)}
                    </time>
                  ) : '날짜 미기록'}
                </span>
                <span className="entry">
                  <span className="entry-title">
                    <b title={title}>{title}</b>
                    <small>{person} · {log.channel || '연락'}</small>
                    {grouped && (expanded ? <ChevronDown size={15}/> : <ChevronRight size={15}/>)}
                  </span>
                  <span title={log.note}>{log.note}</span>
                </span>
              </button>
              {expanded && (
                <div className="activity-members" role="group" aria-label="담당자별 연락 이력">
                  {[...entries].sort(byCompanyAndName).map(item => (
                    <button key={item.id} onClick={() => onLog(item)}>
                      <span>{company(item.customer)}</span>
                      <b>{historyContactName(item, rows)}</b>
                      <ChevronRight size={14}/>
                    </button>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
        {!data.activities.length && <Blank text="아직 연락 기록이 없습니다." />}
      </Panel>
      <Panel
        title="연락 확인 필요"
        count={data.followups.length}
        action={() => onProjects('followups', '연락 확인 필요')}
      >
        {data.followups.map(({ project, reason }) => (
          <button className="agenda-row followup-preview" key={project.id} onClick={() => onProject(project.id)}>
            <span className="slot" title={reason}>
              <span className="sr-only">{reason.startsWith('마지막 연락 ') && '마지막 연락 '}</span>
              {reason.replace('마지막 연락 ', '')}
            </span>
            <span className="entry">
              <span className="entry-title">
                <b title={project.name}>{project.name}</b>
                <small>{projectStage(project)}</small>
              </span>
              <span title={parties(project)}>{parties(project)}</span>
            </span>
          </button>
        ))}
        {!data.followups.length && <Blank text="확인할 연락이 없습니다." />}
      </Panel>
    </div>
  );
}
