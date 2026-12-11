// Skip the native intermediate pane only when it has exactly one action.
// Native model selection, handoff, busy locks and errors remain authoritative.
export function installDirectModelMenu({document,Observer=MutationObserver}) {
 let disposed=false,queued=false;const attempted=new WeakSet();
 const scan=()=>{
  queued=false;if(disposed)return;
  for(const menu of document.querySelectorAll('[role="menu"][id$="-menu"]')) {
   if(menu.getAttribute('aria-busy')==='true')continue;
   const items=[...menu.querySelectorAll('[role="menuitem"]')];
   if(items.length!==1||menu.querySelector('[role="menuitemradio"]'))continue;
   const item=items[0];
   if(item.disabled||attempted.has(menu)||!item.querySelector('[data-provider-id="browser-web"][data-model-id]'))continue;
   attempted.add(menu);item.click();
  }
 };
 const schedule=()=>{if(!queued&&!disposed){queued=true;queueMicrotask(scan);}};
 const escape=event=>{
  if(event.key!=='Escape')return;
  for(const menu of document.querySelectorAll('[id$="-menu"]')) {
   if(!attempted.has(menu))continue;
   const trigger=[...document.querySelectorAll('button[aria-controls]')].find(button=>button.getAttribute('aria-controls')===menu.id);
   if(trigger){event.preventDefault();event.stopPropagation();trigger.click();return;}
  }
 };
 document.addEventListener('keydown',escape,true);
 const observer=new Observer(schedule);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-busy','disabled']});schedule();
 return()=>{disposed=true;observer.disconnect();document.removeEventListener('keydown',escape,true);};
}
