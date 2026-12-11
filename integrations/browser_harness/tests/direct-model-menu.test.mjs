import test from 'node:test';import assert from 'node:assert/strict';
import {installDirectModelMenu} from '../direct-model-menu.mjs';
test('skips only the redundant native browser-model pane and never selects a model itself',async()=>{
 let notify;const items=[];const make=(count=1,provider=true,busy=false)=>{
  const button={count:0,click(){this.count++;},querySelector:()=>provider?{}:null};
  const menu={getAttribute:()=>busy?'true':'false',querySelector:()=>null,querySelectorAll:()=>Array.from({length:count},()=>button)};items.push(menu);return button;
 };
 const direct=make(),reasoning=make(2),api=make(1,false),busy=make(1,true,true);
 const cleanup=installDirectModelMenu({document:{body:{},addEventListener(){},removeEventListener(){},querySelectorAll:()=>items},Observer:class{constructor(fn){notify=fn;}observe(){}disconnect(){}}});
 await Promise.resolve();assert.equal(direct.count,1);for(const b of [reasoning,api,busy])assert.equal(b.count,0);
 notify();await Promise.resolve();assert.equal(direct.count,1);cleanup();
});

test('Escape closes the direct list rather than reopening the intermediate pane',async()=>{
 let keydown,notify,opens=0,closed=0;let root=true;
 const item=()=>({querySelector:()=>({}),click(){opens++;root=false;}});
 const menu={id:'native-menu',getAttribute:()=>false,querySelector:()=>null,querySelectorAll:()=>root?[item()]:[]};
 const trigger={getAttribute:()=>menu.id,click(){closed++;}};
 const document={body:{},addEventListener:(_,fn)=>{keydown=fn;},removeEventListener:()=>{keydown=null;},querySelectorAll:selector=>selector==='button[aria-controls]'?[trigger]:[menu]};
 const stop=installDirectModelMenu({document,Observer:class{constructor(fn){notify=fn;}observe(){}disconnect(){}}});await Promise.resolve();assert.equal(opens,1);
 root=true;notify();await Promise.resolve();assert.equal(opens,1);let prevented=false;
 keydown({key:'Escape',preventDefault(){prevented=true;},stopPropagation(){}});assert.equal(closed,1);assert.equal(prevented,true);stop();assert.equal(keydown,null);
});
