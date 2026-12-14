import {AddAction} from './add-action';
import RowActions from './row-actions';
import {toggleDisclosure} from './disclosure';
import {TaskSection} from './task-motion';
import {useRef,useState} from 'react';
import {useTaskDrag,taskMove} from './task-drag';
import {ChevronRight,GripVertical,Undo2} from 'lucide-react';
import {groupTasks,taskValidation,taskDay,setTaskCompletion,type TaskRecord} from './tasks';
type Task=TaskRecord&{name:string;done:boolean};
type Props={onUndo?:()=>void;canUndo?:boolean;rows:TaskRecord[];busy:boolean;onSave:(items:TaskRecord[],message?:string)=>Promise<boolean>;onDelete:(r:TaskRecord)=>Promise<boolean>};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateLabel=(day:string)=>day?day.replaceAll('-','.'):'';
export default function TasksPage({rows,busy,onSave,onDelete,onUndo,canUndo=false}:Props){
 const [name,setName]=useState(''),[selectedDate,setSelectedDate]=useState(today),[draft,setDraft]=useState<Task|null>(null),[error,setError]=useState(''),[announcement,setAnnouncement]=useState('');
 const input=useRef<HTMLInputElement>(null),submitting=useRef(false);

 const {start,preview}=useTaskDrag(rows,commitMove);
 const dragging=preview?.id, visibleRows=preview?.rows??rows;
 const groups=groupTasks(visibleRows),tasks=groups.flatMap(g=>g.tasks),active=tasks.filter(t=>!t.done);
 // Keep an empty source day in place so its last task can be dragged back.
 if(dragging){
  const source=rows.find(t=>t.id===dragging);
  for(const date of [source && taskDay(source),selectedDate]){
   if(date && !groups.some(g=>g.day===date))groups.push({day:date,tasks:[]});
  }
  groups.sort((a,b)=>b.day.localeCompare(a.day));
 }
 const day=today();
 async function commitMove(updates:TaskRecord[],crossDay:boolean){
  if(!updates.length)return;
  if(await onSave(updates,''))setAnnouncement(crossDay?'업무 날짜를 변경했습니다.':'업무 순서를 변경했습니다.');else setAnnouncement('업무 순서를 저장하지 못했습니다.');
 }
 function reorder(source:string,target:string,after:boolean,destination?:string){
  if(busy||draft||dragging)return;
  return commitMove(taskMove(rows,source,{id:target,day:destination??'',after}),!!destination);
 }
 async function submit(task:TaskRecord,editing=false){if(busy||submitting.current)return;const error=taskValidation(task);if(error){setError(error);return}submitting.current=true;setError('');try{if(await onSave([task])){if(editing)setDraft(null);else{setName('')}}}finally{submitting.current=false}}
 const row=(task:TaskRecord)=><article data-task-id={task.id} className={'task-row'+(task.done?' task-done':'')+(draft?.id===task.id?' task-editing':'')+(dragging===task.id?' task-dragging':'')} key={task.id}>
 <button type="button" className="icon-btn task-drag-handle" aria-label={`${task.name} 순서 변경`} aria-describedby="task-reorder-help" title="드래그하여 순서 변경" disabled={busy||!!draft} onPointerDown={e=>start(e,task)} onKeyDown={e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();if(e.shiftKey){const index=groups.findIndex(group=>group.day===taskDay(task)),destination=groups[index+(e.key==='ArrowUp'?-1:1)]?.day;if(destination)reorder(task.id,'',false,destination);return}const siblings=groups.find(group=>group.day===taskDay(task))?.tasks.filter(t=>!!t.done===!!task.done)||[],index=siblings.findIndex(t=>t.id===task.id),delta=e.key==='ArrowUp'?-1:1,target=siblings[index+delta];if(target)reorder(task.id,target.id,delta>0)}}><GripVertical size={14}/></button>
 <label className="task-checkbox"><input type="checkbox" aria-label={`${task.name} ${task.done?'완료 취소':'완료'}`} checked={task.done} disabled={busy||draft?.id===task.id} onChange={e=>onSave(setTaskCompletion(rows,task.id,e.target.checked),e.target.checked?'완료했습니다.':'완료를 취소했습니다.')}/></label>
 {draft?.id===task.id?<form className="task-inline-form" aria-label="업무 수정" onSubmit={e=>{e.preventDefault();submit({...draft,name:draft.name.trim()},true)}} onKeyDown={e=>{if(e.key==='Escape'){setDraft(null);setError('')}}}><input autoFocus required aria-label="업무 수정" maxLength={300} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/>{error&&<p className="task-form-error" role="alert">{error}</p>}<div className="task-edit-actions"><button type="button" className="btn" onClick={()=>{setDraft(null);setError('')}}>취소</button><button className="btn primary" disabled={busy||!draft.name.trim()}>저장</button></div></form>:<div className="task-content"><span className="task-title">{task.name}</span></div>}
 {draft?.id!==task.id&&<RowActions name={task.name || '업무'} busy={busy}
   onEdit={()=>{setDraft(task as Task);setError('')}}
   onDelete={()=>onDelete(task)}/>}
 </article>;
 return <TaskSection rows={visibleRows} dragging={dragging} editing={draft?.id}>
 <form className="task-create-form" aria-label="업무 추가" onSubmit={e=>{e.preventDefault();if(name.trim())submit({id:crypto.randomUUID(),kind:'task',done:false,name:name.trim(),taskDate:selectedDate})}}>
 <div className="task-entry"><label className={'task-day-picker'+(dragging&&preview?.day===selectedDate?' task-day-drop':'')} data-task-day={selectedDate}><span className="sr-only">날짜</span><input aria-label="날짜" required type="date" value={selectedDate} disabled={busy} onInput={e=>setSelectedDate(e.currentTarget.value)}/></label><input ref={input} aria-label="업무" placeholder="업무 입력" required readOnly={busy} maxLength={300} value={name} onChange={e=>setName(e.target.value)}/><AddAction type="submit" disabled={busy||!name.trim()}>추가</AddAction></div>
 {error&&!draft&&<p className="task-form-error" role="alert">{error}</p>}
 </form>
 <span className="sr-only" id="task-reorder-help">손잡이를 드래그해 순서를 바꾸거나 다른 날짜에 놓으세요. 새 날짜는 위에서 선택하세요. 키보드는 Alt와 위아래 방향키로 순서, Shift를 함께 누르면 날짜를 변경합니다.</span><span className="sr-only" role="status">{announcement}</span>
 <div className="task-status">{onUndo&&<button type="button" className="compact-action task-undo-action" disabled={busy||!canUndo||!!draft} title="실행 취소 (⌘Z / Ctrl+Z)" onClick={onUndo}><Undo2 size={14}/>실행 취소</button>}<span aria-live="polite">미완료 {active.length} · 완료 {tasks.length-active.length}</span></div>
 {groups.map(group=><details data-task-day={group.day} className={'task-day-group'+(dragging&&preview?.day===group.day?' task-day-drop':'')} key={group.day||'undated'} open><summary onClick={toggleDisclosure}><ChevronRight size={14}/><h2>{group.day?(group.day===day?'오늘 · ':'')+dateLabel(group.day):'날짜 미지정'}</h2><span>{group.tasks.filter(t=>t.done).length}/{group.tasks.length}</span></summary><div className="task-list">{group.tasks.map(row)}{!group.tasks.length&&<p className="task-drop-placeholder">여기에 놓아 날짜 변경</p>}</div></details>)}
 {!tasks.length&&<p className="dashboard-empty">업무를 추가해 주세요</p>}

 </TaskSection>
}
