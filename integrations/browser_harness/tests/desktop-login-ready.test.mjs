import test from 'node:test';import assert from 'node:assert/strict';
import {waitForOwnerLogin} from '../desktop/login-ready.mjs';
test('desktop waits for the current backend owner link without starting a task or using an older link',async()=>{
 let reads=0,waits=0;const login='http://127.0.0.1:3030/?token=synthetic';
 assert.equal(await waitForOwnerLogin('unused',{read:()=>++reads===3?login:undefined,wait:async()=>{waits++;}}),login);assert.equal(reads,3);assert.equal(waits,2);
});
test('owner-link startup wait is bounded and does not swallow unexpected errors',async()=>{
 let waits=0;await assert.rejects(waitForOwnerLogin('unused',{attempts:3,read:()=>undefined,wait:async()=>{waits++;}}),/waiting for its server/);assert.equal(waits,2);
 await assert.rejects(waitForOwnerLogin('unused',{read:()=>{throw Error('unexpected');}}),/unexpected/);
});
