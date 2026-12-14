import {meetingValidation} from './meetings.ts';
import {taskValidation,withTaskMetadata} from './tasks.ts';
import {revertTaskChange} from './task-undo.ts';
import {withProjectTimeline} from './project-timeline.ts';
import {projectCompanyIds,projectRoles,companyContacts} from './projects.ts';
type RecordItem={id:string;kind:string;[key:string]:any};
export const STORAGE_KEY='luux-sales-records-v1';
type RecordsChange={upserts:RecordItem[];deletes:string[]};
const changeListeners=new Set<(change:RecordsChange)=>void>();
// Cloud sync subscribes here; every successful local save or delete is reported once.
export function onRecordsChanged(listener:(change:RecordsChange)=>void){changeListeners.add(listener);return()=>{changeListeners.delete(listener)}}
function notify(change:RecordsChange){for(const listener of changeListeners)listener(change)}
export const readRecords=()=>read();
// Only fingerprints of whole legacy rows remain. Don't restore deleted seed records on sync.
const legacyRows=new Set([
 'fe944dbf279e458c17ce3a8a7c26c01d2f89b5609c1f93e9be4121ba71635023',
 'e629743ed4b5a4abc083063aafcc78355e6ca530c12470b50b0c63003da77268',
 '3239407a46ed91bfa2c2aa0d7d32e3945131836b35ad4080527273f1fe8a5968',
 '3221fe6e7f58edde784b2243cc5ed40579fa5b93d1c2f7ea9ccd2f3e23fda326',
 'c9baca7e3e2276093769a4553fe0795a505d477e6103014e01a00bc758e25ab7',
 '10061a8a441b5653972062b12bbb8cabd6a5f286f8be10d3408a1b2ca4d9daf2',
]);
export async function isUntouchedDefault(row:RecordItem){
 if(row.kind!=='customer')return false;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(row)));
 return legacyRows.has(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));
}
export function replaceRecords(rows:RecordItem[]){
 localStorage.setItem(STORAGE_KEY,JSON.stringify(rows));
}
function read():RecordItem[]{
 const raw=localStorage.getItem(STORAGE_KEY);
 const rows=raw?JSON.parse(raw):[];
 if(!Array.isArray(rows))throw Error('저장된 데이터를 확인해 주세요.');
 return rows;
}

