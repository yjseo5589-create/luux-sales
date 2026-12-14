import {MarkIcon} from './marks';
import {HStack} from '@astryxdesign/core/HStack';

type Props = {
  tasks: number;
  taskName?: string;
  followups: number;
  followupName?: string;
  onTasks: () => void;
  onFollowups: () => void;
};

export function QuickLinks({tasks, taskName, followups, followupName, onTasks, onFollowups}: Props) {
  return (
    <HStack as="section" className="quick-links" aria-label="오늘 확인할 항목" gap={3}>
      <button type="button" className="shortcut" onClick={onTasks} aria-label={'오늘 남은 업무 ' + tasks + '건 보기'}>
        <b>남은 업무</b>
        <strong>{tasks}건</strong>
        <small>{taskName || '남은 업무가 없어요'}</small>
        <MarkIcon name="tasks"/>
      </button>
      <button type="button" className="shortcut followup-link" onClick={onFollowups}
        aria-label={'연락 확인 필요 ' + followups + '건 보기'}>
        <b>연락 확인</b>
        <strong>{followups}건</strong>
        <small>{followupName || '확인할 연락이 없어요'}</small>
        <MarkIcon name="mail"/>
      </button>
    </HStack>
  );
}
