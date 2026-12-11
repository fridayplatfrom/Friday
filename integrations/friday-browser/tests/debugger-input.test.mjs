import test from 'node:test';import assert from 'node:assert/strict';import {NativeInput} from '../extension/debugger-input.mjs';
const fixture=(failure=false)=>{const commands=[];let detached=0;const chrome={permissions:{async contains(){return true;}},debugger:{async attach(){},async detach(){detached++;},async sendCommand(_target,method,params){commands.push({method,params});if(failure)throw Error('connection lost');return {data:'image'};}}};return {input:new NativeInput(chrome),commands,detached:()=>detached};};
test('native keyboard focus never clicks the element before Enter',async()=>{const f=fixture();await f.input.run(1,{name:'press',arguments:{key:'Enter'}},{x:10,y:10});assert.equal(f.commands.filter(c=>c.method==='Input.dispatchMouseEvent'&&c.params.type==='mousePressed').length,0);assert.equal(f.commands.filter(c=>c.params.key==='Enter').length,2);assert.equal(f.commands.find(c=>c.params.type==='keyDown').params.text,'\r');assert.equal(f.detached(),1);});
test('native click emits one press/release and detaches',async()=>{const f=fixture();await f.input.run(1,{name:'click',arguments:{}},{x:10,y:10});assert.equal(f.commands.filter(c=>c.params.type==='mousePressed').length,1);assert.equal(f.detached(),1);});
test('input protection is prepared before each native event and a Stop during preparation sends no event',async()=>{const f=fixture();let active=true,calls=0;await assert.rejects(f.input.run(1,{name:'click',arguments:{}},{x:10,y:10},{isActive:()=>active,beforeInput:async()=>{calls++;active=false;}}),/cancelled/);assert.equal(calls,1);assert.equal(f.commands.length,0);assert.equal(f.detached(),1);});
test('transport failure detaches and never retries input',async()=>{const f=fixture(true);await assert.rejects(f.input.run(1,{name:'click',arguments:{}},{x:10,y:10}),/lost/);assert.equal(f.commands.length,1);assert.equal(f.detached(),1);});
test('unavailable permission and unsupported child frames fail before input',async()=>{const f=fixture();await assert.rejects(f.input.run(1,{name:'click',arguments:{frameId:2}},{x:0,y:0}),/child frames/);assert.equal(f.commands.length,0);});
test('user screen selection supports lossless capture without enabling or dispatching input',async()=>{const f=fixture();assert.equal(await f.input.screenshot(1,{format:'png'}),'data:image/png;base64,image');assert.deepEqual(f.commands,[{method:'Page.captureScreenshot',params:{format:'png'}}]);assert.equal(f.detached(),1);await assert.rejects(f.input.screenshot(1,{format:'html'}),/Unsupported/);assert.equal(f.commands.length,1);});

test('Stop during debugger attachment prevents all input and still detaches',async()=>{
 const f=fixture();let active=true;f.input.chrome.debugger.attach=async()=>{active=false;};
 await assert.rejects(f.input.run(1,{name:'click',arguments:{}},{x:10,y:10},{isActive:()=>active}),/cancelled/);
 assert.equal(f.commands.length,0);assert.equal(f.detached(),1);
});
test('Stop during typing releases the last pressed key but cannot type another character',async()=>{
 const f=fixture();let active=true;const send=f.input.chrome.debugger.sendCommand;
 f.input.chrome.debugger.sendCommand=async(...args)=>{const result=await send(...args);if(args[2].type==='keyDown')active=false;return result;};
 await assert.rejects(f.input.run(1,{name:'type',arguments:{text:'AB'}},{x:10,y:10},{isActive:()=>active}),/cancelled/);
 assert.deepEqual(f.commands.filter(c=>c.method==='Input.dispatchKeyEvent').map(c=>[c.params.type,c.params.key]),[['keyDown','A'],['keyUp','A']]);assert.equal(f.detached(),1);
});
