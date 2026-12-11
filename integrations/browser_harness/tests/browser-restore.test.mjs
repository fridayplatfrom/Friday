import test from 'node:test';import assert from 'node:assert/strict';
import {installBrowserRestore} from '../browser-restore.mjs';
function fixture(){
 let notify,subscribed;const tabs=[],bodies=[];
 class Observer{constructor(callback){notify=callback;}observe(){}disconnect(){notify=null;}}
 const dock={openTabs:{getSnapshot:()=>tabs,subscribe:callback=>{subscribed=callback;return()=>{subscribed=null;};}}};
 const document={body:{},querySelectorAll:()=>bodies};
 const add=(id,kind='browser',label='Previously opened')=>{
   const button={textContent:label==='上次打开'?'恢复页面':'Restore page',disabled:false,count:0,click(){this.count++;}};
   const section={getAttribute:()=>label,querySelectorAll:()=>[button]};
   tabs.push({tabId:id,kind});bodies.push({dataset:{sidebarRightTab:id},querySelectorAll:()=>[section]});return button;
 };
 return {add,install:()=>installBrowserRestore({document,dock,Observer}),notify:()=>notify?.(),subscribed:()=>subscribed?.()};
}
test('automatically restores saved native browser tabs once, without selecting tabs or invoking tools',async()=>{
 const f=fixture(),a=f.add('one'),b=f.add('two','browser','上次打开'),provider=f.add('provider','friday-provider-chatgpt-web'),unrelated=f.add('other','browser','Other panel');
 const stop=f.install();await Promise.resolve();assert.equal(a.count,1);assert.equal(b.count,1);assert.equal(provider.count,0);assert.equal(unrelated.count,0);
 for(let i=0;i<10;i++){f.notify();f.subscribed();await Promise.resolve();}assert.equal(a.count,1);assert.equal(b.count,1);stop();
});
test('waits for native mount readiness, restores later-mounted tabs, and stops after cleanup',async()=>{
 const f=fixture(),a=f.add('one');a.disabled=true;const stop=f.install();await Promise.resolve();assert.equal(a.count,0);
 a.disabled=false;f.notify();await Promise.resolve();assert.equal(a.count,1);
 const b=f.add('later');f.notify();await Promise.resolve();assert.equal(b.count,1);
 const c=f.add('disposed');f.notify();stop();await Promise.resolve();assert.equal(c.count,0);
});
