import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmBrowserSession,withBrowserSession} from '../browser-session-ready.mjs';
const first='session-00000000-0000-0000-0000-000000000001';
const second='session-00000000-0000-0000-0000-000000000002';

test('new selected conversation repairs stale desktop selection before opening its tabs',async()=>{
 let saved=first;const opened=[];
 const options={sessionId:second,currentSession:()=>second,confirm:async id=>{saved=id;return {sessionId:saved};}};
 await withBrowserSession(options,()=>opened.push({session:saved,url:'https://one.test'}));
 await withBrowserSession(options,()=>opened.push({session:saved,url:'https://two.test'}));
 assert.deepEqual(opened,[{session:second,url:'https://one.test'},{session:second,url:'https://two.test'}]);
});
test('waits for delayed new native surface without opening an old conversation tab',async()=>{
 let selected=first,waits=0,confirmations=0,opens=0;
 await withBrowserSession({sessionId:second,currentSession:()=>selected,confirm:async id=>{confirmations++;return {sessionId:id};},wait:async()=>{if(++waits===2)selected=second;}},()=>opens++);
 assert.equal(waits,2);assert.equal(confirmations,1);assert.equal(opens,1);
});
test('wrong conversation and absent surface time out with zero confirmations or operations',async()=>{
 for(const selected of [first,undefined]){
  let confirmations=0,opens=0;
  await assert.rejects(withBrowserSession({sessionId:second,currentSession:()=>selected,attempts:2,wait:async()=>{},confirm:async()=>{confirmations++;}},()=>opens++),/not on screen/);
  assert.equal(confirmations,0);assert.equal(opens,0);
 }
});
test('session switch during confirmation aborts before any browser operation',async()=>{
 let selected=second,opens=0;
 await assert.rejects(withBrowserSession({sessionId:second,currentSession:()=>selected,confirm:async id=>{selected=first;return {sessionId:id};}},()=>opens++),/changed/);
 assert.equal(opens,0);
});
test('missing, wrong or rejected acknowledgement never dispatches an operation',async()=>{
 for(const confirm of [async()=>undefined,async()=>({sessionId:first}),async()=>{throw Error('renderer reload');}]){
  let opens=0;await assert.rejects(withBrowserSession({sessionId:second,currentSession:()=>second,confirm},()=>opens++));assert.equal(opens,0);
 }
});
test('a browser operation failure is propagated without replay',async()=>{
 let calls=0;
 await assert.rejects(withBrowserSession({sessionId:second,currentSession:()=>second,confirm:async id=>({sessionId:id})},()=>{calls++;throw Error('uncertain action');}),/uncertain action/);
 assert.equal(calls,1);
});
test('invalid session identity is rejected before requesting confirmation',async()=>{
 let calls=0;await assert.rejects(confirmBrowserSession({sessionId:'other',currentSession:()=>second,confirm:async()=>calls++}),/Invalid task conversation/);assert.equal(calls,0);
});
