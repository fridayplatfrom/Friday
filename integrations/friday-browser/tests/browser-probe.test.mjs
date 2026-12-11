import test from 'node:test';import assert from 'node:assert/strict';
import {probeRead} from '../extension/browser-probe.mjs';
test('a timed-out read-only probe gets one fresh observation',async()=>{let calls=0;const value=await probeRead(()=>++calls===1?new Promise(()=>{}):{ok:true},25);assert.deepEqual(value,{ok:true});assert.equal(calls,2);});
test('an unresponsive read stops after two probes',async()=>{let calls=0;await assert.rejects(probeRead(()=>{calls++;return new Promise(()=>{});},25),{code:'FRIDAY_BROWSER_READ_TIMEOUT'});assert.equal(calls,2);});
test('non-timeout failures and successful probes are not repeated',async()=>{let calls=0;await assert.rejects(probeRead(()=>{calls++;throw Error('No receiving end');}),/No receiving end/);assert.equal(calls,1);assert.equal(await probeRead(()=>{calls++;return 'ready';}),'ready');assert.equal(calls,2);});
