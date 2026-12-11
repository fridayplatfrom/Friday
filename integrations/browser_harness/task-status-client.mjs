/** Small, read-only presentation adapter over native Harness activity. */
export function taskStatus(activity = {}, {running = false, offline = false} = {}) {
  if (offline) return {icon:'🔄', label:'Reconnecting', detail:'Waiting for Friday to reconnect'};
  const phases = {
    completed:['✅','Completed'], error:['⚠️','Needs attention'], cancelled:['⏹️','Stopped'],
    interrupted:['⏸️','Interrupted'], paused:['⏸️','Paused'], approval:['✋','Waiting for approval'],
    question:['💬','Waiting for your answer'], waiting:['⏳','Waiting'], queued:['⏳','Queued'],
    reconnecting:['🔄','Connecting'], uploading:['📤','Uploading'], receiving:['💬','Receiving reply'],
    generating:['🎨','Creating image'], thinking:['💭','Thinking']
  };
  const terminal = ['completed','error','cancelled','interrupted','paused'].includes(activity.phase);
  // Native running state is authoritative if its activity projection is briefly older.
  if (running && terminal) return {icon:'⚙️',label:'Working',detail:''};
  let [icon,label] = phases[activity.phase] || ['⚙️','Working'];
  const pending = (activity.tools || []).filter(tool=>tool.status === 'requested').at(-1);
  if (pending && ['requested','executing'].includes(activity.phase)) {
    const name = pending.name || '';
    if (/(?:search|grep|glob)/i.test(name)) [icon,label]=['🔎','Searching'];
    else if (/(?:read|inspect|snapshot|friday_tools)/i.test(name)) [icon,label]=['📖','Reading'];
    else if (/(?:write|edit|patch)/i.test(name)) [icon,label]=['✍️','Writing'];
    else if (/browser|navigate|click|scroll/i.test(name)) [icon,label]=['🌐','Browsing'];
    label += ' requested'; // A tool request is not proof of successful execution.
  }
  return {icon,label,detail:String(activity.message || '').slice(0,500)};
}

export function elapsedTask(activity, now) {
  const started = (activity?.events || []).findLast(e=>e.type === 'RUN_STARTED')?.timestamp;
  if (!Number.isFinite(started) || now < started) return '';
  const seconds = Math.floor((now-started)/1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds/60)}m ${seconds%60}s`;
}

/** Decorate the native running row; never replace React-owned nodes or run tasks. */
export function mountTaskStatus({sessionId,document=globalThis.document,fetch=globalThis.fetch,
  MutationObserver=globalThis.MutationObserver,setInterval=globalThis.setInterval,clearInterval=globalThis.clearInterval,
  now=Date.now}={}) {
  if (!sessionId || !document) return ()=>{};
  let disposed=false, activity={}, offline=false, pending=false, revision=0;
  const owned=new Map(),abort=new AbortController();
  const style=document.createElement('style');
  style.textContent='[data-chat-running].friday-status-enhanced>:not(.friday-task-progress){display:none!important}.friday-task-progress{display:flex;gap:8px;align-items:center;color:var(--dsw-alias-label-secondary,#c4bdd0);font-size:12px}.friday-task-progress time{opacity:.7;font-variant-numeric:tabular-nums}';
  document.head.append(style);
  function render() {
    if(disposed)return;
    for(const node of document.querySelectorAll('[data-chat-running]')) {
      let item=owned.get(node);
      if(!item){
        const row=document.createElement('span'),icon=document.createElement('span'),label=document.createElement('span'),clock=document.createElement('time');
        row.className='friday-task-progress';icon.setAttribute('aria-hidden','true');
        label.setAttribute('role','status');label.setAttribute('aria-live','polite');clock.setAttribute('aria-hidden','true');
        row.append(icon,label,clock);node.append(row);node.classList.add('friday-status-enhanced');
        item={row,icon,label,clock};owned.set(node,item);
      }
      const status=taskStatus(activity,{running:true,offline});
      for(const [element,value]of [[item.icon,status.icon],[item.label,status.label],[item.clock,elapsedTask(activity,now())]])if(element.textContent!==value)element.textContent=value;
      if(item.row.title!==status.detail)item.row.title=status.detail;
    }
    for(const [node,item]of owned)if(node.isConnected===false){item.row.remove();owned.delete(node);}
  }
  async function refresh() {
    if(pending || disposed)return;pending=true;
    try{
      const response=await fetch(`/browser-models/activity/${encodeURIComponent(sessionId)}?after=${revision}`,{
        headers:{'X-Harness-Models':'1'},credentials:'same-origin',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(8000)])});
      if(!response.ok)throw Error('Activity unavailable');
      const value=await response.json();if(disposed)return;
      if(!value.unchanged){activity={...value,events:value.reset?value.events:[...(activity.events||[]),...(value.events||[])].slice(-180)};revision=value.revision||0;}
      offline=false;
    }catch{if(!disposed)offline=true;}finally{pending=false;render();}
  }
  const observer=new MutationObserver(render);observer.observe(document.body,{childList:true,subtree:true});
  const timer=setInterval(()=>{render();void refresh();},1500);render();void refresh();
  return()=>{disposed=true;abort.abort();clearInterval(timer);observer.disconnect();style.remove();for(const [node,item]of owned){item.row.remove();node.classList.remove('friday-status-enhanced');}owned.clear();};
}
