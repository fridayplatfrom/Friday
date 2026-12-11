import test from 'node:test';
import assert from 'node:assert/strict';
import {singleFlight,websiteDelivery} from '../extension/delivery-lifecycle.js';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};

test('both runtimes share one delivery owner through ACK loss, rejection and hangs',async()=>{
 for(const mode of ['accepted','lost','hung']){
  const terminal=deferred(),lost=deferred();let starts=0,losses=0,ended=false;
  const flight=websiteDelivery({start:()=>{starts++;if(mode==='lost')throw Error('port closed');if(mode==='hung')return new Promise(()=>{});return {ok:true,started:true};},finished:terminal.promise,onLost:()=>{losses++;lost.resolve();}}).then(value=>{ended=true;return value;});
  if(mode==='lost')await lost.promise;else await Promise.resolve();
  assert.equal(ended,false);terminal.resolve({ok:true,text:'The complete reply'});
  const result=await flight;assert.equal(result.kind,'terminal');assert.equal(result.result.text,'The complete reply');assert.equal(starts,1);assert.equal(losses,mode==='lost'?1:0);
 }
});
test('a positively rejected start is reported without a second send',async()=>{
 let starts=0;const result=await websiteDelivery({start:()=>{starts++;return {ok:false,error:'Editor not ready'};},finished:new Promise(()=>{})});
 assert.equal(result.kind,'rejected');assert.equal(starts,1);
});
test('cancellation before dispatch does not submit a prompt',async()=>{
 let starts=0;const result=await websiteDelivery({start:()=>{starts++;},finished:new Promise(()=>{}),isActive:()=>false});
 assert.equal(result.result.cancelled,true);assert.equal(starts,0);
});
test('overlapping callers share work and a failed preparation releases its guard',async()=>{
 const map=new Map(),gate=deferred();let runs=0;
 const run=()=>{runs++;return gate.promise;};const a=singleFlight(map,'task',run),b=singleFlight(map,'task',run);
 assert.equal(a,b);gate.resolve('ready');assert.equal(await b,'ready');assert.equal(runs,1);
 await assert.rejects(singleFlight(map,'task',()=>{throw Error('failed');}),/failed/);
 assert.equal(await singleFlight(map,'task',()=>42),42);assert.equal(map.size,0);
});
