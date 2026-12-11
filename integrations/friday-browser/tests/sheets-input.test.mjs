import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCall,needsApproval,initialPrompt} from '../extension/core.mjs';
import {NativeInput} from '../extension/debugger-input.mjs';
import {SharedEngine} from '../extension/shared-engine.mjs';
const args={tabId:22,documentId:'doc',elementId:'e1'};
const fixture=failAt=>{const commands=[];let attached=0,detached=0;const chrome={permissions:{async contains(){return true;}},debugger:{async attach(){attached++;},async detach(){detached++;},async sendCommand(_t,method,params){commands.push({method,params});if(commands.length===failAt)throw Error('Lost input transport');}}};return {input:new NativeInput(chrome),commands,attached:()=>attached,detached:()=>detached};};
test('typing has a strict schema and is always reviewed',()=>{
 assert.equal(validateCall({name:'type',arguments:{...args,text:'नमस्ते 🚀'}}).name,'type');assert.equal(needsApproval({name:'type'}),true);
 for(const text of ['',null,4,'x'.repeat(1001),'row1\nrow2','a\tb','\u0000'])assert.throws(()=>validateCall({name:'type',arguments:{...args,text}}));
 assert.throws(()=>validateCall({name:'type',arguments:{...args,text:'x',script:'alert(1)'}}));
});
test('editing keys and modifier combinations have an explicit allowlist',()=>{
 for(const key of ['F2','Home','End','Backspace','Delete','a'])validateCall({name:'press',arguments:{...args,key,modifiers:['Control','Shift']}});
 for(const modifiers of [null,'Control',['Meta'],['Control','Control'],[2]])assert.throws(()=>validateCall({name:'press',arguments:{...args,key:'Enter',modifiers}}));
 assert.throws(()=>validateCall({name:'press',arguments:{...args,key:'F12'}}));
});
test('typing uses trusted key pairs for Unicode without select-all or an implicit commit',async()=>{
 const f=fixture();await f.input.run(22,{name:'type',arguments:{text:'a🚀é'}},{x:12,y:20});
 const downs=f.commands.filter(c=>c.params.type==='keyDown');assert.deepEqual(downs.map(c=>c.params.text),['a','🚀','é']);assert.equal(f.commands.length,7);assert.equal(f.commands.some(c=>c.method==='Input.insertText'||c.params.modifiers||c.params.key==='Enter'),false);assert.equal(f.detached(),1);
});
test('partial typing transport failure is not replayed',async()=>{
 const f=fixture(4);await assert.rejects(f.input.run(22,{name:'type',arguments:{text:'abc'}},{x:1,y:1}),/Lost/);assert.equal(f.commands.length,4);assert.equal(f.detached(),1);assert.equal(f.commands.filter(c=>c.params.text==='a').length,1);
});
test('Ctrl+A is a bounded shortcut, and modified Enter does not send a carriage return',async()=>{
 const f=fixture();await f.input.run(22,{name:'press',arguments:{key:'a',modifiers:['Control']}},{x:1,y:1});const down=f.commands.find(c=>c.params.type==='keyDown');assert.equal(down.params.modifiers,2);assert.equal(down.params.code,'KeyA');assert.equal(down.params.text,undefined);
 const g=fixture();await g.input.run(22,{name:'press',arguments:{key:'Enter',modifiers:['Shift']}},{x:1,y:1});assert.equal(g.commands.find(c=>c.params.type==='keyDown').params.text,undefined);
});
test('invalid direct keyboard commands fail before debugger attachment or input',async()=>{
 for(const call of [{name:'type',arguments:{text:'a\tb'}},{name:'type',arguments:{text:''}},{name:'press',arguments:{key:'F12'}},{name:'press',arguments:{key:'Enter',modifiers:['Meta']}}]){const f=fixture();await assert.rejects(f.input.run(22,call,{x:0,y:0}));assert.equal(f.attached(),0);assert.equal(f.commands.length,0);}
});
test('discovery exposes native typing and optional modifier schema',async()=>{
 const engine=new SharedEngine(()=>({}));await engine.prepare();const type=engine.schemas.find(t=>t.name==='type'),press=engine.schemas.find(t=>t.name==='press');assert.equal(type.parameters.properties.frameId.type,'integer');assert.deepEqual(press.parameters.properties.modifiers.items.enum,['Control','Shift','Alt']);assert.ok(!press.parameters.required.includes('modifiers'));
});
test('spreadsheet guidance distinguishes selecting a range from committing cell data',()=>{
 const prompt=initialPrompt({tabs:[]});assert.match(prompt,/Name box only selects a range/);assert.match(prompt,/verify the cell/);assert.match(prompt,/Never fill a whole grid/);assert.match(prompt,/Do not repeat an uncertain action/);
});
