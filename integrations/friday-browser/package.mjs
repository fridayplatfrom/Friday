// Deterministic extension package. Never walks browser profiles or the workspace.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {deflateRawSync} from 'node:zlib';import {createHash} from 'node:crypto';
import {zipParts} from './extension/zip.mjs';
export {crc32} from './extension/zip.mjs';
export function zipFiles(files){
 const entries=[...files].sort(([a],[b])=>a.localeCompare(b,'en')).map(([name,bytes])=>({
  name,bytes,compressed:deflateRawSync(bytes,{level:9})
 }));
 return Buffer.concat(zipParts(entries));
}
export function packageExtension(root){const extension=path.join(root,'extension'),manifest=JSON.parse(fs.readFileSync(path.join(extension,'manifest.json'))),pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));if(manifest.version!==pkg.version)throw Error('Package/manifest version mismatch.');const files=[];function walk(directory,prefix=''){for(const entry of fs.readdirSync(directory,{withFileTypes:true})){if(entry.isSymbolicLink())throw Error('Do not package symlinks.');if(/^(?:\.env|cookies|local state|.*\.(?:sqlite|db|pem|key))$/i.test(entry.name))throw Error('Private data file found in extension source.');const relative=prefix+entry.name,absolute=path.join(directory,entry.name);if(entry.isDirectory())walk(absolute,relative+'/');else files.push([relative,fs.readFileSync(absolute)]);}}walk(extension);const zip=zipFiles(files),name='Friday-Browser-'+manifest.version+'.zip',destination=path.join(root,'release',name);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,zip);const sha=createHash('sha256').update(zip).digest('hex');fs.writeFileSync(destination+'.sha256',sha+'  '+name+'\n');return {version:manifest.version,files:files.length,bytes:zip.length,sha256:sha,path:destination};}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(packageExtension(fileURLToPath(new URL('.',import.meta.url))),null,2));
