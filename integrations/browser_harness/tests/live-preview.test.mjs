import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {livePreviewScript} from '../live-preview.mjs';
function fixture(){
 let check,reloads=0,input;const tags=new Map([['/secret/site/index.html','"html1"'],['/secret/site/style.css','"css1"']]),requests=[];
 const document={activeElement:null,addEventListener:(_,fn)=>{input=fn;},querySelectorAll:()=>[{href:'http://127.0.0.1:1234/secret/site/style.css'},{src:'https://external.example/remote.js'}]};
 vm.runInNewContext(livePreviewScript('"html1"').replace(/^<script[^>]*>/,'').replace(/<\/script>$/,''),{document,location:{pathname:'/secret/site/index.html',origin:'http://127.0.0.1:1234',href:'http://127.0.0.1:1234/secret/site/index.html?friday-live=1',reload:()=>reloads++},URL,setInterval:fn=>{check=fn;},fetch:async(path,options)=>{requests.push({path,options});return {ok:true,headers:{get:()=>tags.get(path)}};}});
 return {tags,document,requests,check:()=>check(),type:()=>input(),reloads:()=>reloads};
}
test('live preview reloads changed local assets only, without repeating actions or polling external scripts',async()=>{
 const f=fixture();await f.check();await f.check();assert.equal(f.reloads(),0);f.tags.set('/secret/site/style.css','"css2"');await f.check();assert.equal(f.reloads(),1);
 assert.ok(f.requests.every(r=>r.options.method==='HEAD'&&r.path.startsWith('/secret/')));
});
test('live preview preserves typed input and focused editors instead of reloading them',async()=>{
 const f=fixture();f.type();f.tags.set('/secret/site/index.html','"html2"');await f.check();assert.equal(f.reloads(),0);assert.equal(f.requests.length,0);
 const g=fixture();g.document.activeElement={matches:()=>true};g.tags.set('/secret/site/index.html','"html2"');await g.check();assert.equal(g.reloads(),0);g.document.activeElement=null;await g.check();assert.equal(g.reloads(),1);
});
