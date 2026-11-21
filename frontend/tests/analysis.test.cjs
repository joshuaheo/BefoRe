const assert = require('node:assert/strict');
const { test } = require('node:test');

// Compile the actual TypeScript service in memory; no browser or backend is needed.
require('./register-typescript.cjs');
const {buildDemoDataset}=require('../src/data/demoDataset.ts');
const {analyzeBatch,buildMinimalAnalyzePayload,mergeAnalysisResult}=require('../src/services/analyzerService.ts');
const fixtures=require('../src/data/mockAnalysis.json');

test('JSON fixtures cover every sample comment with unique IDs',()=>{
  const items=buildDemoDataset('compact').items;
  assert.equal(items.length,26);
  assert.equal(buildDemoDataset('scale').items.length,120);
  const comments=items.filter(i=>i.type==='COMMENT');
  assert.equal(new Set(fixtures.results.map(i=>i.id)).size,comments.length);
  assert.deepEqual(fixtures.results.map(i=>i.id).sort(),comments.map(i=>i.id).sort());
  assert(items.every(i=>i.dataOrigin==='DEMO_SYNTHETIC'));
});
test('request payload omits personal metadata and masks detected contact details',()=>{
  const item=buildDemoDataset('compact').items.find(i=>i.id==='demo-c-03');
  const payload=buildMinimalAnalyzePayload([item]);
  assert.deepEqual(Object.keys(payload).sort(),['items','policyVersion']);
  assert.deepEqual(Object.keys(payload.items[0]).sort(),['id','text']);
  assert(!payload.items[0].text.includes('010-4821-9374'));
});
test('sample results preserve undetermined status and user cleanup choices',async()=>{
  const items=buildDemoDataset('compact').items.filter(i=>i.type==='COMMENT');
  const response=await analyzeBatch({items,mode:'PROTOTYPE_AI',signal:new AbortController().signal});
  assert.equal(response.results.length,items.length);
  assert.equal(response.results.find(i=>i.id==='demo-c-09').analysisStatus,'UNDETERMINED');
  const item={...items[0],actionStatus:'USER_MARKED_DONE',lastOpenedOriginalAt:'2026-11-21T00:00:00Z'};
  const merged=mergeAnalysisResult(item,response.results[0]);
  assert.equal(merged.actionStatus,item.actionStatus);
  assert.equal(merged.lastOpenedOriginalAt,item.lastOpenedOriginalAt);
  assert(merged.analysisScope.includes('실제 AI 호출 없음'));
});
test('cancelled batches reject, and failed batches can be retried',async()=>{
  const items=buildDemoDataset('compact').items.slice(0,2);
  const controller=new AbortController();
  const pending=analyzeBatch({items,mode:'PROTOTYPE_AI',signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(analyzeBatch({items,mode:'PROTOTYPE_AI',signal:new AbortController().signal,simulateFailure:true}));
  const retry=await analyzeBatch({items,mode:'PROTOTYPE_AI',signal:new AbortController().signal});
  assert.equal(retry.results.length,2);
});
