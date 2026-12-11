import {open,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {taskArtifacts} from './native-task-downloads.mjs';
const MAX_BYTES=16*1024*1024;
const within=(root,path)=>{const r=relative(root,path);return r!==''&&!r.startsWith('..')&&!isAbsolute(r);};
/** Native screenshot tools sometimes return only a file link when a filename is
 * supplied. Attach the just-produced, scoped image for capable native models. */
export async function attachBrowserScreenshot(result,args,directory,since=0){
 if(result?.isError||!directory||(result.content||[]).some(b=>b.type==='image'))return result;
 const matches=(result.content||[]).flatMap(b=>b.type==='text'?[...(b.text||'').matchAll(/^- \[Screenshot[^\]\r\n]*\]\(([^\r\n]+)\)\s*$/gm)].map(m=>m[1]):[]);
 if(matches.length!==1)return result;
 let file;
 try{
  const root=await realpath(directory),link=matches[0];
  if(/^[a-z][a-z\d+.-]*:/i.test(link)&&!/^file:|^[a-z]:[\\/]/i.test(link))return result;
  const path=link.startsWith('file:')?fileURLToPath(link):resolve(root,link);
  if(!within(root,path)||!['.png','.jpg','.jpeg'].includes(extname(path).toLowerCase()))return result;
  if(args.filename){if(resolve(root,args.filename)!==path)return result;}
  else if(!within(await realpath(taskArtifacts(directory)),path))return result;
  const real=await realpath(path);if(!within(root,real))return result;
  file=await open(real,'r');const stat=await file.stat();
  if(!stat.isFile()||stat.size<3||stat.size>MAX_BYTES||stat.mtimeMs<since-1000)return result;
  const bytes=Buffer.alloc(stat.size+1),{bytesRead}=await file.read(bytes,0,bytes.length,0);if(bytesRead!==stat.size)return result;
  const data=bytes.subarray(0,bytesRead);
  const mimeType=data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':data[0]===255&&data[1]===216&&data[2]===255?'image/jpeg':null;
  if(!mimeType)return result;
  return {...result,content:[...result.content,{type:'image',mimeType,data:data.toString('base64')}]};
 }catch{return result;}finally{await file?.close().catch(()=>{});}
}
