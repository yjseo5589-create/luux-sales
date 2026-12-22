import {meetingGroups} from './meetings.ts';
import {filterHistory} from './history.ts';
import {projectStage,type ProjectRecord} from './projects.ts';
const DAY=86400000;
const validDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function dashboardData(rows:ProjectRecord[],today:string){
 const projects=rows.filter(r=>r.kind==='deal');
 const logs=filterHistory(rows).filter(l=>!l.date||l.date<=today);
 const pipeline=['제안 준비','제안 완료','협의 중'].map(stage=>({stage,projects:projects.filter(p=>projectStage(p)===stage&&p.result!=='보류'&&p.stage!=='보류')}));
 const followups=projects.filter(p=>['제안 완료','협의 중'].includes(projectStage(p))&&p.result!=='보류'&&p.stage!=='보류').flatMap(project=>{
  const last=logs.find(l=>l.deal===project.id&&validDay(l.date||''));
  if(!last)return [{project,days:null as number|null,lastContact:'',reason:rows.some(r=>r.kind==='log'&&r.deal===project.id)?'연락일 확인 필요':'연락 기록 없음'}];
  const days=Math.floor((Date.parse(today+'T00:00:00Z')-Date.parse(last.date+'T00:00:00Z'))/DAY);
  return days>=7?[{project,days,lastContact:last.date,reason:`마지막 연락 ${days}일 전`}]:[];
 }).sort((a,b)=>(b.days??-1)-(a.days??-1)||a.project.name.localeCompare(b.project.name,'ko'));
 const won=projects.filter(p=>['수주','집행 중','완료'].includes(projectStage(p)));
 const lost=projects.filter(p=>projectStage(p)==='미수주');
 const meetings=meetingGroups(rows,'','예정',today).flatMap(group=>group.items).filter(meeting=>validDay(meeting.date));
 const todayMeetings=meetings.filter(meeting=>meeting.date===today);
 const upcomingMeetings=meetings.filter(meeting=>meeting.date>today);
 return {pipeline,followups,activities:logs,won,lost,todayMeetings,upcomingMeetings};
}

// Input is newest first. Only the dashboard preview collapses matching contact logs.
export function groupActivities(logs: ProjectRecord[]) {
  const groups = new Map<string, ProjectRecord[]>();
  for (const log of logs) {
    const note = log.note?.trim().replace(/\s+/g, ' ');
    const key = validDay(log.date) && note && log.channel
      ? JSON.stringify([log.date, log.channel, log.deal || '', note])
      : log.id;
    const group = groups.get(key);
    if (group) group.push(log);
    else groups.set(key, [log]);
  }
  return Array.from(groups, ([key, entries]) => ({
    key, entries,
    companies: new Set(entries.map(log => log.customer)).size,
    people: new Set(entries.map(log => JSON.stringify([log.customer, log.contactId || log.contact || log.id]))).size,
  }));
}
