export type Story = {title:string; date:string; url:string; source:string; sector:string; topic:string};
export type Edition = {updated:string; stories:Story[]};
const categories = ['옥외광고','광고·마케팅','AI'];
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
      if (!item || !categories.includes(item.sector) || ![item.title,item.date,item.topic,item.url,item.source].every(x=>typeof x==='string') ||
          !item.title.trim() || !Number.isFinite(Date.parse(item.date))) return false;
      try {
        const link = new URL(item.url);
        return link.protocol==='https:' && !link.username && !link.password && !link.port && allowed.has(link.hostname) &&
          (link.hostname!=='news.google.com' || /^\/rss\/articles\/[a-zA-Z0-9_-]+$/.test(link.pathname));
      } catch {return false;}
    }) && sectorNames(data.stories).length === categories.length;
}

export function sectorNames(stories: Story[]) {
  return categories.filter(name=>stories.some(story=>story.sector===name));
}
export function newsSections(stories:Story[], sector:string) {
  const groups = new Map<string,Story[]>();
  for (const name of categories) {
    if (sector && sector!==name) continue;
    const items=stories.filter(story=>story.sector===name);
    if (items.length) groups.set(name,items);
  }
  return groups;
}
