// Track light on raised controls only. No event data is stored beyond the next paint.
export function glassLighting(){
  const media=matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)');
  let frame=0;
  function illuminate({target,clientX,clientY}:PointerEvent){
    if(media.matches||!(target instanceof Element))return;
    const surface=target.closest<HTMLElement>('.btn.primary,.register-action,.modal-footer .btn,.task-edit-actions .btn,.confirm-sheet .btn,.shortcut,.entry-pad button,.searchbox,.sidebar nav .nav');
    if(!surface||surface.matches(':disabled')||surface.closest('[data-panning],.navigation-dragging'))return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(!surface.isConnected)return;
      const box=surface.getBoundingClientRect();
      if(!box.width||!box.height)return;
      surface.style.setProperty('--shine-x',Math.round(100*(clientX-box.left)/box.width)+'%');
      surface.style.setProperty('--shine-y',Math.round(100*(clientY-box.top)/box.height)+'%');
    });
  }
  document.addEventListener('pointerdown',illuminate,{passive:true});
  document.addEventListener('pointermove',illuminate,{passive:true});
  return ()=>{
    cancelAnimationFrame(frame);
    document.removeEventListener('pointerdown',illuminate);
    document.removeEventListener('pointermove',illuminate);
  };
}

// Keep the native focus trap until the closing frame. An intervening navigation
// or an already handled request must not trigger a second edit or confirmation.
export async function dismissSheet(el:HTMLDialogElement|null,value='cancel'){
  if(!el?.open||el.hasAttribute('data-leaving'))return false;
  el.setAttribute('data-leaving','');
  try {
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const motion=el.getAnimations().filter(a=>a instanceof CSSAnimation);
      await Promise.allSettled(motion.map(a=>a.finished));
    }
    if(!el.isConnected||!el.open)return false;
    el.close(value);
    return true;
  }finally{
    el.removeAttribute('data-leaving');
  }
}