export async function recordsRequest(path:string,options:RequestInit={}):Promise<Response>{
 const execute=async()=>{
  try{
   const rows=read();
   if(options.method==='POST'&&path==='/api/tasks/undo'){
    const change=JSON.parse(String(options.body));
    const restored=revertTaskChange(rows,change,new Date().toISOString());
    localStorage.setItem(STORAGE_KEY,JSON.stringify(restored.rows));
    notify({upserts:restored.upserts,deletes:restored.deletes});
    return Response.json({ok:true});
   }
   if(options.method==='POST'){
    const {items}=JSON.parse(String(options.body));
    if(!Array.isArray(items)||!items.length||items.length>3000)throw Error('입력 형식을 확인해 주세요.');
    const all=new Map(rows.map(r=>[r.id,r]));
    const ids=new Set<string>();
    for(const r of items){
     if(!r||typeof r.id!=='string'||!r.id||r.id.length>100||!['customer','deal','log','task','meeting'].includes(r.kind)||ids.has(r.id))throw Error('입력 형식을 확인해 주세요.');
     ids.add(r.id);const old=all.get(r.id);if(old&&old.kind!==r.kind)throw Error('기록 유형은 바꿀 수 없습니다.');all.set(r.id,r);
    }
    for(const r of items){
     if(!(r.kind==='log'?r.note:r.name)?.trim())throw Error('이름 또는 연락 내용을 입력해 주세요.');
     if(r.kind==='meeting'){
      const error=meetingValidation(r,[...all.values()]);if(error)throw Error(error);
     }else if(r.kind==='task'){
      const error=taskValidation(r);if(error)throw Error(error);
     }else if(r.kind==='customer'){
      if(r.contacts&&(!Array.isArray(r.contacts)||!r.contacts.length||r.contacts.length>100))throw Error('담당자 정보를 확인해 주세요.');
      const pids=new Set();for(const p of r.contacts||[]){if(!p.id||pids.has(p.id))throw Error('담당자 정보가 중복되었습니다.');pids.add(p.id);}
     }else{
      const company=all.get(r.customer);if((r.kind==='log'||r.customer)&&company?.kind!=='customer')throw Error('연결할 회사를 선택해 주세요.');
      if(r.kind==='log'){
       const people=company!.contacts?.length?company!.contacts:[{id:company!.id+'-contact'}];
       if(r.contactId&&!people.some((p:any)=>p.id===r.contactId))throw Error('해당 회사의 담당자를 선택해 주세요.');
       if(!r.contactId&&!rows.some(p=>p.id===r.id)&&!r.legacyImport)throw Error('담당자를 선택해 주세요.');
       if(r.next&&!/^\d{4}-\d{2}-\d{2}$/.test(r.due||''))throw Error('후속 업무의 기한을 선택해 주세요.');
      }
      if(r.kind==='deal'){
       if(!projectCompanyIds(r).length&&!r.advertiserName?.trim())throw Error('대행사·렙사 또는 광고주를 입력해 주세요.');
       if(r.start&&r.end&&r.end<r.start)throw Error('종료일을 확인해 주세요.');
       for(const role of projectRoles){if(!r[role.key]){if(r[role.contactKey])throw Error('담당자의 회사를 선택해 주세요.');continue;}const party=all.get(r[role.key]);if(party?.kind!=='customer')throw Error('프로젝트 거래처를 확인해 주세요.');if(r[role.contactKey]&&!companyContacts(party).some((p:any)=>p.id===r[role.contactKey]))throw Error('해당 회사의 담당자를 선택해 주세요.');}
       for(const key of ['amount','quotedAmount','wonAmount'])if(r[key]!==undefined&&r[key]!==''&&(!Number.isFinite(Number(r[key]))||Number(r[key])<0))throw Error('금액을 확인해 주세요.');
      }
      if(r.deal&&(all.get(r.deal)?.kind!=='deal'||!projectCompanyIds(all.get(r.deal)!).includes(r.customer)))throw Error('연결된 프로젝트를 확인해 주세요.');
     }
     if(r.url&&!/^https?:\/\//i.test(r.url))throw Error('자료 링크를 확인해 주세요.');
    }
    for(const r of all.values())if(r.kind==='log'&&r.contactId){const company=all.get(r.customer);const people=company?.contacts?.length?company.contacts:[{id:company?.id+'-contact'}];if(!people.some((p:any)=>p.id===r.contactId))throw Error('연락 이력이 있는 담당자는 제거할 수 없습니다.');}
    for(const r of all.values()){
     if(r.kind==='meeting'){const error=meetingValidation(r,[...all.values()]);if(error)throw Error(error);}
     if(r.kind==='deal')for(const role of projectRoles)if(r[role.contactKey]&&!companyContacts(all.get(r[role.key])).some((p:any)=>p.id===r[role.contactKey]))throw Error('프로젝트에 연결된 담당자는 제거할 수 없습니다.');
     if(r.kind==='log'&&r.deal){const deal=all.get(r.deal);if(!deal||!projectCompanyIds(deal).includes(r.customer))throw Error('연락 이력에 연결된 프로젝트 거래처를 확인해 주세요.');}
    }
    const updated=new Date().toISOString();
    const next=[...all.values()].map(r=>{const {legacyImport,...value}=r;return ids.has(r.id)?{...(r.kind==='deal'?withProjectTimeline(rows.find(old=>old.id===r.id),value,updated):r.kind==='task'?withTaskMetadata(rows.find(old=>old.id===r.id),value,updated):value),updated}:value;});
    localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
    notify({upserts:next.filter(r=>ids.has(r.id)),deletes:[]});
    return Response.json({ok:true});
   }
   if(options.method==='DELETE'){
    const id=new URL(path,'https://local.invalid').searchParams.get('id');
    if(rows.some(r=>(r.kind==='log'||r.kind==='deal'||r.kind==='meeting')&&(r.customer===id||r.agency===id||r.rep===id||r.deal===id)))throw Error('연결된 연락 이력을 먼저 정리해 주세요.');
    localStorage.setItem(STORAGE_KEY,JSON.stringify(rows.filter(r=>r.id!==id)));
    if(id)notify({upserts:[],deletes:[id]});
    return Response.json({ok:true});
   }
   return Response.json(rows);
  }catch(e:any){return Response.json({error:e.name==='QuotaExceededError'?'브라우저 저장 공간이 부족합니다.':e.message||'저장하지 못했습니다.'},{status:400});}
 };
 if(typeof navigator!=='undefined'&&navigator.locks&&options.method)return navigator.locks.request(STORAGE_KEY,execute);
 return execute();
}
