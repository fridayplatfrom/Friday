import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),records=JSON.parse(fs.readFileSync(new URL('extension/vendor/sources.json',root))).files;
for(const record of records)test('shared Harness source is byte-identical: '+record.file,()=>{
 const local=fs.readFileSync(new URL('extension/vendor/'+record.file,root));
 const parent=record.file.endsWith('.mjs')?'../browser_harness/':'../browser_harness/extension/';
 assert.deepEqual(local,fs.readFileSync(new URL(parent+record.file,root)));assert.equal(createHash('sha256').update(local).digest('hex'),record.sha256);
});
for(const file of ['activity','tool-discovery'])test(file+': browser build changes only the crypto import',()=>{
 const original=fs.readFileSync(new URL('extension/vendor/'+file+'.mjs',root),'utf8');const browser=fs.readFileSync(new URL('extension/vendor/'+file+'.browser.mjs',root),'utf8');assert.equal(browser,original.replace("from 'node:crypto'","from '../crypto-adapter.mjs'"));
});
const edits=JSON.parse(fs.readFileSync(new URL('extension/vendor/browser-imports.json',root)));
for(const [name,replacements]of Object.entries(edits))test(name+': browser build changes platform imports only',()=>{
 let original=fs.readFileSync(new URL('extension/vendor/'+name+'.mjs',root),'utf8');for(const [before,after]of replacements)original=original.replaceAll(before,after);
 assert.equal(fs.readFileSync(new URL('extension/vendor/'+name+'.browser.mjs',root),'utf8'),original);
});
