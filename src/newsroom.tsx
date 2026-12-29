import {useEffect, useState} from 'react';
import {HStack} from '@astryxdesign/core/HStack';
import {Heading} from '@astryxdesign/core/Heading';
import {ArrowUpRight, ChevronDown} from 'lucide-react';
import initial from '../news/feed.json';
import {newsSections, sectorNames, validEdition, type Edition, type Story} from './news';

const indexUrl='https://raw.githubusercontent.com/yjseo5589-create/luux-sales/main/news/feed.json';
let latest:Edition=initial;

function useEdition() {
  const [edition,setEdition]=useState(latest);
  useEffect(()=>{
    if(location.protocol==='file:') return;
    let active = true;
    let request:AbortController|undefined;
    async function refresh(){
      if(document.hidden || request) return;
      request = new AbortController();
      const timeout = window.setTimeout(()=>request?.abort(),12000);
      try {
        const response=await fetch(indexUrl,{signal:request.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-cache'});
        if(!response.ok) throw Error();
        const data:unknown=await response.json();
        if(!validEdition(data)) throw Error();
        if(active){
          if(Date.parse(data.updated)>Date.parse(latest.updated)) latest=data;
          setEdition(latest);
        }
      } catch { /* Keep the last valid edition on network failures. */ }
      finally {window.clearTimeout(timeout);request=undefined;}
    }
    refresh();
    const timer=window.setInterval(refresh,5*60*1000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    return ()=>{active=false;request?.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh);};
  },[]);
  return edition;
}

function Credit({story}:{story:Story}) {
  return <small className="news-credit">
    <strong>{story.topic}</strong>
    <em>{story.source}</em>
    <time dateTime={story.date}>{story.date.slice(0,10).replaceAll('-','.')}</time>
  </small>;
}

function Desk({name,items}:{name:string;items:Story[]}) {
  const [first,setFirst]=useState(1);
  const scrollable=items.length>5;
  return <section className="news-desk">
    <HStack as="header" className="news-desk-heading" hAlign="between" vAlign="center" gap={2}>
      <Heading level={2}>{name}</Heading>
      <small>{scrollable && (first+'–'+(first+4)+' / ')}{items.length}건</small>
    </HStack>
    <ul aria-label={name+' 기사'} tabIndex={scrollable?0:undefined}
      onScroll={scrollable?event=>{
        const list=event.currentTarget;
        const row=list.scrollHeight/items.length;
        setFirst(Math.max(1,Math.min(items.length-4,1+Math.round(list.scrollTop/row))));
      }:undefined}>
      {items.map(item=><li key={item.url}>
        <a title={item.title} href={item.url} target="_blank" rel="noopener noreferrer">
          <b>{item.title}</b><Credit story={item}/><ArrowUpRight size={16} aria-hidden="true"/>
          <small className="sr-only">원문 새 탭에서 열기</small>
        </a>
      </li>)}
    </ul>
  </section>;
}

export default function Newsroom() {
  const edition=useEdition();
  const [selected,setSelected]=useState('');
  const options=sectorNames(edition.stories);
  const sector=options.includes(selected)?selected:'';
  const groups=newsSections(edition.stories,sector);
  const count=[...groups.values()].reduce((n,group)=>n+group.length,0);
  return <section className="newsroom" aria-label="뉴스룸 기사">
    <HStack as="header" className="page-heading news-bar" hAlign="between" vAlign="center" gap={2}>
      <Heading level={1}>뉴스룸</Heading>
      <output className="sr-only" aria-live="polite">{count}건</output>
      <label><select aria-label="카테고리 선택" value={sector} onChange={e=>setSelected(e.currentTarget.value)}>
        <option value="">전체 보기</option>{options.map(name=><option key={name}>{name}</option>)}
      </select><ChevronDown size={15} aria-hidden="true"/></label>
    </HStack>
    <section className="news-grid news-groups" aria-label="카테고리별 기사">
      {[...groups].map(([name,items])=>
        <Desk key={JSON.stringify([name,sector,edition.updated])} name={name} items={items}/>)}
      {!count && <p role="status" className="dashboard-empty">조건에 맞는 기사가 없습니다.</p>}
    </section>
  </section>;
}
