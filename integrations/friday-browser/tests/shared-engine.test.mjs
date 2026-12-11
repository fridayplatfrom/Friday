import test from 'node:test';import assert from 'node:assert/strict';import {createHash as nodeHash} from 'node:crypto';
import {SharedEngine} from '../extension/shared-engine.mjs';import {prepareHash,createHash} from '../extension/crypto-adapter.mjs';import {SessionArchive} from '../extension/session-archive.mjs';
test('browser catalog SHA-256 is the same as Node, never a placeholder hash',async()=>{for(const value of ['','abc','Friday registry 🟣']){await prepareHash(value);assert.equal(createHash('sha256').update(value).digest('hex'),nodeHash('sha256').update(value).digest('hex'));}assert.throws(()=>createHash('md5'));assert.throws(()=>createHash('sha256').update('not prepared').digest('hex'));});
test('unchanged Harness discovery uses only the current Chrome registry',async()=>{
 const state={};const engine=new SharedEngine(()=>state);const task={id:'fixture'};const bootstrap=await engine.bootstrap();const directory=await engine.discover({},task);const details=await engine.discover({query:'fill'},task);
 assert.equal(directory.mode,'directory');assert.equal(details.mode,'schemas');assert.deepEqual(details.tools.map(t=>t.name),['fill']);assert.equal(details.tools[0].parameters.properties.tabId.type,'integer');assert.equal(directory.version,bootstrap.version);assert.equal(directory.version,nodeHash('sha256').update(JSON.stringify(engine.schemas)).digest('hex'));assert.equal((await engine.discover({query:'pwsh'},task)).tools.length,0);
 const page=await engine.discover({offset:0,limit:2},task);assert.equal(page.tools.length,2);assert.equal(page.nextOffset,2);await assert.rejects(engine.discover({limit:0},task));
});
test('shared interaction facts project real local decisions but cannot approve anything',()=>{
 const state={},engine=new SharedEngine(()=>state),task={id:'facts'};
 engine.fact(task,'turn/start',{turn:1});engine.fact(task,'tool/call',{callId:'q',name:'ask_user_question',arguments:JSON.stringify({questions:[{id:'color',question:'Which color?'}]})});assert.equal(task.interactions[0].kind,'question');
 engine.fact(task,'approval/asked',{id:'a',callId:'click',toolName:'click',reason:'Submit form'});engine.fact(task,'approval/decided',{id:'a',outcome:'allowed-once'});assert.equal(task.interactions.find(i=>i.id==='approval:a').status,'allowed-once');assert.equal(task.pendingCall,undefined);
 engine.fact(task,'tool/result',{message:{toolCallId:'q',content:[{type:'text',text:JSON.stringify({answers:[{id:'color',answer:'green'}]})}]}});assert.equal(task.interactions.find(i=>i.id==='question:q').status,'answered');assert.equal(task.activity.tools[0].status,'completed');
});
test('historical snapshots omit delivery jobs and never execute work when read',async()=>{
 const archive=new SessionArchive(null);await archive.put({id:'saved',prompt:'Test',phase:'complete',status:'Finished — an action outcome needs review.',events:[{text:'Full reply'}],receipts:[{id:'once',status:'completed'}],job:{prompt:'DO_NOT_REPLAY'},continuation:'NO',pendingReply:'NO'});
 const row=await archive.get('saved');assert.equal(row.job,undefined);assert.equal(row.continuation,undefined);assert.equal(row.pendingReply,undefined);assert.equal(row.events[0].text,'Full reply');assert.equal((await archive.list())[0].id,'saved');
 assert.match((await archive.list())[0].status,/needs review/);
});
