// Opt-in real SDK smoke. Never auto-installs. Use a trusted, separately locked npm project.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createSdkBridge} from '../skills/lean-tool-execution/scripts/lte-sdk-bridge.mjs';
import {captureConnectedCatalog,runConnectedReadOnly} from '../skills/lean-tool-execution/scripts/lte-connected.mjs';
import {compilePlan} from '../skills/lean-tool-execution/scripts/lte-engine.mjs';
async function main(){
 const [root,version,...extra]=process.argv.slice(2);
 if(!root||!path.isAbsolute(root)||!/^1\.\d+\.\d+$/.test(version??'')||extra.length){console.error('Usage: node tests/lte_sdk_v1_smoke.mjs ABSOLUTE_LOCKED_NPM_PROJECT EXACT_V1_VERSION');return 2;}
 const packageDir=path.join(root,'node_modules','@modelcontextprotocol','sdk');
 if(!fs.existsSync(path.join(root,'package-lock.json'))||!fs.existsSync(path.join(packageDir,'package.json'))){console.error('UNVERIFIED: reviewed external SDK and lockfile required');return 3;}
 const manifest=JSON.parse(fs.readFileSync(path.join(packageDir,'package.json'),'utf8'));
 const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));
 if(manifest.name!=='@modelcontextprotocol/sdk'||manifest.version!==version||lock.packages?.['node_modules/@modelcontextprotocol/sdk']?.version!==version){console.error('UNVERIFIED: exact SDK version mismatch');return 3;}
 const require=createRequire(path.join(root,'package.json'));
 const load=specifier=>{const file=fs.realpathSync(require.resolve(specifier)),rel=path.relative(fs.realpathSync(packageDir),file);if(!rel||path.isAbsolute(rel)||rel==='..'||rel.startsWith('..'+path.sep))throw Error('SDK resolution outside explicit project');return require(file);};
 const {Client}=load('@modelcontextprotocol/sdk/client/index.js'),{Server}=load('@modelcontextprotocol/sdk/server/index.js'),{InMemoryTransport}=load('@modelcontextprotocol/sdk/inMemory.js'),types=load('@modelcontextprotocol/sdk/types.js');
 const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
 const tool={name:'read',description:'Synthetic read fixture',inputSchema:obj({id:{type:'integer'}}),outputSchema:obj({rows:{type:'array',items:obj({id:{type:'integer'},private:{type:'string'}})}}),annotations:{readOnlyHint:true}};
 const server=new Server({name:'lte-test-server',version:'1.0.0'},{capabilities:{tools:{}}});
 let toolCalls=0;
 server.setRequestHandler(types.ListToolsRequestSchema,async()=>({tools:[tool]}));
 server.setRequestHandler(types.CallToolRequestSchema,async q=>{assert.equal(q.params.name,'read');assert.deepEqual(q.params.arguments,{id:1});toolCalls++;return {content:[],structuredContent:{rows:[{id:1,private:'SYNTHETIC_CANARY'}]}};});
 const client=new Client({name:'lte-test-client',version:'1.0.0'},{capabilities:{}});
 const [clientTransport,serverTransport]=InMemoryTransport.createLinkedPair();
 try{
  await server.connect(serverTransport);await client.connect(clientTransport);
  const schemas={list:types.ListToolsResultSchema,call:types.CallToolResultSchema};
  const identity={id:'demo',revision:'a'.repeat(64)};
  const discovery=createSdkBridge({sdk:client,family:'v1',schemas,authorize:q=>q.method==='tools/list',maxRequests:4,timeoutMs:10000});
  const {catalog}=await captureConnectedCatalog({client:discovery,identity,maxMs:10000});
  const rev=catalog.revision;
  const policy={schema:'lte.policy.v1',catalogRevision:rev,allowedTools:['demo:read'],limits:{maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:10000},output:{fields:['id'],masked:[],maxRows:5}};
  const plan={schema:'lte.plan.v1',catalogRevision:rev,steps:[{id:'read',op:'call',tool:'demo:read',schemaDigest:catalog.tools[0].schemaDigest,args:{id:1}}],output:{step:'read',path:['rows']}};
  const review={schema:'lte.connected-review.v1',planDigest:compilePlan(plan,catalog,policy).planDigest,connectorRevision:identity.revision,readOnlyTools:['demo:read'],expiresAt:Date.now()+10000};
  const bridge=createSdkBridge({sdk:client,family:'v1',schemas,readOnlyTools:['read'],maxRequests:4,timeoutMs:10000,authorize:q=>q.method==='tools/list'||q.method==='tools/call'&&q.params.name==='read'&&Object.keys(q.params.arguments).length===1&&q.params.arguments.id===1});
  const result=await runConnectedReadOnly({client:bridge,identity,catalog,plan,policy,review});
  assert.equal(result.status,'complete');assert.deepEqual(result.output.value,[{id:1}]);assert.equal(toolCalls,1);assert.doesNotMatch(JSON.stringify(result),/SYNTHETIC_CANARY/);assert.equal(bridge.stats().requests,2);
  console.log(JSON.stringify({schema:'lte.sdk-smoke.v1',status:'PASS',sdkVersion:version,node:process.versions.node,platform:process.platform,transport:'in-memory',toolCalls,liveExternalService:false,releaseCertified:false}));
  return 0;
 }finally{await Promise.allSettled([client.close(),server.close()]);}
}
try{process.exitCode=await main();}catch{console.error('FAIL: SDK smoke failed; inspect locally without publishing sensitive payloads');process.exitCode=1;}
