import {dismissSheet} from './glass';
import {useLayoutEffect, useRef, useState} from 'react';

type Prompt = {title:string; message:string; action:string};
export type Ask = (prompt:Prompt) => Promise<boolean>;

// A fresh dialog per request prevents an earlier returnValue being reused on Escape.
export function useConfirmation(){
  const [prompt,setPrompt]=useState<Prompt|null>(null);
  const pending=useRef<((answer:boolean)=>void)|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const ask:Ask=next=>new Promise(resolve=>{
    if(pending.current){resolve(false);return}
    pending.current=resolve;
    setPrompt(next);
  });
  useLayoutEffect(()=>{
    const el=dialog.current;
    if(!prompt||!el)return;
    el.showModal();
    el.querySelector('button')?.focus({preventScroll:true});
    const cancel=()=>el.close('cancel');
    window.addEventListener('hashchange',cancel);
    return ()=>{
      window.removeEventListener('hashchange',cancel);
      pending.current?.(false);
      pending.current=null;
    };
  },[prompt]);
  const confirmation=prompt&&(
    <dialog ref={dialog} className="confirm-sheet" aria-labelledby="confirm-title" aria-describedby="confirm-body"
      onClick={event=>{if(event.target===event.currentTarget)void dismissSheet(dialog.current)}}
      onCancel={event=>{event.preventDefault();void dismissSheet(dialog.current)}}
      onClose={event=>{
        pending.current?.(event.currentTarget.returnValue==='confirm');
        pending.current=null;
        setPrompt(null);
      }}>
      <section>
        <h2 id="confirm-title">{prompt.title}</h2>
        <p id="confirm-body">{prompt.message}</p>
        <footer>
          <button className="btn" type="button" onClick={()=>dismissSheet(dialog.current)}>취소</button>
          <button className="btn primary" type="button" onClick={()=>dismissSheet(dialog.current,'confirm')}>{prompt.action}</button>
        </footer>
      </section>
    </dialog>
  );
  return {ask,confirmation};
}
