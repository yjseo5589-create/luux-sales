import {customerTypes} from './customer-types';
import {AddAction} from './add-action';
import {useConfirmation} from './confirmation';
import {useMobileViewport} from './mobile-viewport';
import {useWinter, WinterScene} from './winter';
import {CustomerDirectory, ProjectDirectory, OverlayPresence} from './directory';
import {toggleDisclosure} from './disclosure';
import Navigation from './navigation';
import {SearchField, hasPageSearch} from './search-field';
import {downloadVCard} from './vcard';
import MeetingsPage from './meetings-page';
import TasksPage from './tasks-page';
import {taskChange,type TaskChange} from './task-undo';
import ActivityPage from './activity-page';
import Newsroom from './newsroom';
import ResourcesPage from './resources-page';
import Dashboard,{type DashboardScope} from './dashboard';
import {dashboardData} from './dashboard-data';
import {seoulDate,stageEvents} from './project-timeline';
import ProjectForm from './project-form';
import {filterHistory,historyContactName} from './history';
import {filterProjects,projectRoles,projectStage,projectCompanyIds,companyContacts,projectDisplayRoles,advertiserName} from './projects';
import {recordsRequest,readRecords,STORAGE_KEY} from './records';
import SyncButton from './sync-button';
import {REMOTE_EVENT} from './sync-state';
import {useEffect,useLayoutEffect,useState,useRef} from 'react';
import {Sun,Moon,CalendarDays,ChevronLeft,ChevronDown,Plus,Check,Phone,Mail,MessageSquare,Video,Users,X,ChevronRight,CheckCircle2,Pencil,Trash2,Link as LinkIcon,LoaderCircle,PenLine,ScanText,Download} from 'lucide-react';
type Contact={id:string;contact:string;position:string;department:string;phone:string;officePhone:string;sharedPhone?:string;email:string};
const contactFields=[['contact','이름'],['position','직급 / 직책'],['department','부서'],['phone','휴대전화'],['officePhone','회사 전화'],['email','이메일']] as const;
const fieldsFor=(p:Contact)=>p.sharedPhone===undefined?contactFields:[
 ...contactFields.slice(0,4),['officePhone','직통번호'],['sharedPhone','공용번호'],['email','이메일']
 ] as const;
