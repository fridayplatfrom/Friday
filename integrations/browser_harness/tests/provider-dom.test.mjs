import test from 'node:test';import assert from 'node:assert/strict';import {safeProviderDOM,providerProbe} from '../providers.mjs';
test('provider layout diagnostics retain bounded selectors, never messages, input values, URLs or credentials',()=>{
 const node={tag:'DIV',classes:'editor',role:'textbox',editable:'true',testId:'composer',value:'PRIVATE_INPUT',text:'PRIVATE_REPLY',cookie:'SECRET',href:'SECRET_URL'};
 const dom={editor:node,editorCharacters:100,editables:Array(100).fill(node),responseNodes:Array(100).fill(node),sendButtons:Array(100).fill(node),password:'SECRET'};
 const result=safeProviderDOM(dom);assert.equal(result.editables.length,8);assert.equal(result.responseNodes.length,24);assert.equal(result.sendButtons.length,8);assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.ok(!JSON.stringify(result).includes('SECRET'));
 assert.equal(providerProbe({site:'claude-web',page:{provider:'chatgpt-web',dom}}).dom,undefined);
 assert.deepEqual(providerProbe({site:'claude-web',page:{provider:'claude-web',hasEditor:true,dom}}).dom,result);
 assert.equal(safeProviderDOM({editorCharacters:-1}).editorCharacters,null);
});
