import {realpathSync,statSync} from 'node:fs';import path from 'node:path';
// Keep the exact advertised root spelling for upstream's case-sensitive prefix
// check, after resolving links and checking real filesystem containment.
export function workspaceUploadPaths(paths,directory,{platform=process.platform,realpath=realpathSync,isFile=file=>statSync(file).isFile()}={}) {
 if(paths===undefined)return undefined;
 if(!Array.isArray(paths)||paths.some(file=>typeof file!=='string'))throw Error('Upload paths must be an array of absolute filenames. No file was uploaded.');
 const api=platform==='win32'?path.win32:path.posix,root=realpath(directory);
 return paths.map(file=>{
  if(!api.isAbsolute(file))throw Error('Upload paths must be absolute. No file was uploaded.');
  const resolved=realpath(file),relative=api.relative(root,resolved);
  if(!relative||relative==='..'||relative.startsWith('..'+api.sep)||api.isAbsolute(relative)||!isFile(resolved))throw Error('Upload file is outside this workspace or is not a regular file. No file was uploaded.');
  return api.resolve(directory,relative);
 });
}
