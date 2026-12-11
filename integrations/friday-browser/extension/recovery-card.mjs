export function recoveryInfo(task){
 if(!task)return null;const receipts=task.receipts||[],unknown=task.uncertain||receipts.some(r=>r.status==='uncertain'||r.status==='started'&&task.phase!=='executing'),last=receipts.at(-1),failedCheck=last&&(last.evidence?.state==='mismatch'||['assert_state','wait_for'].includes(last.name)&&last.result?.passed===false);
 if(!task.userPaused&&!unknown&&!failedCheck&&task.phase!=='interrupted')return null;
 const kind=unknown?'uncertain':task.userPaused?'paused':failedCheck?'verification':task.pendingCall?.approved?'approved':'connection';
 return {kind,title:kind==='paused'?(task.phase==='executing'?'Pausing after the current action':'Paused · You have control'):kind==='uncertain'?'Check the last action':kind==='verification'?'Expected result not observed':kind==='approved'?'Approval saved':'Connection needs attention',detail:kind==='paused'?'Resume reads the current page and discards old, undispatched actions.':kind==='uncertain'?'An action may already have run. Inspect the page; Friday will not repeat it automatically.':kind==='verification'?'The check did not pass. Inspect or wait for the result before repeating a write.':kind==='approved'?'Friday will check the page before continuing the approved action.':task.job?.api?'The receipts are saved. Continue starts a new API inference; uncommitted tools are not executed or replayed.':'The saved request and receipts are retained. Reconnect checks the existing reply.',lastVerified:receipts.findLast(r=>r.status==='completed')?.name||null,canInspect:task.phase!=='executing'&&!!task.tabIds?.length,canResume:!!task.userPaused&&!unknown&&task.phase!=='executing',inspection:task.inspection};
}
export function renderRecovery(container,task,{inspect,resume}={}){
 const info=recoveryInfo(task);container.hidden=!info;if(!info){container.replaceChildren();return;}const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;},title=el('strong',info.title),detail=el('p',info.detail),actions=el('div','');actions.className='recovery-actions';
 if(info.lastVerified)detail.append(el('small','Last completed step: '+info.lastVerified.replaceAll('_',' ')));
 if(info.canInspect){const button=el('button',task.interruptedActionId?'Check result':'Inspect page');button.type='button';button.onclick=()=>inspect?.();actions.append(button);}
 if(info.canResume){const button=el('button','Resume task');button.type='button';button.onclick=()=>resume?.();actions.append(button);}
 container.replaceChildren(title,detail,actions);
 if(info.inspection){
  const views=info.inspection.views,observed=views.filter(v=>v.after).length;
  container.append(el('small',observed?(observed===1?'1 page checked':observed+' pages checked'):'Could not read the saved page'));
  if(task.interruptedActionId)for(const view of views){
   const contents=view.after?.text?.trim().slice(0,500)||view.error;
   if(contents)container.append(el('p',contents));
  }
 }
}
