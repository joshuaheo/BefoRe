const assert = require('node:assert/strict');
const { test } = require('node:test');

// Compile the actual TypeScript service in memory; no browser or backend is needed.
require('./register-typescript.cjs');
const {buildDemoDataset}=require('../src/data/demoDataset.ts');
const {analyzeBatch,analyzeLikeBatchFast,buildMinimalAnalyzePayload,mergeAnalysisResult}=require('../src/services/analyzerService.ts');
const {probeLocalOllama}=require('../src/services/localOllamaClient.ts');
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

test('LOCAL_ONLY DIRECT_OLLAMA calls localhost:11434 directly for comments and filters invented evidence', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const item = buildDemoDataset('compact').items.find((i) => i.id === 'demo-c-03');
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        message: {
          content: JSON.stringify({
            results: [
              {
                id: item.id,
                analysisStatus: 'SUCCEEDED',
                reviewPriority: 'MEDIUM',
                categories: ['흑역사 후보'],
                reason: '과거 개인정보와 표현을 확인할 필요가 있습니다.',
                evidence: ['[전화번호_가림]', '존재하지 않는 가짜 인용'],
              },
            ],
          }),
        },
      }),
    };
  };
  try {
    const res = await analyzeBatch({
      items: [item],
      mode: 'LOCAL_ONLY',
      signal: new AbortController().signal,
      localConfig: {
        engine: 'DIRECT_OLLAMA',
        ollamaBaseUrl: 'http://localhost:11434',
        model: 'qwen3.5:4b',
        localBackendUrl: 'http://localhost:8080',
      },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'http://localhost:11434/api/chat');
    assert.equal(calls[0].body.model, 'qwen3.5:4b');
    assert.equal(calls[0].body.think, false);
    assert(!calls[0].body.messages[1].content.includes('010-4821-9374'));
    assert.equal(res.results.length, 1);
    assert.deepEqual(res.results[0].categories, ['흑역사 후보']);
    assert.deepEqual(res.results[0].evidence, ['[전화번호_가림]']);
    assert(res.results[0].analysisScope.includes('내 PC 로컬 Ollama'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('LOCAL_ONLY DIRECT_OLLAMA routes likes locally and never hits remote server', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const baseLike = buildDemoDataset('compact').items.find((i) => i.type === 'LIKE');
  const likeWithCaption = {
    ...baseLike,
    id: 'local-like-1',
    dataOrigin: 'UPLOADED',
    likeCaption: 'F1 레이싱 하이라이트 대박 승부',
    likeHashtags: ['f1', 'racing'],
  };
  const likeWithoutCaption = {
    ...baseLike,
    id: 'local-like-2',
    dataOrigin: 'UPLOADED',
    content: '@someone의 게시물에 좋아요',
    likeCaption: undefined,
    likeTitle: undefined,
    likeHashtags: [],
  };
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        message: {
          content: JSON.stringify({
            results: [
              {
                id: 'local-like-1',
                analysisStatus: 'SUCCEEDED',
                reviewPriority: 'LOW',
                categories: ['스포츠'],
                reason: '일반 레이싱 하이라이트 게시물입니다.',
                evidence: ['F1 레이싱'],
              },
            ],
          }),
        },
      }),
    };
  };
  try {
    const out = await analyzeLikeBatchFast([likeWithCaption, likeWithoutCaption], {
      useBackend: true,
      analysisMode: 'LOCAL_ONLY',
      localConfig: {
        engine: 'DIRECT_OLLAMA',
        ollamaBaseUrl: 'http://localhost:11434',
        model: 'qwen3.5:4b',
        localBackendUrl: 'http://localhost:8080',
      },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'http://localhost:11434/api/chat');
    assert.equal(out[0].analysisStatus, 'SUCCEEDED');
    assert.equal(out[0].reviewPriority, 'LOW');
    assert(out[0].analysisScope.includes('내 PC 로컬 Ollama'));
    assert.equal(out[1].analysisStatus, 'UNAVAILABLE');
    assert.equal(out[1].reviewPriority, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('probeLocalOllama rejects non-localhost URLs and picks qwen3.5:4b when installed', async () => {
  const rejected = await probeLocalOllama('https://example.com');
  assert.equal(rejected.ok, false);
  assert.equal(rejected.errorKind, 'INVALID_URL');

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ models: [{ name: 'llama3.2:latest' }, { name: 'qwen3.5:4b' }] }),
  });
  try {
    const ok = await probeLocalOllama('http://localhost:11434');
    assert.equal(ok.ok, true);
    assert.equal(ok.recommendedModel, 'qwen3.5:4b');
    assert.deepEqual(ok.models, ['llama3.2:latest', 'qwen3.5:4b']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Gemini rejection stops scheduling and retains failed like results', async (t) => {
  const { ProviderRequestRejected } = require('../src/services/backendClient.ts');
  const { analyzeOptionalLikeItem } = require('../src/services/analyzerService.ts');
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 424 }));
  const items = buildDemoDataset('compact').items;
  const comment = items.find(item => item.type === 'COMMENT');
  const like = items.find(item => item.type !== 'COMMENT');
  await assert.rejects(analyzeBatch({ items: [comment], mode: 'BACKEND_API',
    signal: new AbortController().signal }), ProviderRequestRejected);
  let stopped = 0;
  const options = { useBackend: true, onProviderRejected: () => stopped++ };
  assert.equal((await analyzeOptionalLikeItem(like, options)).analysisStatus, 'FAILED');
  assert.equal((await analyzeLikeBatchFast([like], options))[0].analysisStatus, 'FAILED');
  assert.equal(stopped, 2);
});
