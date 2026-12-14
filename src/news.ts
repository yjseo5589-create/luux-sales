export type Story = {title:string; date:string; url:string; source:string; sector:string; topic:string};
export type Edition = {updated:string; stories:Story[]};
const allowed = new Set([
  'www.newswire.co.kr', 'news.google.com',
  'www.yna.co.kr', 'www.hankyung.com',
  'www.mk.co.kr',
  'www.donga.com',
  'www.etnews.com',
  'zdnet.co.kr',
  'news.samsung.com',
  'news.sktelecom.com',
  'cjnews.cj.net',
  'www.shinsegaegroupnewsroom.com',
  'www.foodnews.co.kr',
  'www.gameple.co.kr',
  'www.madtimes.co.kr',
  'www.brandbrief.co.kr',
]);
export function validEdition(value: unknown): value is Edition {
  const data = value as Edition;
  return !!data && typeof data.updated === 'string' && Number.isFinite(Date.parse(data.updated)) &&
    Array.isArray(data.stories) && data.stories.length > 0 && data.stories.length <= 480 &&
    data.stories.every(item => {
      if (!item || ['산업','기업 소식','기타'].includes(item.sector) || ![item.title,item.date,item.sector,item.topic,item.url,item.source].every(x=>typeof x==='string') ||
          !item.title.trim() || !item.sector.trim() || !Number.isFinite(Date.parse(item.date))) return false;
      try {
        const link = new URL(item.url);
        return link.protocol==='https:' && !link.username && !link.password && !link.port && allowed.has(link.hostname) &&
          (link.hostname!=='news.google.com' || /^\/rss\/articles\/[a-zA-Z0-9_-]+$/.test(link.pathname));
      } catch {return false;}
    });
}

export function sectorNames(stories: Story[]) {
  const pinned = ['옥외광고','광고·마케팅'];
  const rank = (name:string)=> pinned.includes(name) ? pinned.indexOf(name) : pinned.length;
  return [...new Set(stories.map(s=>s.sector))].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'ko'));
}
export function newsSections(stories:Story[], sector:string) {
  const groups = new Map<string,Story[]>();
  for(const story of stories) {
    if (sector && sector!==story.sector) continue;
    if (!groups.has(story.sector)) groups.set(story.sector,[]);
    groups.get(story.sector)!.push(story);
  }
  // Preserve the order of opportunities from the daily edition.
  const ordered = new Map<string,Story[]>();
  // Put shorter desks together so a sparse column doesn't leave a large gap.
  const rank = (name:string)=> name==='옥외광고' ? 7 : name==='광고·마케팅' ? 6 : Math.min(groups.get(name)?.length??0,5);
  for(const name of sectorNames(stories).sort((a,b)=>rank(b)-rank(a))) {
    const list=groups.get(name);
    if(list) ordered.set(name,list);
  }
  return ordered;
}
