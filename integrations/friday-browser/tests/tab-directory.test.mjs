import test from 'node:test';import assert from 'node:assert/strict';import {TabDirectory,cleanURL,relevantTabs,tabInfo} from '../extension/tab-directory.mjs';
test('discovery redacts URL credentials, query strings and fragments',()=>{assert.equal(cleanURL('https://a.example/path?secret=value#token'),'https://a.example/path');assert.equal(cleanURL('https://user:pass@a.example/'),null);assert.equal(cleanURL('chrome://settings'),null);});
test('find relevant existing tabs across windows without selecting protected chats',()=>{
 const tabs=[{id:1,windowId:1,url:'https://example.org/',title:'Unrelated'},{id:2,windowId:2,url:'https://www.amazon.in/s?k=bags',title:'School bags'},{id:3,url:'https://chatgpt.com/',title:'Amazon search'},{id:4,incognito:true,url:'https://amazon.in/',title:'Private'}].map(t=>tabInfo(t,t.id===3));
 const found=relevantTabs(tabs,'Find school bags on amazon',{activeId:1,windowId:1});assert.equal(found[0].tabId,2);assert.equal(found.length,1);assert.ok(!JSON.stringify(found).includes('?k='));
});
test('existing and pending exact URLs are reused; simultaneous opens create once',async()=>{
 let calls=0;const tabs=[{id:1,url:'https://a.example/',windowId:2},{id:2,url:'about:blank',pendingUrl:'https://b.example/'}];
 const chrome={tabs:{async query(){return tabs;},async create(input){calls++;await new Promise(r=>setTimeout(r,10));const t={id:3,...input};tabs.push(t);return t;}}};
 const directory=new TabDirectory(chrome,()=>false);
 assert.equal((await directory.openOrReuse('https://a.example/')).reused,true);assert.equal((await directory.openOrReuse('https://b.example/')).tab.id,2);
 const [a,b]=await Promise.all([directory.openOrReuse('https://c.example/'),directory.openOrReuse('https://c.example/')]);assert.equal(a.tab.id,b.tab.id);assert.equal(calls,1);
});
test('Stop while tab discovery waits cannot open a replacement tab afterward',async()=>{
 let release,active=true,created=0;const waiting=new Promise(resolve=>release=resolve);
 const directory=new TabDirectory({tabs:{query:()=>waiting,async create(){created++;}}},()=>false);
 const flight=directory.openOrReuse('https://new.example/',{isActive:()=>active});active=false;release([]);
 await assert.rejects(flight,/cancelled/);assert.equal(created,0);
});
