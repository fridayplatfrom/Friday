// Package only the optional helper source and its instructions, never runtime data.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {zipFiles} from './package.mjs';
const root=new URL('.',import.meta.url);
const {version}=JSON.parse(fs.readFileSync(new URL('package.json',root)));
const files=['server.mjs','README.md'].map(name=>[name,fs.readFileSync(new URL('companion/'+name,root))]);
const name=`Friday-Companion-${version}.zip`,destination=new URL('release/'+name,root),bytes=zipFiles(files);
fs.mkdirSync(new URL('release/',root),{recursive:true});
fs.writeFileSync(destination,bytes);
const sha256=createHash('sha256').update(bytes).digest('hex');
fs.writeFileSync(new URL(destination.href+'.sha256'),sha256+'  '+name+'\n');
console.log(JSON.stringify({version,bytes:bytes.length,sha256,path:destination.pathname},null,2));
