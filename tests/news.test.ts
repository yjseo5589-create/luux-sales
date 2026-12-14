import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validEdition,newsSections,sectorNames} from '../src/news.ts';

const feed=JSON.parse(readFileSync(new URL('../news/feed.json',import.meta.url),'utf8'));
assert.ok(validEdition(feed));
const stories=feed.stories;
const all=newsSections(stories,'');
const ids=[...all.values()].flat().map(s=>s.url);
assert.equal(new Set(ids).size,stories.length);
assert.equal(ids.length,stories.length);
assert.ok(stories.every(s=>s.topic));
assert.equal(newsSections(stories,'없는 업종').size,0);
for(const sector of sectorNames(stories)){
  const selected=newsSections(stories,sector);
  assert.equal(selected.size,1);
  assert.deepEqual(selected.get(sector),stories.filter(s=>s.sector===sector));
}
const story={...stories[0],sector:'옥외광고',title:'광화문 룩스 광고 사례'};
for(const url of ['javascript:alert(1)','https://news.google.com/url?url=bad','http://www.newswire.co.kr/','https://www.donga.com.other.example/']){
  assert.equal(validEdition({...feed,stories:[{...story,url}]}),false);
}
for (const sector of ['산업','기업 소식','기타']) {
  assert.equal(validEdition({...feed,stories:[{...story,sector}]}),false);
}
assert.equal(validEdition({updated:'invalid',stories:[]}),false);
console.log('PASS: newsroom feed validation, safe links, opportunity tags, unique categories and industry filter');
