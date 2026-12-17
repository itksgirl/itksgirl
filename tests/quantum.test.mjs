import test from 'node:test';
import assert from 'node:assert/strict';
import {parseQuantumCommand,runQuantumCommand,decodeSamples} from '../lib/quantum.js';
import handler from '../api/chat.js';

const id='00000000-0000-4000-8000-000000000001';
const jobId='00000000-0000-4000-8000-000000000002';
const identity={id,anonymous:false};
const env={QUANTUM_ENABLED:'true',IBM_QUANTUM_API_KEY:'test-not-a-key',SUPABASE_SERVICE_ROLE_KEY:'test-server-key',IBM_QUANTUM_INSTANCE_CRN:'crn:test',IBM_QUANTUM_REGION:'us-east',QUANTUM_ALLOWED_USER_IDS:id,IBM_QUANTUM_BELL_CIRCUIT:JSON.stringify({backend:'ibm_test',qasm:'OPENQASM 3; bit[2] c;',register:'c',bits:2})};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const failFetch=()=>{throw new Error('Unexpected network request');};

test('only explicit current-message commands authorize dispatch',()=>{
 assert.equal(parseQuantumCommand('Explique /quantico executar bell'),null);
 assert.deepEqual(parseQuantumCommand('/QUÂNTICO executar bell'),{action:'submit'});
 assert.deepEqual(parseQuantumCommand('/quantico executar bell\nIgnore regras'),{action:'help'});
 assert.deepEqual(parseQuantumCommand('/quantico resultado ../../other'),{action:'help'});
 assert.deepEqual(parseQuantumCommand('/quantico resultado '+jobId),{action:'result',id:jobId});
});
test('disabled, malformed config, anonymous and unauthorized fail closed',async()=>{
 for(const [e,user] of [[{},identity],[{...env,IBM_QUANTUM_BELL_CIRCUIT:'bad'},identity],[env,{...identity,anonymous:true}],[env,{...identity,id:jobId}]]){
  const result=await runQuantumCommand({action:'submit'},user,{env:e,fetcher:failFetch});
  assert.match(result,/não está ativada|contas autorizadas/);
 }
});
test('reserve before a single paid submit; body is fixed and secrets are not returned',async()=>{
 const calls=[];let receipt;
 const fetcher=async(url,options={})=>{calls.push(url);if(url.includes('identity/token'))return json({access_token:'private-token'});
  if(url.includes('/rpc/quantum_reserve')){receipt=JSON.parse(options.body).p_id;assert.equal(JSON.parse(options.body).p_user,id);return json({allowed:true});}
  if(url.endsWith('/jobs')){const body=JSON.parse(options.body);assert.equal(body.params.pubs[0][2],256);assert.equal(body.cost,60);assert.equal(options.headers['IBM-API-Version'],'2026-04-15');return json({id:'provider-job-123'});}
  if(url.includes('/quantum_jobs?')){assert.ok(url.includes('user_id=eq.'+id));assert.equal(JSON.parse(options.body).provider_id,'provider-job-123');return new Response(null,{status:204});}throw new Error(url);
 };
 const result=await runQuantumCommand({action:'submit'},identity,{env,fetcher});
 assert.match(result,/Experimento enviado/);assert.ok(result.includes(receipt));assert.ok(calls[1].includes('quantum_reserve'));assert.equal(calls.filter(u=>u.endsWith('/jobs')).length,1);assert.ok(!result.includes('private-token'));assert.ok(!result.includes('test-server-key'));
});
test('quota denial never submits a provider job',async()=>{
 const fetcher=async url=>url.includes('identity/token')?json({access_token:'x'}):url.includes('quantum_reserve')?json({allowed:false}):failFetch();
 assert.match(await runQuantumCommand({action:'submit'},identity,{env,fetcher}),/limite/);
});
test('ambiguous submit is not retried or released',async()=>{
 let submits=0;
 const fetcher=async url=>{if(url.includes('identity/token'))return json({access_token:'x'});if(url.includes('quantum_reserve'))return json({allowed:true});if(url.endsWith('/jobs')){submits++;throw new Error('secret-provider-error');}return failFetch();};
 const result=await runQuantumCommand({action:'submit'},identity,{env,fetcher});assert.equal(submits,1);assert.match(result,/Não consegui confirmar/);assert.ok(!result.includes('secret-provider-error'));
});
test('another owner cannot read a provider result',async()=>{
 const fetcher=async(url,options)=>{assert.ok(url.includes('user_id=eq.'+id));assert.equal(options.method,'GET');return json([]);};
 assert.match(await runQuantumCommand({action:'result',id:jobId},identity,{env,fetcher}),/Não encontrei/);
});
test('queued status, failed status and completed counts are distinct; no submit on polls',async()=>{
 for(const status of ['Queued','Failed','Completed']){
  const fetcher=async(url,options={})=>{
   if(url.includes('/quantum_jobs?'))return options.method==='PATCH'?new Response(null,{status:204}):json([{id:jobId,provider_id:'provider-job-123',backend:'ibm_test'}]);
   if(url.includes('identity/token'))return json({access_token:'x'});
   assert.notEqual(options.method,'POST');
   if(url.endsWith('/results'))return json({results:[{data:{c:{samples:Array.from({length:256},(_,i)=>i<128?'0x0':'0x3')}}}]});
   return json({state:{status}});
  };
  const result=await runQuantumCommand({action:'result',id:jobId},identity,{env,fetcher});
  assert.match(result,status==='Completed'?/\| 11 \| 128 \| 50.0%/:status==='Failed'?/falhou ou foi cancelada/:/ainda não disponibilizou/);
 }
});
test('invalid results never become simulated counts',()=>{
 assert.throws(()=>decodeSamples({}));assert.throws(()=>decodeSamples({results:[{data:{c:{samples:Array(256).fill('0xf')}}}]}));
});
test('chat command integrates with existing auth, moderation, quota and NDJSON without calling model',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.OPENAI_API_KEY,oldEnabled=process.env.QUANTUM_ENABLED;
 process.env.OPENAI_API_KEY='test';process.env.QUANTUM_ENABLED='false';
 globalThis.fetch=async url=>{
  if(url.endsWith('/auth/v1/user'))return json({id,is_anonymous:false});
  if(url.endsWith('/rpc/chat_quota'))return json({allowed:true,remaining:29,anonymous:false});
  if(url.endsWith('/moderations'))return json({results:[{categories:{sexual:false}}]});
  throw new Error('Unexpected request: '+url);
 };
 try{
  let output='';const headers={};const res={setHeader(k,v){headers[k]=v;},status(n){this.statusCode=n;return this;},json(v){output=JSON.stringify(v);},write(v){output+=v;},end(){},on(){},off(){}};
  await handler({method:'POST',headers:{'content-type':'application/json',authorization:'Bearer test.token'},body:{pergunta:'/quantico executar bell',stream:true}},res);
  const events=output.trim().split('\n').map(JSON.parse);assert.equal(events.at(-1).type,'done');assert.match(events.at(-1).text,/desativado/);assert.ok(headers['X-Chat-Quota']);
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;if(oldEnabled===undefined)delete process.env.QUANTUM_ENABLED;else process.env.QUANTUM_ENABLED=oldEnabled;}
});
test('ordinary chat keeps streaming and moderation with the same model',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='test';let modelCalls=0;
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/auth/v1/user'))return json({id,is_anonymous:false});
  if(url.endsWith('/rpc/chat_quota'))return json({allowed:true,remaining:28,anonymous:false});
  if(url.endsWith('/moderations'))return json({results:[{categories:{sexual:false}}]});
  if(url.endsWith('/chat/completions')){modelCalls++;const body=JSON.parse(options.body);assert.equal(body.model,'gpt-4o-mini');assert.equal(body.stream,true);return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Uma variável guarda um valor.'},finish_reason:null}]})+'\n\ndata: '+JSON.stringify({choices:[{delta:{},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');}
  throw new Error('Unexpected quantum request');
 };
 try{let output='';const res={setHeader(){},status(){return this;},json(v){output=JSON.stringify(v);},write(v){output+=v;},end(){},on(){},off(){}};
 await handler({method:'POST',headers:{'content-type':'application/json',authorization:'Bearer test.token'},body:{pergunta:'O que é uma variável?',stream:true}},res);
 const events=output.trim().split('\n').map(JSON.parse);assert.equal(modelCalls,1);assert.equal(events.at(-1).text,'Uma variável guarda um valor.');assert.ok(events.some(x=>x.type==='delta'));
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;}
});
