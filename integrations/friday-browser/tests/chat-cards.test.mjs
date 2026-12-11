import test from 'node:test';import assert from 'node:assert/strict';
import {previewURL,parsePreview,LinkPreviews} from '../extension/link-preview.mjs';
import {linksIn,formatBytes,safeLink} from '../extension/chat-cards.mjs';
test('previews reject private addresses, credentials, action links and auth query strings',()=>{
 for(const url of ['http://127.0.0.1/x','http://[::1]/','http://192.168.0.1/','https://localhost/','https://localhost./','https://router.local./','https://router.local/','https://user:password@example.com/','https://example.com:8080/x','javascript:alert(1)','https://example.com/logout','https://example.com/x?access_token=secret',undefined])assert.equal(previewURL(url),null);
 assert.equal(previewURL('https://example.com/article#anchor'),'https://example.com/article');assert.equal(previewURL('/image.jpg','https://example.com/article'),'https://example.com/image.jpg');
});
test('Open Graph extraction handles attribute order, entities and invalid image URLs without HTML execution',()=>{
 const preview=parsePreview(`<title>Fallback title</title><meta content="Article &amp; analysis" property="og:title"><meta name='description' content='A useful description'><meta content='/cover.jpg' property='og:image'><meta property='og:site_name' content='Journal'>`,'https://example.com/article');
 assert.equal(preview.title,'Article & analysis');assert.equal(preview.description,'A useful description');assert.equal(preview.image,'https://example.com/cover.jpg');assert.equal(preview.site,'Journal');
 assert.equal(parsePreview('<title>No image</title>','https://example.com/').image,null);assert.equal(parsePreview('<meta property="og:image" content="javascript:alert(1)">','https://example.com/').image,null);
});
test('preview requests are deduplicated, bounded, permission checked and never carry cookies',async()=>{
 let allowed=false,calls=0,options;const previews=new LinkPreviews({permissions:{contains:async()=>allowed}},{fetcher:async(_url,config)=>{calls++;options=config;return new Response('<title>Test</title><meta property="og:image" content="/cover.jpg">',{headers:{'content-type':'text/html'}});}});
 assert.equal((await previews.resolve('https://example.com/')).state,'permission-required');assert.equal(calls,0);allowed=true;previews.cache.clear();
 const [one,two]=await Promise.all([previews.resolve('https://example.com/'),previews.resolve('https://example.com/')]);assert.deepEqual(one,two);assert.equal(calls,1);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(one.title,'Test');
 await previews.resolve('https://example.com/');assert.equal(calls,1);
});
test('link discovery ignores code and image URLs; file sizing and unsafe link fallback are stable',()=>{
 assert.deepEqual(linksIn('Look at [this](https://example.com/story).\n```\nhttps://code.example.com\n```\n![photo](https://images.example.com/photo.jpg)\n`https://inline.example.com`'),['https://example.com/story']);
 assert.equal(formatBytes(1536),'2 KB');assert.equal(formatBytes(1048576),'1.0 MB');assert.equal(safeLink('javascript:alert(1)'),null);assert.equal(safeLink('https://u:p@example.com'),null);
});
