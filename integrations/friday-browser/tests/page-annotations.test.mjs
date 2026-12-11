import test from 'node:test';
import assert from 'node:assert/strict';
import {PageAnnotations,annotationPageKey} from '../extension/page-annotations.mjs';

test('saved page marks are isolated by workspace and exact URL and writes do not collide',async()=>{
  const data={};
  const storage={
    get:async()=>structuredClone(data),
    set:async value=>Object.assign(data,structuredClone(value))
  };
  const route=await annotationPageKey('https://example.test/report?id=private#section');
  const next=await annotationPageKey('https://example.test/report?id=other#section');
  assert.notEqual(route,next);
  await assert.rejects(annotationPageKey('chrome://settings'),/website/);
  const layer=new PageAnnotations(storage);
  const drawing={entries:[{shape:{type:'text',x:10,y:10,text:'Check this'},anchor:null}],viewportWidth:800};
  await Promise.all([layer.change('personal',route,drawing),layer.change('shared',route,drawing),layer.change('personal',next,drawing)]);
  const afterRestart=new PageAnnotations(storage);
  assert.equal((await afterRestart.get('personal',route)).entries.length,1);
  assert.equal(await afterRestart.get('unknown',route),undefined);
  assert.ok(!JSON.stringify(data).includes('id=private'));
  await afterRestart.change('personal',route,null);
  assert.equal(await afterRestart.get('personal',route),undefined);
  assert.ok(await afterRestart.get('shared',route));
  assert.ok(await afterRestart.get('personal',next));
});
