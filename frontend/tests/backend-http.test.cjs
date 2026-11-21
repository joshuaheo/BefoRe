const assert = require('node:assert/strict');
const { test } = require('node:test');
require('./register-typescript.cjs');
const { requestBackendAnalysis } = require('../src/services/backendClient.ts');
const { buildDemoDataset } = require('../src/data/demoDataset.ts');
const { buildMinimalAnalyzePayload } = require('../src/services/analyzerService.ts');
const apiBase = process.env.SIMULATION_BASE_URL;
if (!/^http:\/\/127\.0\.0\.1:\d+\/backend$/.test(apiBase ?? '')) {
  throw new Error('Set SIMULATION_BASE_URL to the running local Postman simulation, e.g. http://127.0.0.1:5190/backend');
}
const request = buildMinimalAnalyzePayload(buildDemoDataset('compact').items.slice(2,4));
const options = () => ({ apiBase, signal: new AbortController().signal });
async function scenario(name) {
  const response = await fetch(`${apiBase}/__test/scenario`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({name}),
  });
  assert.equal(response.status,200);
}
test('HTTP success sends only masked payload and optional team access header', async()=>{
  await scenario('success');
  const result=await requestBackendAnalysis(request,{...options(),demoToken:'synthetic-test-token'});
  assert.equal(result.results.length,request.items.length);
  const observed=await (await fetch(`${apiBase}/__test/observed`)).json();
  assert.deepEqual(observed.body,request);
  assert.equal(observed.hasDemoToken,true);
  assert(!JSON.stringify(observed.body).includes('010-4821-9374'));
  assert.deepEqual(Object.keys(observed.body.items[0]).sort(),['id','text']);
});
test('HTTP 400, 401, 429, 502 and 503 return actionable failures',async()=>{
  for(const [status,message] of [[400,/요청 형식/],[401,/접근 코드/],[429,/호출 한도/],[502,/AI 응답/],[503,/Gemini 키/]]) {
    await scenario(`status-${status}`);
    await assert.rejects(requestBackendAnalysis(request,options()),message);
  }
});
test('incomplete, duplicate, foreign-ID and policy-mismatch responses are rejected',async()=>{
  for(const name of ['missing','duplicate','foreign','policy','bad-status']) {
    await scenario(name);
    await assert.rejects(requestBackendAnalysis(request,options()),/항목 ID/);
  }
});
test('non-JSON response does not become a successful batch',async()=>{
  await scenario('malformed');
  await assert.rejects(requestBackendAnalysis(request,options()),/JSON/);
});
test('timeout and user cancellation are distinguishable',async()=>{
  await scenario('slow');
  await assert.rejects(requestBackendAnalysis(request,{...options(),timeoutMs:30}),/시간이 초과/);
  const controller=new AbortController();
  const pending=requestBackendAnalysis(request,{apiBase,signal:controller.signal});
  setTimeout(()=>controller.abort(),30);
  await assert.rejects(pending,{name:'AbortError'});
});
test('the same batch can be retried after a server failure',async()=>{
  await scenario('status-503');
  await assert.rejects(requestBackendAnalysis(request,options()));
  await scenario('success');
  const result=await requestBackendAnalysis(request,options());
  assert.deepEqual(result.results.map(item=>item.id),request.items.map(item=>item.id));
});
