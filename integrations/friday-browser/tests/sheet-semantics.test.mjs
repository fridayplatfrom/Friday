import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=fs.readFileSync(new URL('../extension/page-agent.js',import.meta.url),'utf8');
function fixture({host='docs.google.com',range='A1'}={}){
 const node=(tag,id,role='',innerText='')=>({tagName:tag,id,innerText,value:'',isConnected:true,isContentEditable:tag==='DIV',getAttribute(name){return name==='role'?role:name==='aria-labelledby'&&id==='generic'?'field-label':null;},matches(selector){return id==='formula'&&selector.includes('t-formula-bar-input');},getClientRects(){return [{}];},getBoundingClientRect(){return {x:1,y:2,width:50,height:20};},scrollIntoView(){}});
 const box=node('INPUT','t-name-box');box.value=range;const formula=node('DIV','formula','textbox','PRIVATE_CELL_CONTENT');const editor=node('DIV','waffle-rich-text-editor','textbox','PRIVATE_CELL_CONTENT');const generic=node('INPUT','generic');const controls=[box,formula,editor,generic];let receive;
 const document={body:{},getElementById(id){return id==='field-label'?{innerText:'Referenced field'}:controls.find(e=>e.id===id);},querySelectorAll(selector){if(selector==='canvas')return [node('CANVAS','canvas')];if(selector==='iframe'||selector.includes(':invalid'))return [];return controls;},createTreeWalker(){return {nextNode(){return null;}};},readyState:'complete',title:'Fixture'};
 const context={document,location:{hostname:host,origin:'https://'+host,pathname:'/spreadsheets/d/test/edit'},crypto:webcrypto,NodeFilter:{SHOW_TEXT:4},getComputedStyle:()=>({visibility:'visible',display:'block'}),chrome:{runtime:{onMessage:{addListener(fn){receive=fn;}}}}};vm.runInNewContext(source,context);
 const call=(operation,args={})=>{let result;receive({type:'friday-page',operation,...args},null,r=>result=r);return result;};return {call,formula,editor,box};
}
test('real observed Sheets controls have stable meaningful labels without exposing editor contents',()=>{
 const f=fixture(),view=f.call('read').result;assert.deepEqual(Array.from(view.elements,e=>e.label),['Name box','Formula bar','Cell editor','Referenced field']);assert.equal(view.spreadsheet.selectedRange,'A1');assert.equal(view.canvas.keyboardGrid,false);assert.ok(!JSON.stringify(view).includes('PRIVATE_CELL_CONTENT'));
 const field=view.elements.find(e=>e.label==='Formula bar');f.formula.innerText='DIFFERENT_PRIVATE_CONTENT';assert.equal(f.call('prepare',{documentId:view.documentId,elementId:field.elementId}).ok,true);
});
test('range metadata accepts only bounded A1 references, not arbitrary named-range contents',()=>{
 for(const range of ['A1','$Z$42','A1:B12'])assert.equal(fixture({range}).call('read').result.spreadsheet.selectedRange,range);
 for(const range of ['Private customer label','A0','XFD99999999','A1;payload'])assert.equal(fixture({range}).call('read').result.spreadsheet.selectedRange,null);
});
test('Sheets-specific labels and range metadata do not apply on unrelated websites',()=>{
 const view=fixture({host:'example.org'}).call('read').result;assert.equal(view.spreadsheet,undefined);assert.equal(view.elements[0].label,'INPUT');assert.equal(view.elements.at(-1).label,'Referenced field');
});
