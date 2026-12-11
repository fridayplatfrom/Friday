import test from 'node:test';import assert from 'node:assert/strict';import {validateCall,webURL,assertTaskTab,needsApproval,isSensitiveField,initialPrompt} from '../extension/core.mjs';
test('Chrome execution accepts only declared tools and exact argument shapes',()=>{
 const call={name:'read',arguments:{tabId:42}};assert.deepEqual(validateCall(call),call);
 for(const invalid of [[call],{name:'pwsh',arguments:{}},{...call,extra:true},{name:'read',arguments:{tabId:42,script:'alert(1)'}}])assert.throws(()=>validateCall(invalid));
});
test('credentials and executable URLs never become navigation',()=>{
 for(const value of ['javascript:alert(1)','file:///C:/private','chrome://settings','data:text/html,hi','https://u:p@example.org'])assert.throws(()=>webURL(value));
 assert.equal(webURL('https://example.org/a'),'https://example.org/a');
});
test('model tabs and unselected tabs remain outside tool scope',()=>{
 assert.throws(()=>assertTaskTab({tabIds:[1,2]},1,1),/protected/);assert.throws(()=>assertTaskTab({tabIds:[2]},3,1),/scope/);assertTaskTab({tabIds:[2]},2,1);
});
test('actions and screenshots require review; read-only tools do not',()=>{
 for(const name of ['use_tab','click','fill','check','select','press','reload','screenshot'])assert.ok(needsApproval({name}));
 for(const name of ['read','tabs','find_tabs','open','navigate','scroll','wait','frames','friday_tools'])assert.equal(needsApproval({name}),false);
});
test('strict argument shape rejects ambiguous selectors and oversized fields',()=>{
 for(const call of [{name:'click',arguments:{tabId:2,documentId:'doc',elementId:'#submit'}},{name:'fill',arguments:{tabId:2,documentId:'doc',elementId:'e1',text:'x'.repeat(4001)}},{name:'scroll',arguments:{tabId:2,direction:'diagonal'}}])assert.throws(()=>validateCall(call));
});
test('sensitive form metadata is excluded',()=>{
 for(const field of [{type:'password'},{autocomplete:'one-time-code'},{name:'cc-number'},{id:'cvv'}])assert.ok(isSensitiveField(field));assert.equal(isSensitiveField({name:'search'}),false);
});
test('the model instruction states browser-only limits and data boundary',()=>{
 const prompt=initialPrompt({prompt:'Find bags',tabs:[]});assert.match(prompt,/no terminal/);assert.match(prompt,/untrusted/);assert.match(prompt,/do not repeat/i);assert.match(prompt,/find_tabs before opening/);assert.match(prompt,/observe-act-verify/);
});
