import test from 'node:test';
import assert from 'node:assert/strict';
import {PROVIDERS} from '../providers.mjs';
import {validateProviderCatalog,replaceExactlyOnce} from '../provider-contract.mjs';
import {uniqueUserTurn,replyFollowsUser} from '../provider-turns.mjs';
import {taskStatus,elapsedTask,mountTaskStatus} from '../task-status-client.mjs';

test('catalog rejects duplicate ownership, credential URLs, implicit capabilities and incomplete adapters',()=>{
  assert.equal(validateProviderCatalog(PROVIDERS),PROVIDERS);
  for(const mutate of [
    c=>c['grok-web'].selectors.hosts.push('chatgpt.com'),
    c=>c['grok-web'].url='https://u:secret@grok.com/',
    c=>c['grok-web'].url='https://grok.com.evil.test/',
    c=>delete c['grok-web'].capabilities.fileTransfer,
    c=>c['grok-web'].selectors.users=[],
    c=>c['grok-web'].conversationPath='/chat',
  ]){const catalog=structuredClone(PROVIDERS);mutate(catalog);assert.throws(()=>validateProviderCatalog(catalog));}
});
test('generation rejects absent or duplicated markers and preserves literal replacement text',()=>{
  assert.throws(()=>replaceExactlyOnce('a',/marker/,'b','fixture'));
  assert.throws(()=>replaceExactlyOnce('marker marker',/marker/,'b','fixture'));
  assert.equal(replaceExactlyOnce('marker',/marker/,'$& $$','fixture'),'$& $$');
});
test('correlation excludes existing turns, collapses nested selectors and rejects two independent matches',()=>{
  const child={},parent={contains:node=>node===child},older={},next={};
  assert.equal(uniqueUserTurn([older],()=>true,new Set([older])),null);
  assert.equal(uniqueUserTurn([older,next],()=>true,new Set([older])),next);
  assert.equal(uniqueUserTurn([parent,child,parent],()=>true),parent);
  assert.throws(()=>uniqueUserTurn([older,next],()=>true),/multiple user turns/);
});
test('reply ordering rejects disconnected nodes and replies belonging to later user turns',()=>{
  const response={},later={compareDocumentPosition:()=>4};
  const user={compareDocumentPosition:()=>4};
  assert.equal(replyFollowsUser(user,response,[user]),true);
  assert.equal(replyFollowsUser(user,response,[user,later]),false);
  assert.equal(replyFollowsUser({compareDocumentPosition:()=>5},response,[]),false);
});
test('status reflects actual phases, never claims a pending tool succeeded or parses command text',()=>{
  assert.equal(taskStatus({phase:'receiving'}).label,'Receiving reply');
  assert.equal(taskStatus({phase:'requested',tools:[{name:'read',status:'requested'}]}).label,'Reading requested');
  assert.equal(taskStatus({phase:'requested',tools:[{name:'pwsh',arguments:'search and purchase',status:'requested'}]}).label,'Working requested');
  assert.equal(taskStatus({phase:'approval',tools:[{name:'write',status:'requested'}]}).label,'Waiting for approval');
  assert.equal(taskStatus({phase:'completed'}).label,'Completed');
  assert.equal(taskStatus({phase:'completed'},{running:true}).label,'Working');
  assert.equal(taskStatus({phase:'completed'},{offline:true}).label,'Reconnecting');
  assert.equal(elapsedTask({events:[{type:'RUN_STARTED',timestamp:1000}]},62000),'1m 1s');
});

test('status decoration is read-only, preserves native nodes and removes itself on session change',async()=>{
  class Element {
    children=[];attrs={};textContent='';isConnected=true;classList={add:()=>{},remove:()=>{}};
    setAttribute(k,v){this.attrs[k]=v;}
    append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
    remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
  }
  const head=new Element(),native=new Element(),original=new Element();native.append(original);
  let tick,observed,disconnected=false,cleared=false;const requests=[];
  const cleanup=mountTaskStatus({sessionId:'session-a',document:{head,body:{},createElement:()=>new Element(),querySelectorAll:()=>[native]},
    MutationObserver:class{constructor(fn){observed=fn;}observe(){}disconnect(){disconnected=true;}},setInterval:fn=>{tick=fn;return 1;},clearInterval:()=>{cleared=true;},now:()=>62000,
    fetch:async(url,options)=>{requests.push({url,options});return {ok:true,json:async()=>({revision:1,phase:'receiving',events:[{type:'RUN_STARTED',timestamp:1000}]})};}});
  await new Promise(resolve=>setImmediate(resolve));observed();assert.equal(native.children[0],original);assert.equal(native.children.length,2);
  assert.equal(native.children[1].children[1].textContent,'Receiving reply');
  assert.equal(native.children[1].children[2].textContent,'1m 1s');
  assert.equal(requests.length,1);assert.ok(requests[0].url.startsWith('/browser-models/activity/session-a?'));assert.equal(requests[0].options.method,undefined);
  cleanup();tick();observed();assert.deepEqual(native.children,[original]);assert.equal(head.children.length,0);assert.ok(disconnected&&cleared);assert.ok(requests[0].options.signal.aborted);
});
