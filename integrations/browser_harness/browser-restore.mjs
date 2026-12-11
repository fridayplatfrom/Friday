// Resume only native Browser checkpoints. The upstream button calls restore(),
// which loads the saved URL; it does not replay history, tools or form bodies.
export function installBrowserRestore({document,dock,Observer=MutationObserver}) {
  const attempted=new WeakSet();
  let disposed=false,queued=false;
  const scan=()=>{
    queued=false;if(disposed)return;
    const tabs=dock.openTabs.getSnapshot();
    for(const body of document.querySelectorAll('[data-sidebar-right-tab]')) {
      if(!tabs.some(tab=>tab.kind==='browser'&&tab.tabId===body.dataset.sidebarRightTab))continue;
      for(const section of body.querySelectorAll('section[aria-label]')) {
        if(!['Previously opened','上次打开'].includes(section.getAttribute('aria-label')))continue;
        const button=[...section.querySelectorAll('button')].find(button=>['Restore page','恢复页面'].includes(button.textContent.trim()));
        if(!button||button.disabled||attempted.has(button))continue;
        attempted.add(button);button.click();
      }
    }
  };
  const schedule=()=>{if(!queued&&!disposed){queued=true;queueMicrotask(scan);}};
  const observer=new Observer(schedule);
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  const unsubscribe=dock.openTabs.subscribe?.(schedule);
  schedule();
  return()=>{disposed=true;observer.disconnect();unsubscribe?.();};
}
