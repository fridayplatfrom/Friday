import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {cleanupFixture} from './fixture-cleanup.mjs';

const extensionRoot=path.resolve(import.meta.dirname,'..');
const logDir=path.resolve(extensionRoot,'../../output/playwright/friday-browser',
 'smoke-'+new Date().toISOString().replace(/[:.]/g,'-'));
fs.mkdirSync(logDir,{recursive:true});
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'friday-smoke-run-'));
const tests=fs.readdirSync(import.meta.dirname).filter(name=>name.endsWith('-smoke.mjs')).map(file=>({file}));
tests.push(
 {file:'protocol-browser-smoke.mjs',variant:'closed-tab',args:['--close-provider']},
 {file:'protocol-browser-smoke.mjs',variant:'provider-refresh',args:['--reload-provider']},
 {file:'protocol-browser-smoke.mjs',variant:'closed-tab-unverified',args:['--close-provider','--missing-marker']},
 {file:'protocol-browser-smoke.mjs',variant:'browser-restart',args:['--restart-browser']},
 {file:'protocol-browser-smoke.mjs',variant:'browser-restart-fresh',args:['--restart-browser','--fresh-window']},
 {file:'provider-roundtrip-browser-smoke.mjs',variant:'closed-tab',args:['--close-provider']},
 {file:'uploads-browser-smoke.mjs',variant:'interrupted',args:['--interrupt-upload']},
 {file:'generated-image-browser-smoke.mjs',variant:'closed-tab',args:['--close-provider']},
 {file:'generated-image-browser-smoke.mjs',variant:'browser-restart',args:['--restart-browser']},
);
const actionRestartTests=[
 ...['before-approval','after-approval','after-acceptance'].map(stage=>({
  file:'protocol-browser-smoke.mjs',variant:'action-'+stage,args:['--action-restart='+stage]
 })),
 {file:'protocol-browser-smoke.mjs',variant:'action-after-acceptance-browser',args:['--action-restart=after-acceptance','--restart-browser']},
];
const results=[];

async function run({file,variant,args=[]}){
 const name=file.replace('.mjs','')+(variant?'-'+variant:'');
 const scratch=path.join(temp,name);
 fs.mkdirSync(scratch);
 const log=path.join(logDir,name+'.log');
 const fd=fs.openSync(log,'w'),start=Date.now();
 let outcome;
 try{
  outcome=await new Promise(resolve=>{
   const child=spawn(process.execPath,[path.join('tests',file),...args],{
    cwd:extensionRoot,windowsHide:true,stdio:['ignore',fd,fd],
    env:{...process.env,TMPDIR:scratch,TEMP:scratch,TMP:scratch}
   });
   child.once('error',error=>resolve({code:1,error:error.message}));
   child.once('close',(code,signal)=>resolve({code,signal}));
  });
 }finally{fs.closeSync(fd);}
 const result={name,...outcome,seconds:Math.round((Date.now()-start)/1000)};
 results.push(result);
 console.log((result.code===0?'PASS':'FAIL')+' '+name+' ('+result.seconds+'s)');
}

try{
 const lanes=await Promise.allSettled(Array.from({length:3},async()=>{
  while(tests.length)await run(tests.shift());
 }));
 // These fixtures interrupt the worker inside short action windows.
 for(const entry of actionRestartTests)await run(entry);
 fs.writeFileSync(path.join(logDir,'summary.json'),JSON.stringify(results,null,2)+'\n');
 console.log('Browser smoke logs: '+logDir);
 const failure=lanes.find(result=>result.status==='rejected');
 if(failure)throw failure.reason;
}finally{
 cleanupFixture(temp);
}
if(results.some(result=>result.code!==0))process.exitCode=1;
