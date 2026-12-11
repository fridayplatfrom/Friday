import fs from 'node:fs';import {join} from 'node:path';
export function latestOwnerLogin(directory) {
 const latest=fs.readdirSync(directory).filter(name=>/^browser-.*\.out\.log$/.test(name)).sort((a,b)=>fs.statSync(join(directory,b)).mtimeMs-fs.statSync(join(directory,a)).mtimeMs)[0];
 return latest&&fs.readFileSync(join(directory,latest),'utf8').match(/http:\/\/127\.0\.0\.1:3030\/\?token=[^\s]+/)?.[0];
}
export async function waitForOwnerLogin(directory,{attempts=30,wait=()=>new Promise(resolve=>setTimeout(resolve,1000)),read=latestOwnerLogin}={}) {
 for(let attempt=0;attempt<attempts;attempt++) {
  try{const login=read(directory);if(login)return login;}catch(error){if(!['ENOENT','EBUSY','EACCES'].includes(error.code))throw error;}
  if(attempt+1<attempts)await wait();
 }
 throw Error('Friday is waiting for its server sign-in link. Finish starting the existing Friday server, then reopen Friday.');
}
