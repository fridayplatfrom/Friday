import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:https';
import {join} from 'node:path';

// Extension-created tabs can make their first request before Playwright routes
// attach. Resolve only the fixture providers to this loopback HTTPS server.
export async function providerHTTPSFixture(directory, urls, pageForHost) {
 const key=join(directory,'fixture-key.pem'),cert=join(directory,'fixture-cert.pem');
 const gitOpenSSL=join(process.env.ProgramFiles||'C:/Program Files','Git/usr/bin/openssl.exe');
 const openssl=fs.existsSync(gitOpenSSL)?gitOpenSSL:'openssl';
 execFileSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=Friday test fixture','-keyout',key,'-out',cert],{stdio:'ignore'});
 const server=createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{
  const page=pageForHost(req.headers.host,req.url);
  const payload=typeof page==='string'?{body:page,contentType:'text/html'}:page;
  res.writeHead(payload?200:404,{'Content-Type':payload?.contentType||'text/plain','Cache-Control':'no-store'});
  res.end(payload?.body||'Unknown provider fixture');
 });
 fs.unlinkSync(key);
 fs.unlinkSync(cert);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const mappings=[...new Set(urls.map(url=>new URL(url).hostname))].map(host=>'MAP '+host+' 127.0.0.1:'+server.address().port);
 return {
  args:['--host-resolver-rules='+[...mappings,'MAP * ~NOTFOUND','EXCLUDE 127.0.0.1'].join(', '),'--ignore-certificate-errors'],
  async close(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 };
}
