import test from 'node:test';import assert from 'node:assert/strict';
import {workspaceUploadPaths} from '../workspace-upload-paths.mjs';
test('Windows upload keeps allowed-root spelling and actual filename case after real containment checks',()=>{
 const result=workspaceUploadPaths(['C:/Users/Test/Work/Report.JSON'],'c:\\users\\test\\work',{platform:'win32',realpath:file=>/Report/.test(file)?'C:\\Users\\Test\\Work\\Report.JSON':'C:\\Users\\Test\\Work',isFile:()=>true});
 assert.deepEqual(result,['c:\\users\\test\\work\\Report.JSON']);
});
test('upload cannot escape through sibling prefixes, links, directories or relative paths',()=>{
 const options={platform:'win32',realpath:file=>file==='C:\\work\\link'?'C:\\private\\secret.txt':file,isFile:file=>file!=='C:\\work\\folder'};
 for(const file of ['C:\\workspace\\secret.txt','C:\\work\\link','C:\\work\\folder','relative.txt','C:\\work\\..\\private\\secret.txt'])assert.throws(()=>workspaceUploadPaths([file],'C:\\work',options),/No file was uploaded/);
 assert.equal(workspaceUploadPaths(undefined,'unused'),undefined);assert.deepEqual(workspaceUploadPaths([],'C:\\work',options),[]);
});
