export type ProjectRecord={id:string;kind:string;[key:string]:any};
export const projectStages=['제안 준비','제안 완료','협의 중','수주','미수주','집행 중','완료'];
export const projectRoles=[
 {key:'customer',contactKey:'advertiserContactId',label:'광고주',required:false},
 {key:'agency',contactKey:'agencyContactId',label:'대행사',required:false},
 {key:'rep',contactKey:'repContactId',label:'렙사',required:false},
] as const;
export function companyContacts(r:ProjectRecord|undefined){return r?.contacts?.length?r.contacts:r?[{id:r.id+'-contact',contact:r.contact||'',position:r.position||'',department:r.department||'',phone:r.phone||'',officePhone:r.officePhone||'',email:r.email||''}]:[];}
export function projectCompanyIds(r:ProjectRecord):string[]{return [...new Set([r.customer,r.agency,r.rep].filter(Boolean))] as string[];}
export const projectDisplayRoles=[projectRoles[1],projectRoles[2],projectRoles[0]];
// An operating partner can handle the campaign for a separately named advertiser.
export function advertiserName(r:ProjectRecord,rows:ProjectRecord[]):string{
 if(r.customerRole==='operator')return r.advertiserName||'';
 return rows.find(c=>c.kind==='customer'&&c.id===r.customer)?.name||r.advertiserName||'';}
export function projectStage(r:ProjectRecord):string{
 if(projectStages.includes(r.stage))return r.stage;
 if(r.stage==='결과 확정')return projectResult(r)==='성공'?'수주':projectResult(r)==='실패'?'미수주':'협의 중';
 return ({'진행 중':'집행 중','실주':'미수주','보류':'협의 중','접촉 전':'제안 준비','접촉 중':'제안 준비'} as Record<string,string>)[r.stage]||'제안 준비';
}
export function projectResult(r:ProjectRecord):string{
 if(['성공','실패'].includes(r.result))return r.result;
 if(r.result==='수주')return '성공';
 if(r.result==='미수주'||r.result==='실주')return '실패';
 if(r.result===undefined)return ({'수주':'성공','실주':'실패'} as Record<string,string>)[r.stage]||'';
 return '';
}
export function filterProjects(rows:ProjectRecord[],query='',stage='진행 중'):ProjectRecord[]{
 const companyRows=new Map(rows.filter(r=>r.kind==='customer').map(r=>[r.id,r]));const companies=new Map([...companyRows].map(([id,r])=>[id,r.name]));const needle=query.trim().toLocaleLowerCase('ko-KR');
 return rows.filter(r=>r.kind==='deal').filter(r=>stage==='전체'||(stage==='진행 중'?!['완료','미수주'].includes(projectStage(r))&&r.result!=='보류'&&r.stage!=='보류':projectStage(r)===stage)).filter(r=>!needle||[r.name,r.advertiserName,r.next,r.note,r.resultReason,...projectCompanyIds(r).map(id=>companies.get(id)),...projectRoles.flatMap(role=>{const person=companyContacts(companyRows.get(r[role.key])).find((p:any)=>p.id===r[role.contactKey]);return person?[person.contact,person.department,person.position]:[]})].join(' ').toLocaleLowerCase('ko-KR').includes(needle)).sort((a,b)=>(b.updated||'').localeCompare(a.updated||'')||a.name.localeCompare(b.name,'ko'));
}