const contactsOf=(r:R):Contact[]=>r.contacts?.length?r.contacts:[Object.fromEntries([['id',r.id+'-contact'],...contactFields.map(([key])=>[key,r[key]||''])]) as Contact];
const blankContact=():Contact=>({id:crypto.randomUUID(),contact:'',position:'',department:'',phone:'',officePhone:'',email:''});
// 같은 회사·같은 사람 판단. 회사명은 법인 표기와 띄어쓰기를 무시하고, 사람은 휴대전화·이메일(없으면 이름)로 본다.
const companyKey=(v:string)=>v.replace(/\(주\)|㈜|주식회사|\s/g,'').toLowerCase();
const digits=(v:string)=>v.replace(/\D/g,'');
const filled=(p:Contact)=>fieldsFor(p).some(([key])=>p[key]?.trim());
const samePerson=(a:Contact,b:Contact)=>b.phone||b.email?!!((b.phone&&digits(a.phone)===digits(b.phone))||(b.email&&a.email.toLowerCase()===b.email.toLowerCase())):!!b.contact.trim()&&a.contact.trim()===b.contact.trim();
type R={id:string;kind:string;[k:string]:any};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const pageFromHash=()=>['#projects','#history'].includes(location.hash)?'deals':location.hash==='#customers'?'customers':location.hash==='#newsroom'?'newsroom':location.hash==='#resources'?'resources':location.hash==='#tasks'?'tasks':location.hash==='#activity'?'activity':location.hash==='#meetings'?'meetings':'dashboard';
const uid=()=>crypto.randomUUID();
const money=(v:any)=>v?Number(v).toLocaleString('ko-KR')+'원':'금액 미정';
const short=(v:string)=>v?v.replaceAll('-','.').slice(5):'일정 미정';
const channelIcon=(s:string)=>s==='전화'?<Phone size={15}/>:s==='메일'?<Mail size={15}/>:s==='미팅'?<Video size={15}/>:s==='대면'?<Users size={15}/>:<MessageSquare size={15}/>;
function syncDrawerHeader({currentTarget}: React.UIEvent<HTMLElement>) {
 currentTarget.toggleAttribute('data-scrolled', currentTarget.scrollTop > 0);
}
function LogCard({r,rows,busy,onEdit,onProject,onToggle,projectView=false}:{projectView?:boolean;r:R;rows:R[];busy:boolean;onEdit:(r:R)=>void;onProject:(id:string)=>void;onToggle:(r:R)=>void}){const name=(id:string)=>rows.find(record=>record.id===id)?.name||'미지정';return <article className={"log-card"+(projectView?" project-log-card":"")}><div className={'channel '+(r.channel==='전화'?'blue':'')}>{channelIcon(r.channel)}</div><div className="log-body"><div className={"row between"+(projectView?" project-log-meta":"")}><div>{projectView?<><time>{r.date?.replaceAll('-','.')||'날짜 미기록'}</time><span className="project-log-channel">{r.channel}</span></>:<><span className="strong">{r.channel}</span><span className="muted">{' · '+name(r.customer)}{' · '+historyContactName(r,rows)} · {r.date?.replaceAll('-','.')}</span></>}</div><button className="icon-btn" title="이력 수정" onClick={()=>onEdit(r)}><Pencil size={14}/></button></div><p className="note">{r.note}</p>{projectView&&<p className="project-log-person">{name(r.customer)} · {historyContactName(r,rows)}</p>}{r.deal&&!projectView&&<button className="text-link log-project" onClick={()=>onProject(r.deal)}>{name(r.deal)}</button>}{r.url&&<a className="asset" href={r.url} target="_blank" rel="noreferrer"><LinkIcon size={12}/>자료</a>}{r.next&&<div className={'next-row '+(r.done?'done':'')}><button disabled={busy} className={'check '+(r.done?'checked':'')} title={r.done?'완료 취소':'후속 업무 완료'} onClick={()=>onToggle(r)}><Check size={12}/></button><span>{r.next}</span><span className={'small '+(r.due<today()&&!r.done?'red':'muted')}>{r.done?'완료':short(r.due)}</span></div>}</div></article>}
export default function CRM({light,switchMode}:{light:boolean;switchMode:()=>void}){
 useMobileViewport();
 const {ask,confirmation}=useConfirmation();
 const season=useWinter();
 const rail=useRef<HTMLElement>(null);
 useEffect(()=>{
  const bar=rail.current;
  if(!bar)return;
  // Keep the sky continuous at the top and protect the controls as rows scroll under them.
  const syncRail=()=>bar.toggleAttribute('data-scrolled',window.scrollY>2);
  syncRail();
  window.addEventListener('scroll',syncRail,{passive:true});
  return ()=>window.removeEventListener('scroll',syncRail);
 },[]);
 const [rows,setRows]=useState<R[]>([]),[page,setPage]=useState(pageFromHash),[q,setQ]=useState(''),[filter,setFilter]=useState('전체'),[selected,setSelected]=useState(''),[modal,setModal]=useState<R|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[auth,setAuth]=useState(false),[toast,setToast]=useState(''),[project,setProject]=useState('');
 const [stageFilter,setStageFilter]=useState('진행 중');
 const [registerMenu,setRegisterMenu]=useState(false),[scan,setScan]=useState<{id:string;loading:boolean;note:string}|null>(null);
 const registerBox=useRef<HTMLDivElement>(null),cardInput=useRef<HTMLInputElement>(null);
 const pendingContact=useRef<string | null>(null);
 function addContact(customer:R) {
  const person=blankContact();
  pendingContact.current=person.id;
  setModal({...customer,contacts:[...contactsOf(customer),person]});
 }
 function revealContact(fieldset:HTMLFieldSetElement | null,id:string) {
  if (!fieldset || pendingContact.current!==id) return;
  pendingContact.current=null;
  fieldset.scrollIntoView({block:'nearest'});
  fieldset.querySelector('input')?.focus();
 }
 const [loadFailed,setLoadFailed]=useState(false);
 const [projectScope,setProjectScope]=useState<{kind:DashboardScope;label:string}|null>(null);
 useLayoutEffect(()=>{
  setToast('');
  window.scrollTo(0,0);
 },[page]);
 const search=useRef<HTMLInputElement>(null);
 const taskHistory=useRef<TaskChange[]>([]),taskMutation=useRef(false);
 const [undoCount,setUndoCount]=useState(0);
 function rememberTasks(before:R[],ids:string[]){taskHistory.current=[...taskHistory.current,taskChange(before,readRecords(),ids)].slice(-30);setUndoCount(taskHistory.current.length)}
 async function saveTask(items:R[],message?:string){
  if(busy||taskMutation.current)return false;taskMutation.current=true;
  try{const before=readRecords();const ok=await save(items,message);if(ok)rememberTasks(before,items.map(item=>item.id));return ok}finally{taskMutation.current=false}
 }
 async function removeTask(task:R){
  if(busy||taskMutation.current)return false;taskMutation.current=true;
  try{const before=readRecords();const ok=await remove(task);if(ok)rememberTasks(before,[task.id]);return ok}finally{taskMutation.current=false}
 }
 async function undoTask(){
  const change=taskHistory.current.at(-1);if(!change||busy||taskMutation.current)return;
  taskMutation.current=true;setBusy(true);
  try{const response=await recordsRequest('/api/tasks/undo',{method:'POST',body:JSON.stringify(change)});const result=await response.json();if(!response.ok)throw Error(result.error);taskHistory.current.pop();setUndoCount(taskHistory.current.length);await reload();setToast('실행 취소했습니다.')}
  catch(e:any){setError(e.message)}finally{taskMutation.current=false;setBusy(false)}
 }
 useEffect(()=>{const key=(e:KeyboardEvent)=>{const target=e.target as HTMLElement;if(page!=='tasks'||document.querySelector('dialog[open], .task-inline-form')||modal||selected||project||e.defaultPrevented||e.repeat||e.shiftKey||e.altKey||!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='z'||target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;if(taskHistory.current.length){e.preventDefault();void undoTask()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[page,busy,modal,selected,project]);

 useEffect(()=>{const change=()=>{setPage(pageFromHash());setSelected('');setProject('');setModal(null);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
 useLayoutEffect(()=>{
  if(!selected&&!project&&!modal)return;
  const previous=document.activeElement as HTMLElement|null;
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  const dialogs=document.querySelectorAll<HTMLElement>('.overlay:not(.overlay-exit) > [role="dialog"]');const dialog=dialogs[dialogs.length-1];
  const first=dialog?.matches('.drawer') ? dialog : dialog?.querySelector<HTMLElement>('[data-autofocus]')||dialog?.querySelector<HTMLElement>('input,select,textarea')||dialog?.querySelector<HTMLElement>('button');
  if(dialog&&!dialog.contains(document.activeElement))first?.focus({preventScroll:true});
  const trap=(e:KeyboardEvent)=>{if(e.key!=='Tab'||document.querySelector('dialog[open]'))return;const dialogs=document.querySelectorAll<HTMLElement>('.overlay:not(.overlay-exit) > [role="dialog"]');const dialog=dialogs[dialogs.length-1];if(!dialog)return;const nodes=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary')).filter(el=>el.getClientRects().length);const first=nodes[0],last=nodes[nodes.length-1];if(!dialog.contains(document.activeElement)||document.activeElement===dialog){e.preventDefault();(e.shiftKey?last:first)?.focus();return;}if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus({preventScroll:true});}};
  document.addEventListener('keydown',trap);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[selected,project,modal?.id]);

 async function reload(){const r=await recordsRequest('/api/records');if(r.status===401){setAuth(true);setLoading(false);return}if(!r.ok)throw Error('데이터를 불러오지 못했습니다. 다시 시도해 주세요.');setRows(await r.json());setLoadFailed(false);setAuth(false);setError('');setLoading(false)}
 useEffect(()=>{reload().catch(e=>{setError(e.message);setLoadFailed(true);setLoading(false)});},[]);
 // 다른 기기(클라우드)나 같은 브라우저의 다른 탭에서 바뀐 기록을 바로 다시 읽는다.
 useEffect(()=>{const f=()=>{reload().catch(()=>{})};const g=(e:StorageEvent)=>{if(e.key===STORAGE_KEY)f()};window.addEventListener(REMOTE_EVENT,f);window.addEventListener('storage',g);return()=>{window.removeEventListener(REMOTE_EVENT,f);window.removeEventListener('storage',g)}},[]);
 useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t)}},[toast]);
 useEffect(()=>{const f=(e:KeyboardEvent)=>{const el=e.target as HTMLElement;if(el.closest('dialog[open]'))return;if(e.key==='Escape'){if(modal)setModal(null);else {setSelected('');setProject('');}return;}if(modal||selected||project)return;if((page==='dashboard'||hasPageSearch(page))&&(e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();if(page==='dashboard'){go('deals');requestAnimationFrame(()=>search.current?.focus())}else search.current?.focus()}if(e.key==='n'&&['dashboard','customers','deals'].includes(page)&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!el.isContentEditable&&!['INPUT','TEXTAREA','SELECT'].includes(el.tagName)){e.preventDefault();newRecord(page==='customers'?'customer':'deal')}};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[rows,modal,selected,project,page]);
 useEffect(()=>{setError('')},[modal?.id]);
 useEffect(()=>{if(!modal)setScan(null)},[modal]);
 useEffect(()=>{if(!registerMenu)return;registerBox.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();const close=(e:Event)=>{if(e instanceof KeyboardEvent?e.key==='Escape':!registerBox.current?.contains(e.target as Node))setRegisterMenu(false)};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close)}},[registerMenu]);
 const customers=rows.filter(r=>r.kind==='customer'),deals=rows.filter(r=>r.kind==='deal'),logs=filterHistory(rows);
 const name=(id:string)=>rows.find(r=>r.id===id)?.name||'미지정';
 const matches=(r:R)=>[r.name,r.type,...contactsOf(r).flatMap(c=>fieldsFor(c).map(([key])=>c[key]))].join(' ').toLowerCase().includes(q.trim().toLowerCase());
 const contactMatches=(person:Contact)=>!!q.trim()&&fieldsFor(person).some(([key])=>(person[key]||'').toLowerCase().includes(q.trim().toLowerCase()));
 const customerLogs=(id:string)=>logs.filter(r=>r.customer===id);
 const contactInUse=(companyId:string,personId:string)=>rows.some(r=>r.kind==='meeting'&&r.customer===companyId&&r.contactId===personId)||logs.some(r=>r.customer===companyId&&r.contactId===personId)||deals.some(d=>projectRoles.some(role=>d[role.key]===companyId&&d[role.contactKey]===personId));
 async function save(items:R[],message='저장했습니다'){setBusy(true);try{const r=await recordsRequest('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:items.map(r=>r.kind==='customer'?{...r,contacts:contactsOf(r),...Object.fromEntries(contactFields.map(([key])=>[key,contactsOf(r)[0][key]]))}:r)})});const d:any=await r.json();if(!r.ok)throw Error(d.error);await reload();setToast(message);return true}catch(e:any){setError(e.message);return false}finally{setBusy(false)}}
 function newRecord(kind:string,customer='',contactId=''){if(kind==='log'&&!customers.length){setToast('먼저 거래처를 등록해 주세요.');kind='customer'}setModal({id:uid(),kind,contactId,contact:contactsOf(customers.find(c=>c.id===customer)||{id:'',kind:'customer'}).find(c=>c.id===contactId)?.contact||'',name:'',type:'광고주',channel:'전화',date:today(),stage:'제안 준비',result:'',customer:customer||(kind==='deal'?'':customers[0]?.id)||'',note:'',next:'',due:'',done:false});}
 const sameCompany=(company='',except='')=>companyKey(company)?customers.find(c=>c.id!==except&&companyKey(c.name||'')===companyKey(company)):undefined;
 // 새로 등록하는 거래처가 이미 있는 회사면 새 회사를 만들지 않고, 그 회사에 없는 담당자만 붙인다.
 async function submit(r:R){
  const existing=r.kind==='customer'&&!rows.some(x=>x.id===r.id)?sameCompany(r.name):undefined;
  if(!existing)return save([r]);
  const people=contactsOf(existing).filter(filled),added=contactsOf(r).filter(filled).filter(p=>!people.some(q=>samePerson(q,p)));
  return save([{...existing,contacts:[...people,...added].length?[...people,...added]:[blankContact()]}]);
 }
 // 명함 사진을 읽는 동안 빈 등록창을 먼저 띄우고, 결과는 저장하지 않고 입력칸에만 채운다. 이미 있는 회사면 그 회사의 담당자로 붙인다.
 async function registerFromCard(file:File){
  const id=uid();setRegisterMenu(false);setScan({id,loading:true,note:''});setModal({id,kind:'customer',name:'',type:'광고주',contacts:[blankContact()]});
  try{
   const card=await (await import('./card-scan').catch(()=>{throw Error('명함 인식을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.')})).scanCard(file,customers.map(c=>c.name).filter(Boolean));
   const person={...blankContact(),contact:card.contact,position:card.position,department:card.department,phone:card.phone,officePhone:card.officePhone,email:card.email};
   const existing=sameCompany(card.company);
   if(!existing){setModal(m=>m?.id===id?{...m,name:card.company,type:card.type,contacts:[person]}:m);setScan(v=>v?.id===id?null:v);return}
   const people=contactsOf(existing),known=people.some(p=>samePerson(p,person));
   setModal(m=>m?.id===id?{...existing,contacts:known?people:[...people.filter(filled),person]}:m);
   setScan(v=>v?.id===id?{id:existing.id,loading:false,note:known?'이미 등록된 담당자입니다':'등록된 거래처에 담당자를 추가합니다'}:v);
  }catch(e:any){setScan(v=>{if(v?.id===id){setError(e.message);return null}return v})}
 }
 async function remove(r:R){if(!await ask({
  title:r.kind==='task'?'이 업무를 삭제할까요?':'이 기록을 삭제할까요?',
  message:[r.name,r.kind==='task'?'실행 취소로 복원할 수 있습니다.':'삭제하면 되돌릴 수 없습니다.'].filter(Boolean).join('\n'),
  action:'삭제'
 }))return false;setBusy(true);try{const res=await recordsRequest('/api/records?id='+encodeURIComponent(r.id),{method:'DELETE'});const d:any=await res.json();if(!res.ok)throw Error(d.error);setSelected('');setProject('');setModal(null);await reload();setToast('삭제했습니다.');return true}catch(e:any){setError(e.message);return false}finally{setBusy(false)}}
 const go=(p:string)=>{setPage(p);setFilter('전체');setQ('');setSelected('');setProject('');setStageFilter('진행 중');setProjectScope(null);location.hash=p==='deals'?'projects':p==='customers'?'customers':p==='newsroom'?'newsroom':p==='resources'?'resources':p==='tasks'?'tasks':p==='activity'?'activity':p==='meetings'?'meetings':'';};
 function changeLogCompany(companyId:string){if(!modal)return;const linked=deals.find(d=>d.id===modal.deal&&projectCompanyIds(d).includes(companyId));const role=linked?projectDisplayRoles.find(r=>linked[r.key]===companyId&&linked[r.contactKey]):undefined;const person=companyContacts(customers.find(c=>c.id===companyId)).find((p:any)=>p.id===(role&&linked?.[role.contactKey]));setModal({...modal,customer:companyId,contactId:person?.id||'',contact:person?.contact||'',deal:linked?.id||''});}
 function Empty({title,body,action}:{title:string;body:string;action?:()=>void}){return <div className="empty"><div className="empty-icon"><MessageSquare size={25}/></div><h3>{title}</h3><p>{body}</p></div>}

 const scopedData=projectScope?dashboardData(rows,today()):null;
 const scopedProjects=scopedData&&projectScope?(projectScope.kind==='followups'?scopedData.followups.map(f=>f.project):scopedData[projectScope.kind]):null;
 const projectRows=filterProjects(rows,q,stageFilter).filter(r=>!scopedProjects||scopedProjects.some(p=>p.id===r.id));
 const openDashboardProjects=(kind:DashboardScope,label:string)=>{go('deals');setProjectScope({kind,label});setStageFilter('전체')};
 const selectedProject=deals.find(r=>r.id===project);
 const lastOutcome=selectedProject?stageEvents(selectedProject).filter(e=>['수주','미수주'].includes(e.to)).at(-1):undefined;
 const personName=(d:R,key:string,contactKey:string)=>companyContacts(customers.find(c=>c.id===d[key])).find((p:any)=>p.id===d[contactKey])?.contact||'';
 const editProject=(d:R)=>setModal({...d,stage:projectStage(d)});
 function addProjectLog(d:R){if(!projectCompanyIds(d).length){setToast('연락 기록을 남기려면 거래처를 먼저 연결해 주세요.');return;}const role=projectDisplayRoles.find(r=>d[r.key]&&d[r.contactKey])||projectDisplayRoles.find(r=>d[r.key])||projectRoles[0];const company=customers.find(c=>c.id===d[role.key]);const person=companyContacts(company).find((p:any)=>p.id===d[role.contactKey]);setModal({id:uid(),kind:'log',customer:d[role.key]||d.customer,contactId:person?.id||'',contact:person?.contact||'',deal:d.id,channel:'전화',date:today(),note:''});}
 const selectedCustomer=customers.find(r=>r.id===selected);
 const searchBox=hasPageSearch(page)&&<SearchField inputRef={search} page={page} value={q} onChange={setQ}/>;
 return <div className="app" data-winter={season.enabled||undefined}><WinterScene season={season}/><aside className="sidebar" ref={rail}><button className="brand" onClick={()=>go('dashboard')} aria-label="LUUX 대시보드"><img src={import.meta.env.BASE_URL+'landing-luux-logo.png'} alt="Luux"/></button><button className="appearance-switch" type="button" aria-label={light?'다크 모드로 전환':'라이트 모드로 전환'} title={light?'다크 모드로 전환':'라이트 모드로 전환'} onClick={switchMode}>{light?<Moon aria-hidden="true" size={19}/>:<Sun aria-hidden="true" size={20}/>}</button><Navigation page={page} onNavigate={go}/><SyncButton ask={ask}/></aside><main>
 <div className="content" key={page} data-page={page}>{error&&!modal&&<div className="error" role="alert">{error}<button aria-label="오류 닫기" onClick={()=>setError('')} className="icon-btn"><X size={16}/></button></div>}
 {page!=='meetings'&&page!=='newsroom'&&<div className={'page-heading'+(page==='deals'?' project-page-heading':'')}><h1>{page==='dashboard'?'대시보드':page==='resources'?'업무 자료실':page==='customers'?'거래처 관리':page==='tasks'?'업무 관리':page==='activity'?'활동 내역':'프로젝트 관리'}</h1>{searchBox}{page==='dashboard'&&<time className="today-label" dateTime={today()}><CalendarDays size={16} aria-hidden="true"/>{new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date())}</time>}{page==='customers'&&<div className="register-choice" ref={registerBox}><AddAction aria-haspopup="menu" aria-expanded={registerMenu} onClick={()=>setRegisterMenu(!registerMenu)}>거래처 등록</AddAction><OverlayPresence>{registerMenu&&<div className="register-menu" role="menu" aria-label="등록 방식"><button role="menuitem" onClick={()=>{setRegisterMenu(false);newRecord('customer')}}><PenLine size={16} strokeWidth={1.5}/>수기 등록</button><button role="menuitem" onClick={()=>cardInput.current?.click()}><ScanText size={16} strokeWidth={1.5}/>명함 등록</button></div>}</OverlayPresence><input ref={cardInput} type="file" accept="image/*" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)registerFromCard(file)}}/></div>}{page==='deals'&&<AddAction onClick={()=>newRecord('deal')}>프로젝트 등록</AddAction>}</div>}
 {page==='newsroom'?<Newsroom/>:loading?<div className="empty"><LoaderCircle className="spin"/>불러오는 중</div>:loadFailed?<div className="empty"><h3>데이터 확인 필요</h3><button className="compact-action" onClick={()=>{setLoading(true);reload().catch(e=>{setError(e.message);setLoading(false)})}}>다시 불러오기</button></div>:<>
 {page==='activity'&&q.trim()&&<div className="search-note">“{q.trim()}” 검색 결과</div>}
 {page==='resources'&&<ResourcesPage query={q}/>}
 {page==='meetings'&&<MeetingsPage searchBox={searchBox} rows={rows} query={q} busy={busy} onSave={save} onDelete={remove}/>}
 {page==='tasks'&&<TasksPage rows={rows} busy={busy} onSave={saveTask} onDelete={removeTask} onUndo={undoTask} canUndo={undoCount>0}/>}
 {page==='activity'&&<ActivityPage rows={dashboardData(rows,today()).activities} companies={rows} query={q} onLog={r=>setModal({...r})} onBack={()=>go('dashboard')}/>}
 {page==='dashboard'&&<Dashboard rows={rows} today={today()} busy={busy} onSaveTasks={saveTask} onProject={id=>setProject(id)} onLog={r=>setModal({...r})} onStage={stage=>{go('deals');setStageFilter(stage)}} onProjects={openDashboardProjects} onActivities={()=>go('activity')} onMeetings={()=>go('meetings')} onTasks={()=>go('tasks')}/>}
 {page==='customers'&&<CustomerDirectory
   customers={customers.filter(matches).filter(c=>filter==='전체'||c.type===filter)}
   logs={logs} query={q} filter={filter} onFilter={setFilter} onOpen={setSelected}
   peopleOf={company=>contactsOf(company).filter(filled)} matched={contactMatches}
   empty={<Empty title={customers.length?'조건에 맞는 거래처가 없습니다':'등록된 거래처 없음'}
     body={customers.length?'검색어나 거래처 유형을 바꿔 보세요.':'회사명만으로 시작하고, 담당자 정보는 나중에 추가해도 됩니다.'}/>}
 />}
 {page==='deals'&&projectScope&&<div className="scope-note"><span>{projectScope.label}</span><button className="compact-action" onClick={()=>{setProjectScope(null);setStageFilter('전체')}}>전체 프로젝트<ChevronRight size={13}/></button></div>}
 {page==='deals'&&<ProjectDirectory
   projects={projectRows} customers={customers} logs={logs} query={q}
   filter={stageFilter} onFilter={setStageFilter} onOpen={setProject}
   empty={<Empty title={deals.length?'조건에 맞는 프로젝트 없음':'등록된 프로젝트 없음'} body=""/>}
 />}
 </>}</div></main>
 <OverlayPresence>{selectedProject ? <div key="project" className="overlay" onClick={()=>setProject('')}><section className="drawer project-drawer" tabIndex={-1} role="dialog" aria-modal="true" aria-label="프로젝트 상세" onScroll={syncDrawerHeader} onClick={e=>e.stopPropagation()}><header className="detail-header"><div className="project-detail-top"><span className="muted small">{projectStage(selectedProject)}{['수주','미수주'].includes(projectStage(selectedProject))&&selectedProject.stageChangedAt?` · ${seoulDate(selectedProject.stageChangedAt).replaceAll('-','.')}`:['집행 중','완료'].includes(projectStage(selectedProject))&&lastOutcome?.to==='수주'?` · 수주 ${seoulDate(lastOutcome.at).replaceAll('-','.')}`:''}</span><div className="detail-header-actions"><button className="compact-action" onClick={()=>editProject(selectedProject)}><Pencil size={13}/>수정</button><button className="icon-btn detail-dismiss" aria-label="닫기" onClick={()=>setProject('')}><ChevronLeft className="short-label" size={26}/><X className="full-label" size={18}/></button></div></div><h2>{selectedProject.name}</h2></header><dl className="project-info project-parties-info">{projectDisplayRoles.map(r=><div key={r.key}><dt>{r.key==='customer'&&selectedProject.customerRole==='operator'?'실무 담당자':r.label}</dt><dd>{selectedProject[r.key]?<button className="text-link" onClick={()=>{setSelected(selectedProject[r.key]);setProject('')}}>{name(selectedProject[r.key])}</button>:r.key==='customer'?(advertiserName(selectedProject,customers)||'—'):'—'}{personName(selectedProject,r.key,r.contactKey)&&<span className="project-party-contact">{personName(selectedProject,r.key,r.contactKey)}</span>}</dd></div>)}{selectedProject.customerRole==='operator'&&<div><dt>광고주</dt><dd>{advertiserName(selectedProject,customers)||'—'}</dd></div>}</dl>{(selectedProject.next||selectedProject.due)&&<section className="project-detail-section"><h3>후속 업무</h3><p>{selectedProject.next||'미등록'}</p>{selectedProject.due&&<span className="muted small">업무 기한 {selectedProject.due.replaceAll('-','.')}</span>}</section>}{(selectedProject.proposalDate||selectedProject.quotedAmount||selectedProject.wonAmount||selectedProject.amount||selectedProject.start||selectedProject.end||selectedProject.note||selectedProject.resultReason||selectedProject.partner)&&<section className="project-detail-section"><h3>캠페인 정보</h3><dl className="project-info project-campaign-info">{[['제안일',selectedProject.proposalDate],['제안 금액',selectedProject.quotedAmount?money(selectedProject.quotedAmount):''],['확정 금액',(selectedProject.wonAmount||selectedProject.amount)?money(selectedProject.wonAmount||selectedProject.amount):''],['집행 기간',[selectedProject.start,selectedProject.end].filter(Boolean).join(' ~ ')],['메모',selectedProject.note],['결과 메모',selectedProject.resultReason],['기존 파트너',selectedProject.partner]].filter(([,v])=>v).map(([label,v])=><div key={label} className={label==='메모'?'project-memo':undefined}><dt className={label==='메모'?'sr-only':undefined}>{label}</dt><dd>{v}</dd></div>)}</dl></section>}<section className="project-detail-section"><div className="row between"><h3>연락 이력 <span className="muted">{logs.filter(l=>l.deal===project).length}</span></h3><button className="compact-action" onClick={()=>addProjectLog(selectedProject)}><Plus size={13}/>기록 추가</button></div>{logs.filter(l=>l.deal===project).map(l=><LogCard projectView key={l.id} r={l} rows={rows} busy={busy} onEdit={record=>setModal({...record})} onProject={id=>{setSelected('');setProject(id)}} onToggle={record=>{save([{...record,done:!record.done}],record.done?'완료를 취소했습니다.':'후속 업무를 완료했습니다.')}}/>)}{!logs.some(l=>l.deal===project)&&<p className="detail-empty">기록 없음</p>}</section></section></div>
 : selectedCustomer&&<div key="customer" className="overlay" onClick={()=>setSelected('')}><section className="drawer" tabIndex={-1} role="dialog" aria-modal="true" aria-label="거래처 상세" onScroll={syncDrawerHeader} onClick={e=>e.stopPropagation()}>
 <header className="detail-header"><div className="detail-heading-copy"><h2>{selectedCustomer.name}</h2><span className="muted small">{selectedCustomer.type}</span></div><div className="detail-header-actions"><button className="compact-action" onClick={()=>setModal({...selectedCustomer})}><Pencil size={13}/>수정</button><button className="icon-btn detail-dismiss" aria-label="닫기" onClick={()=>setSelected('')}><ChevronLeft className="short-label" size={26}/><X className="full-label" size={18}/></button></div></header>
 <div className="detail-contacts">{contactsOf(selectedCustomer).filter(person=>fieldsFor(person).some(([key])=>person[key]?.trim())).map((person,i)=><article className="person-summary" key={person.id}><div className="person-heading"><h3>{person.contact||'이름 없음'}</h3><button className="compact-action person-log-action" aria-label={`${person.contact||'담당자'} 기록 추가`} onClick={()=>newRecord('log',selected,person.id)}><Plus size={13}/>기록 추가</button>{(person.department||person.position)&&<span>{[person.department,person.position].filter(Boolean).join(' · ')}</span>}</div><dl>{fieldsFor(person).slice(3).filter(([key])=>person[key]).map(([key,label])=><div key={key}><dt>{label}</dt><dd><a href={key==='email'?`mailto:${person[key]}`:`tel:${person[key]?.replace(/[^+0-9]/g,'')}`}>{person[key]}</a></dd></div>)}</dl><button className="compact-action contact-vcf-action" aria-label={`${person.contact||'담당자'} VCF 저장`} onClick={()=>downloadVCard(selectedCustomer.name||'',person)}><Download size={13}/>VCF 저장</button><details className="person-history"><summary onClick={toggleDisclosure}>연락 이력 <span>{customerLogs(selected).filter(r=>r.contactId===person.id).length}</span><ChevronRight size={14}/></summary><div className="history-rows">{customerLogs(selected).filter(r=>r.contactId===person.id).map(r=><LogCard key={r.id} r={r} rows={rows} busy={busy} onEdit={record=>setModal({...record})} onProject={id=>{setSelected('');setProject(id)}} onToggle={record=>{save([{...record,done:!record.done}],record.done?'완료를 취소했습니다.':'후속 업무를 완료했습니다.')}}/>)}{!customerLogs(selected).some(r=>r.contactId===person.id)&&<p className="detail-empty">기록 없음</p>}</div></details></article>)}{!contactsOf(selectedCustomer).some(person=>fieldsFor(person).some(([key])=>person[key]?.trim()))&&<p className="detail-empty">연락처 없음</p>}</div>

 {customerLogs(selected).some(r=>!r.contactId)&&<details className="person-history legacy-history"><summary onClick={toggleDisclosure}>담당자 미지정 <span>{customerLogs(selected).filter(r=>!r.contactId).length}</span><ChevronRight size={14}/></summary><div className="history-rows">{customerLogs(selected).filter(r=>!r.contactId).map(r=><LogCard key={r.id} r={r} rows={rows} busy={busy} onEdit={record=>setModal({...record})} onProject={id=>{setSelected('');setProject(id)}} onToggle={record=>{save([{...record,done:!record.done}],record.done?'완료를 취소했습니다.':'후속 업무를 완료했습니다.')}}/>)}</div></details>}
 </section></div>}</OverlayPresence>

 <OverlayPresence>{modal&&<div className="overlay modal-overlay"><section data-record={modal.kind} className={"modal "+(modal.kind==='log'?'':'compact-form')} role="dialog" aria-modal="true" aria-label={modal.kind==='customer'?'거래처 등록·수정':modal.kind==='deal'?'프로젝트 등록·수정':'연락 기록'}><div className="modal-head"><div><div className="eyebrow">{modal.kind==='log'?'KEEP THE CONVERSATION':modal.kind==='customer'?'BUILD A CONNECTION':'NEXT OPPORTUNITY'}</div><h2>{modal.kind==='log'?'연락 기록':(modal.kind==='customer'?'거래처 ':'프로젝트 ')+(rows.some(r=>r.id===modal.id)?'수정':'등록')}</h2></div><button className="icon-btn" aria-label="닫기" onClick={()=>setModal(null)}><X size={21}/></button></div><form onSubmit={async e=>{e.preventDefault();if(await submit(modal))setModal(null)}}><div className="modal-fields">{error&&<div className="error" role="alert">{error}<button type="button" className="icon-btn" aria-label="오류 닫기" onClick={()=>setError('')}><X size={15}/></button></div>}
 {scan?.id===modal.id&&!scan.loading&&scan.note&&<p className="scan-note">{scan.note}</p>}
 {modal.kind==='customer'&&scan?.id===modal.id&&scan.loading?<p className="scan-status" role="status"><LoaderCircle className="spin" size={16}/>명함 인식 중<small>Protected by reCAPTCHA</small></p>:modal.kind==='customer'?<>
 <div className="form-grid client-first"><label>회사명 *<input data-autofocus required autoComplete="organization" value={modal.name||''} placeholder="회사명" onChange={e=>setModal({...modal,name:e.target.value})}/></label><label>구분<span className="select-control"><select value={modal.type||'광고주'} onChange={e=>setModal({...modal,type:e.target.value})}>{customerTypes.map(t=><option key={t}>{t}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span></label></div>
 {contactsOf(modal).map((person,index)=><fieldset className="contact-editor" key={person.id} ref={el=>revealContact(el,person.id)}><legend>담당자 {index+1}</legend>{contactsOf(modal).length>1&&<button type="button" className="text-link contact-remove" aria-label={`담당자 ${index+1} 제거`} disabled={contactInUse(modal.id,person.id)} title={contactInUse(modal.id,person.id)?'프로젝트 또는 연락 이력에 연결된 담당자입니다':undefined} onClick={()=>setModal({...modal,contacts:contactsOf(modal).filter(c=>c.id!==person.id)})}>제거</button>}<div className="form-grid">{fieldsFor(person).map(([key,label])=><label key={key}>{label}<input aria-label={`담당자 ${index+1} ${label}`} type={key==='email'?'email':key==='phone'||key==='officePhone'||key==='sharedPhone'?'tel':'text'} value={person[key]} onChange={e=>setModal({...modal,contacts:contactsOf(modal).map(c=>c.id===person.id?{...c,[key]:e.target.value}:c)})}/></label>)}</div><button type="button" className="compact-action contact-vcf-action" disabled={!filled(person)} aria-label={`담당자 ${index+1} VCF 저장`} onClick={()=>downloadVCard(modal.name||'',person)}><Download size={13}/>VCF 저장</button></fieldset>)}
 <button type="button" className="btn add-contact" onClick={()=>addContact(modal)}><Plus size={15}/>담당자 추가</button>

 </>:modal.kind==='deal'?<ProjectForm value={modal} onChange={setModal} companies={customers}/> :<><div className="form-grid"><label>회사명<span className="select-control"><select required value={modal.customer||''} onChange={e=>changeLogCompany(e.target.value)}><option value="">회사 선택</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span></label><label>담당자 *<span className="select-control"><select required value={modal.contactId||''} onChange={e=>{const person=contactsOf(customers.find(c=>c.id===modal.customer)||{id:'',kind:'customer'}).find(c=>c.id===e.target.value);setModal({...modal,contactId:e.target.value,contact:person?.contact||''})}}><option value="">담당자 선택</option>{(customers.find(c=>c.id===modal.customer)?contactsOf(customers.find(c=>c.id===modal.customer)!):[]).filter(p=>contactFields.some(([key])=>p[key]?.trim())).map((p,i)=><option key={p.id} value={p.id}>{[p.contact||`담당자 ${i+1}`,p.department,p.position].filter(Boolean).join(' · ')}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span></label></div><div className="form-grid"><label>연락 방식<span className="select-control"><select value={modal.channel||'전화'} onChange={e=>setModal({...modal,channel:e.target.value})}>{['전화','메일','미팅','대면','메신저'].map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></span></label><label>연락일 *<span className="date-control"><input required type="date" value={modal.date||today()} onInput={e=>setModal({...modal,date:e.currentTarget.value})}/></span></label></div><label>프로젝트<span className="select-control"><select value={modal.deal||''} onChange={e=>setModal({...modal,deal:e.target.value})}><option value="">연결 안 함</option>{deals.filter(d=>projectCompanyIds(d).includes(modal.customer)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select><ChevronDown size={16}/></span></label><label>내용 *<textarea data-autofocus required value={modal.note||''} placeholder="연락 내용" onChange={e=>setModal({...modal,note:e.target.value})}/></label></>}
 </div><div className="modal-footer">{rows.some(r=>r.id===modal.id)&&<button type="button" disabled={busy} className="compact-action delete-action" aria-label="기록 삭제" title="기록 삭제" onClick={()=>remove(modal)}><Trash2 size={18} strokeWidth={1.7} aria-hidden="true"/><span className="full-label">삭제</span></button>}<span className="push"/><button type="button" className="btn" onClick={()=>setModal(null)}>취소</button><button className="btn primary" disabled={busy||auth||!!(scan?.id===modal.id&&scan.loading)}>{busy&&<LoaderCircle className="spin" size={15}/>}저장</button></div></form></section></div>}</OverlayPresence>
 {confirmation}
 <OverlayPresence>{toast?<div className="toast" role="status"><CheckCircle2 size={17}/>{toast}</div>:null}</OverlayPresence>
 </div>
}
