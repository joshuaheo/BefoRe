const assert = require('node:assert/strict');
const { test } = require('node:test');

// Compile the actual TypeScript service in memory; no browser or backend is needed.
require('./register-typescript.cjs');
const {buildDemoDataset}=require('../src/data/demoDataset.ts');
const {analyzeBatch,buildMinimalAnalyzePayload,mergeAnalysisResult}=require('../src/services/analyzerService.ts');
const fixtures=require('../src/data/mockAnalysis.json');

test('routes actual export items by source and server provider without duplicate analysis', async t => {
  const { parseExportFiles } = require('../src/utils/fileParser.ts');
  const { runLikeAnalysis } = require('../src/services/analyzerService.ts');
  const url = 'https://www.instagram.com/reel/example/';
  const entry = {title: 'creator', string_list_data: [{href: url, timestamp: 1700000000}]};
  const files = ['liked_posts.json', 'liked_comments.json'].map(name => new File([JSON.stringify([entry])], name));
  const {items} = await parseExportFiles(files);
  assert.deepEqual(items.map(i => i.likeSource), ['INSTAGRAM_LIKED_POSTS', undefined]);
  let provider = 'gemini';
  const calls = [];
  const jobId = '11111111-1111-1111-1111-111111111111';
  const mock = t.mock.method(globalThis, 'fetch', async (path, options) => {
    const payload = options.body && JSON.parse(options.body);
    calls.push([path, payload]);
    if (path.endsWith('/provider')) return Response.json({provider});
    if (path.endsWith('/posts/analyze')) {
      assert.deepEqual(options.headers, {'Content-Type':'application/json'});
      assert.deepEqual(payload.items, [{id:items[0].id, source:'INSTAGRAM_LIKED_POSTS', url}]);
      return Response.json({jobId}, {status:202});
    }
    if (path.endsWith(jobId)) return Response.json({jobId, status:'COMPLETED', results:[{
      id: items[0].id, analysisStatus:'SUCCEEDED', categories:['정치'], sourceStatus:{caption:'AVAILABLE', hashtags:'EMPTY', thumbnail:'AVAILABLE'},
      visibleThumbnailDetails:'투표함', reason:'선거 안내',
    }]});
    assert(path.endsWith('/like/batch'));
    return Response.json({results:payload.items.map(i => ({...i, analysisStatus:'SUCCEEDED', reviewPriority:'LOW',
      categories:[], reason:null, evidence:[], analysisScope:'caption', thumbnailAnalyzed:false, linkAccessible:false}))});
  });
  const options = {apiBase:'', signal:new AbortController().signal};
  const results = [];
  await runLikeAnalysis(items, 'BACKEND_API', false, options, rows => results.push(...rows));
  assert.deepEqual(results.map(r => r.reviewPriority), [null,'LOW']);
  assert.deepEqual(results[0].categories,['정치']);
  assert.deepEqual(calls.at(-1)[1].items.map(i => i.id), [items[1].id]);
  assert.equal(calls.length, 4);
  calls.length = 0;
  provider = 'ollama';
  await runLikeAnalysis(items, 'BACKEND_API', false, options, () => {});
  assert.deepEqual(calls.map(c => c[0]), ['/api/analyze/like/provider','/api/analyze/like/batch']);
  const count = mock.mock.callCount();
  await runLikeAnalysis(items, 'LOCAL_ONLY', false, options, () => {});
  assert.equal(mock.mock.callCount(), count);
});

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

const { recordSourceCleanup, updateCleanupStatus } = require('../src/utils/cleanupState.ts');
test('deleted source completion cannot be cancelled or downgraded', () => {
  const item = buildDemoDataset('compact').items[0];
  const deleted = recordSourceCleanup(item, 'DELETED');
  assert.equal(deleted.actionStatus, 'USER_MARKED_DONE');
  assert.equal(deleted.selectedForCleanup, true);
  for (const status of ['UNREVIEWED', 'LATER', 'NO_ACTION']) assert.strictEqual(updateCleanupStatus(deleted, status), deleted);
  assert.strictEqual(recordSourceCleanup(deleted, 'PRIVATE'), deleted);
  assert.equal(item.actionStatus, 'UNREVIEWED');
  assert.equal(deleted.analysisStatus, item.analysisStatus);
});
test('private completion can be cancelled and completed again', () => {
  const item = buildDemoDataset('compact').items[0];
  const privateItem = recordSourceCleanup(item, 'PRIVATE');
  assert.equal(privateItem.actionStatus, 'USER_MARKED_DONE');
  const cancelled = updateCleanupStatus(privateItem, 'UNREVIEWED');
  assert.equal(cancelled.actionStatus, 'UNREVIEWED');
  assert.equal(cancelled.sourceCleanupAction, undefined);
  assert.equal(cancelled.sourceUnavailableNote, false);
  assert.equal(recordSourceCleanup(cancelled, 'PRIVATE').actionStatus, 'USER_MARKED_DONE');
});
test('private completion can become a locked deletion without double counting', () => {
  const item = buildDemoDataset('compact').items[0];
  const deleted = recordSourceCleanup(recordSourceCleanup(item, 'PRIVATE'), 'DELETED');
  const targets = [deleted].filter(item => item.selectedForCleanup);
  assert.equal(targets.filter(item => item.actionStatus === 'USER_MARKED_DONE').length, 1);
  assert.equal(deleted.sourceCleanupAction, 'DELETED');
});

const { isEmbarrassingCandidate } = require('../src/utils/activityFilters.ts');
test('embarrassing tab uses successful category classifications including HIGH priority', () => {
  const item = { ...buildDemoDataset('compact').items[0], analysisStatus: 'SUCCEEDED', categories: ['흑역사 후보'], reviewPriority: 'MEDIUM' };
  assert(isEmbarrassingCandidate(item));
  assert(isEmbarrassingCandidate({ ...item, reviewPriority: 'HIGH' }));
  assert(isEmbarrassingCandidate({ ...item, actionStatus: 'USER_MARKED_DONE' }));
  assert(isEmbarrassingCandidate({ ...item, categories: [' 흑역사 후보 '] }));
  assert(!isEmbarrassingCandidate({ ...item, type: 'LIKE' }));
  for (const analysisStatus of ['FAILED', 'PENDING', 'ANALYZING', 'UNDETERMINED', 'NOT_REQUESTED']) {
    assert(!isEmbarrassingCandidate({ ...item, analysisStatus }));
  }
});
test('taste-only tags, keywords in content and MEDIUM alone do not populate embarrassing tab', () => {
  const item = { ...buildDemoDataset('compact').items[0], analysisStatus: 'SUCCEEDED', reviewPriority: 'MEDIUM', categories: [], tasteTags: ['EMOTIONAL'], content: '흑역사 후보라는 단어를 언급한 일반 댓글' };
  assert(!isEmbarrassingCandidate(item));
  assert(!isEmbarrassingCandidate({ ...item, categories: ['문맥 확인 권장'] }));
});
