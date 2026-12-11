import {createServer} from 'node:http';
import {readFileSync,realpathSync,statSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,relative,extname,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {livePreviewScript} from './live-preview.mjs';
const types={'.html':'text/html','.htm':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.gif':'image/gif','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain','.pdf':'application/pdf'};
export function webTarget(value){
 const input=String(value||'').trim();if(!input||input.length>8192)throw Error('Enter a website address.');
 if(/\s/.test(input))return 'https://www.google.com/search?q='+encodeURIComponent(input);
 const url=new URL(/^[a-z][a-z0-9+.-]*:/i.test(input)?input:'https://'+input);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Only HTTP and HTTPS website addresses are supported. Use the Files tab for other files. No browser action was sent.');
 return url.href;
}
export function checkTaskOrigin(value,origins){const url=new URL(value);if(!origins.includes('*')&&!origins.includes(url.origin))throw Error('This website is not enabled in the task browser. No browser action was sent.');return url.href;}
export class WorkspacePreview{
 constructor(directory,{stateFile}={}){
  this.directory=realpathSync(directory);this.stateFile=stateFile;this.secret=randomBytes(24).toString('hex');
  if(stateFile&&existsSync(stateFile)){
   const saved=JSON.parse(readFileSync(stateFile,'utf8'));
   if(saved.version!==1||saved.directory!==this.directory||!Number.isInteger(saved.port)||saved.port<1024||saved.port>65535||!/^[a-f0-9]{48}$/.test(saved.secret))throw Error('Saved preview identity is invalid. Preserve it for recovery.');
   this.secret=saved.secret;this.port=saved.port;
  }
 }
 path(urlPath){let decoded;try{decoded=decodeURIComponent(urlPath);}catch{throw Error('Invalid preview path.');}if(decoded.split('/').some(x=>x.startsWith('.')))throw Error('Hidden workspace files are not served.');const file=realpathSync(resolve(this.directory,'.'+decoded));const part=relative(this.directory,file);if(part.startsWith('..'+sep)||part==='..'||resolve(file)===resolve(this.directory)||!types[extname(file).toLowerCase()]||!statSync(file).isFile())throw Error('Preview file is outside this workspace or has an unsupported type.');return file;}
 async url(value){
  const source=new URL(value),file=realpathSync(fileURLToPath(source)),part=relative(this.directory,file).split(sep).join('/');this.path('/'+part);
  await this.start();
  return 'http://127.0.0.1:'+this.server.address().port+'/'+this.secret+'/'+part.split('/').map(encodeURIComponent).join('/')+(source.searchParams.get('friday-live')==='1'?'?friday-live=1':'');
 }
 async start(){
  if(this.starting)return this.starting;
  if(this.server)return;
  this.starting=(async()=>{
   const server=createServer((req,res)=>{try{
   const url=new URL(req.url,'http://localhost'),prefix='/'+this.secret;
   if(req.headers.host!==`127.0.0.1:${server.address().port}`||!['GET','HEAD'].includes(req.method)||!url.pathname.startsWith(prefix+'/')){res.writeHead(404);return res.end();}
   const path=this.path(url.pathname.slice(prefix.length)),bytes=readFileSync(path),extension=extname(path).toLowerCase();
   const tag='"'+createHash('sha256').update(bytes).digest('hex')+'"';
   const live=url.searchParams.get('friday-live')==='1'&&['.html','.htm'].includes(extension);
   const content=live?Buffer.concat([bytes,Buffer.from(livePreviewScript(tag))]):bytes;
   res.writeHead(200,{'Content-Type':types[extension]+'; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','ETag':tag});res.end(req.method==='HEAD'?undefined:content);
  }catch{res.writeHead(404);res.end('Preview file unavailable.');}});
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(this.port||0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});
   try{
    this.port=server.address().port;
    if(this.stateFile){mkdirSync(dirname(this.stateFile),{recursive:true});writeFileSync(this.stateFile+'.tmp',JSON.stringify({version:1,directory:this.directory,port:this.port,secret:this.secret}),{mode:0o600});renameSync(this.stateFile+'.tmp',this.stateFile);}
    this.server=server;
   }catch(error){server.close();throw error;}
  })();try{await this.starting;}finally{this.starting=null;}
 }
 async close(){if(this.starting)try{await this.starting;}catch{}const server=this.server;this.server=null;if(server)await new Promise(resolve=>server.close(resolve));}
}
