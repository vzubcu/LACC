import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateCatalog,searchTools,describeTool} from '../skills/lean-tool-execution/scripts/lte-catalog.mjs';
import {parseBoundedJson} from '../skills/lean-tool-execution/scripts/lte-json.mjs';
const cli=fileURLToPath(new URL('../skills/lean-tool-execution/scripts/lte.mjs',import.meta.url));
const tool=(name,description='list issues')=>({name,description,inputSchema:{type:'object',properties:{state:{type:'string'}}},outputSchema:null,annotations:{readOnlyHint:true}});
const data=(tools=[tool('list_issues')])=>({schema:'lte.catalog.v1',connectors:[{id:'demo',revision:'a'.repeat(64),tools}]});
function fixture(t,value=data()){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lte catalog '));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(value));return dir;
}
function run(dir,...args){return spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',timeout:10000,windowsHide:true});}
function json(dir,...args){const r=run(dir,...args);assert.equal(r.status,0,r.stderr);assert.ok(Buffer.byteLength(r.stdout)<=8192);return JSON.parse(r.stdout);}
test('import validates explicit snapshot without persistence or dispatch',t=>{
 const dir=fixture(t),before=fs.readFileSync(path.join(dir,'catalog.json'));
 const result=json(dir,'catalog','import','--file','catalog.json');
 assert.equal(result.toolCount,1);assert.equal(result.persisted,false);assert.equal(result.authorizationGranted,false);assert.equal(result.coverage,'complete-local-snapshot-only');
 assert.deepEqual(fs.readdirSync(dir),['catalog.json']);assert.deepEqual(fs.readFileSync(path.join(dir,'catalog.json')),before);
});
test('search defaults to names only, ranks deterministically and exposes coverage',t=>{
 const dir=fixture(t,data([tool('list_issues'),tool('find','issues'),tool('list_issues_archive'),tool('other','SECRET_CANARY')]));
 const r=json(dir,'tools','search','--catalog','catalog.json','--query','list issues','--limit','2');
 assert.deepEqual(r.results.map(x=>x.id),['demo:list_issues','demo:list_issues_archive']);
 assert.equal(r.matched,3);assert.equal(r.omitted,1);assert.equal(r.truncated,true);assert.ok(r.results.every(x=>Object.keys(x).length===2));assert.doesNotMatch(JSON.stringify(r),/SECRET_CANARY|inputSchema/);
 const empty=json(dir,'tools','search','--catalog','catalog.json','--query','absent');
 assert.equal(empty.matched,0);assert.equal(empty.truncated,false);
});
test('description is explicit, schema is disclosed only for selected ID and expected revision',t=>{
 const dir=fixture(t,data([tool('list_issues','List synthetic issues'),{...tool('other','SECRET_CANARY'),inputSchema:{type:'object',description:'OTHER_SCHEMA_CANARY'}}]));
 const found=json(dir,'tools','search','--catalog','catalog.json','--query','list issues','--detail','description');
 assert.equal(found.results[0].description,'List synthetic issues');
 const selected=json(dir,'tools','describe','--catalog','catalog.json','--id',found.results[0].id,'--expect-revision',found.catalogRevision);
 assert.equal(selected.tool.schemaDigest,found.results[0].schemaDigest);assert.equal(selected.effect,'unknown');assert.equal(selected.declaredAnnotationsTrusted,false);assert.equal(selected.schemaValidation,'not-performed');assert.doesNotMatch(JSON.stringify(selected),/OTHER_SCHEMA_CANARY/);
 const absent=run(dir,'tools','describe','--catalog','catalog.json','--id','demo:list_issues');assert.equal(absent.status,2);
});
test('digest ignores ordering of object keys, connectors and tools; detects schema and revision drift',()=>{
 const a=data([tool('a'),tool('b')]);a.connectors.push({id:'second',revision:'b'.repeat(64),tools:[tool('a')]});
 const original=validateCatalog(a);const reordered=structuredClone(a);reordered.connectors.reverse();reordered.connectors[1].tools.reverse();
 reordered.connectors[1].tools[0].inputSchema={properties:{state:{type:'string'}},type:'object'};
 assert.equal(validateCatalog(reordered).revision,original.revision);
 const changed=structuredClone(a);changed.connectors[0].tools[0].inputSchema.properties.state.type='number';
 const next=validateCatalog(changed);assert.notEqual(next.revision,original.revision);assert.notEqual(next.tools[0].schemaDigest,original.tools[0].schemaDigest);
 assert.throws(()=>describeTool(next,{id:'demo:a',expected:original.revision}),/revision mismatch/);
 changed.connectors[0].revision='c'.repeat(64);assert.notEqual(validateCatalog(changed).revision,next.revision);
});
test('1000 tool snapshot remains bounded; no implicit schema disclosure',t=>{
 const dir=fixture(t,data(Array.from({length:1000},(_,i)=>tool('issue_'+String(i).padStart(4,'0'),'issue '+('x'.repeat(900))))));
 const result=json(dir,'tools','search','--catalog','catalog.json','--query','issue','--detail','description','--limit','50');
 assert.equal(result.matched,1000);assert.ok(result.returned>0&&result.returned<50);assert.equal(result.omitted,1000-result.returned);assert.equal(result.truncated,true);assert.doesNotMatch(JSON.stringify(result),/inputSchema/);
});
test('oversized selected schema fails closed rather than truncating',t=>{
 const dir=fixture(t,data([{...tool('large'),inputSchema:{type:'object',description:'x'.repeat(10000)}}]));
 const found=json(dir,'tools','search','--catalog','catalog.json','--query','large');
 const r=run(dir,'tools','describe','--catalog','catalog.json','--id','demo:large','--expect-revision',found.catalogRevision);
 assert.equal(r.status,2);assert.equal(r.stdout,'');assert.match(r.stderr,/output budget/);
});
test('reject invalid metadata, duplicate connector/tool IDs and unsafe catalog shapes',()=>{
 for(const mutate of [a=>a.schema='v2',a=>a.connectors.push(a.connectors[0]),a=>a.connectors[0].tools.push(a.connectors[0].tools[0]),a=>a.connectors[0].id='https://secret',a=>a.connectors[0].revision='password',a=>a.connectors[0].tools[0].annotations={trusted:true},a=>a.connectors[0].tools[0].inputSchema=[],a=>a.connectors[0].tools[0].description='x'.repeat(1025),a=>a.connectors[0].tools=Array.from({length:1001},(_,i)=>tool('t'+i))]){
  const a=data();mutate(a);assert.throws(()=>validateCatalog(a));
 }
});
test('duplicate JSON keys including escaped spellings and nested keys are rejected',()=>{
 for(const raw of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"x":[{"k":0,"k":1}]}'])assert.throws(()=>parseBoundedJson(Buffer.from(raw)),/duplicate JSON key/);
 assert.deepEqual(parseBoundedJson(Buffer.from('{"a":{"k":0},"b":{"k":1},"s":"{\\\"k\\\":1,\\\"k\\\":2}"}')).b,{k:1});
});
test('wrong revision and invalid search arguments fail without echoing input',t=>{
 const dir=fixture(t);
 for(const args of [['--query','issues','--expect-revision','f'.repeat(64)],['--query','!'],['--query','SECRET_CANARY','--limit','51'],['--query','issues','--detail','full'],['--query','issues','--limit','0']]){
 const r=run(dir,'tools','search','--catalog','catalog.json',...args);assert.equal(r.status,2);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/SECRET_CANARY/);
 }
});
