import test from 'node:test';import assert from 'node:assert/strict';
import {insertProviderText} from '../desktop/editor-input.mjs';
import {PROVIDERS} from '../providers.mjs';
for(const site of Object.keys(PROVIDERS).filter(s=>s!=='chatgpt-web'))test(site+': concealed editor input is literal, owned, and never submits',async()=>{
 const targetKey='11111111-1111-4111-8111-111111111111';const inserted=[];const page={site,ready:true,assignedJob:'owned',view:{webContents:{async executeJavaScript(code){assert.ok(code.includes(targetKey));},async insertText(text){inserted.push(text);}}}};
 const text='Literal \\ ${neverExecute()}\n<script>no execution</script>';
 assert.deepEqual(await insertProviderText(page,{id:'owned',text,targetKey}),{ok:true});assert.deepEqual(inserted,[text]);
 for(const input of [{id:'other',text},{id:'owned',text:'',targetKey},{id:'owned',text:'x'.repeat(200001)}])await assert.rejects(insertProviderText(page,input));
 assert.equal(inserted.length,1);page.ready=false;await assert.rejects(insertProviderText(page,{id:'owned',text,targetKey}));
});
test('the stable ChatGPT editor path cannot be redirected through the new insertion route',async()=>{
 await assert.rejects(insertProviderText({site:'chatgpt-web',ready:true,assignedJob:'owned',view:{webContents:{insertText(){throw Error('Must never run');}}}},{id:'owned',text:'hello'}),/invalid provider/);
});
test('native focus is restored on success and failure, and rejected ownership cannot steal focus',async()=>{
 const targetKey='11111111-1111-4111-8111-111111111111';const effects=[];const page={site:'claude-web',ready:true,assignedJob:'owned',view:{webContents:{focus(){effects.push('focus');},async executeJavaScript(code){assert.ok(!code.includes('literal'));effects.push('select');},async insertText(){effects.push('insert');}}}};
 const restoreFocus=()=>effects.push('restore');
 await insertProviderText(page,{id:'owned',text:'literal',targetKey},{restoreFocus});assert.deepEqual(effects,['focus','select','insert','restore']);
 effects.length=0;page.view.webContents.insertText=async()=>{throw Error('Native insertion failed');};
 await assert.rejects(insertProviderText(page,{id:'owned',text:'literal',targetKey},{restoreFocus}));assert.deepEqual(effects,['focus','select','restore']);
 effects.length=0;await assert.rejects(insertProviderText(page,{id:'wrong',text:'literal'},{restoreFocus}));assert.deepEqual(effects,[]);
});

test('an untrusted editor selector cannot become executable code',async()=>{let called=false;await assert.rejects(insertProviderText({site:'claude-web',ready:true,assignedJob:'owned',view:{webContents:{focus(){called=true;}}}},{id:'owned',text:'hello',targetKey:'\"];globalThis.evil()//'}));assert.equal(called,false);});
