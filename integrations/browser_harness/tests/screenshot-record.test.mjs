import test from 'node:test';import assert from 'node:assert/strict';
import {screenshotDefinition} from '../interactions.mjs';
test('screenshot transcript records match native image results, remain nonexclusive and replay without execution',()=>{
 const definition=screenshotDefinition(),id='11111111-1111-4111-8111-111111111111';
 const event={type:'tool/result',seq:5,data:{message:{toolCallId:id,content:[{type:'image',attachment:{attachmentId:'native'}}]}}};
 assert.deepEqual(definition.match(event),{id,role:'start',exclusive:false});
 const context={key:'screenshot',id,start:{location:{kind:'unresolved'}}};context.state=definition.start(context,{event});
 assert.equal(definition.buildViewNode(context).anchorSeq,5);assert.equal(definition.buildViewNode(context).kind,'friday-tool-screenshot');
 assert.equal(definition.buildViewNode(context).groupTree,'turn');
 context.start.location={kind:'step',turn:2,step:3};assert.deepEqual(definition.buildViewNode(context).location,{kind:'turn',turn:2});
 assert.equal(definition.match({type:'assistant/message',data:event.data}),null);
 assert.equal(definition.match({...event,data:{message:{...event.data.message,isError:true}}}),null);
 assert.equal(definition.match({...event,data:{message:{toolCallId:id,content:[{type:'text',text:'https://example.com/fake.png'}]}}}),null);
});
