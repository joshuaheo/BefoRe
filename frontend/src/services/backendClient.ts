import type { AnalyzeApiRequest, AnalyzeApiResponse } from '../types/activity';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string');
const nullableString = (value: unknown) => value === null || typeof value === 'string';

export function validateAnalysisResponse(value: unknown, request: AnalyzeApiRequest): AnalyzeApiResponse {
  const invalid = () => new Error('서버 분석 결과의 형식·정책 버전·항목 ID가 요청과 일치하지 않습니다. 다시 시도해 주세요.');
  if (!isRecord(value) || value.policyVersion !== request.policyVersion ||
      !Array.isArray(value.results) || value.results.length !== request.items.length) throw invalid();
  const expected = new Set(request.items.map(item => item.id));
  const seen = new Set<string>();
  for (const row of value.results) {
    if (!isRecord(row) || typeof row.id !== 'string' || !expected.has(row.id) || seen.has(row.id) ||
        !['SUCCEEDED', 'UNDETERMINED', 'FAILED'].includes(String(row.analysisStatus)) ||
        ![null, 'HIGH', 'MEDIUM', 'LOW'].includes(row.reviewPriority as string | null) ||
        (row.analysisStatus === 'SUCCEEDED' && row.reviewPriority === null) ||
        (row.analysisStatus !== 'SUCCEEDED' && row.reviewPriority !== null) ||
        !strings(row.categories) || !strings(row.evidence) || !nullableString(row.reason) ||
        typeof row.analysisScope !== 'string' || row.policyVersion !== request.policyVersion ||
        (row.statusDetail !== undefined && !nullableString(row.statusDetail)) ||
        (row.tasteReason !== undefined && !nullableString(row.tasteReason)) ||
        (row.tasteTags !== undefined && (!strings(row.tasteTags) ||
          !row.tasteTags.every(tag => ['EMOTIONAL', 'FANGIRLING', 'DATED_SLANG'].includes(tag))))) throw invalid();
    seen.add(row.id);
  }
  return value as unknown as AnalyzeApiResponse;
}

export async function requestBackendAnalysis(request: AnalyzeApiRequest, options: {
  apiBase: string; signal: AbortSignal; demoToken?: string; timeoutMs?: number;
}): Promise<AnalyzeApiResponse> {
  if (request.items.length < 1 || request.items.length > 10 ||
      new Set(request.items.map(item => item.id)).size !== request.items.length ||
      request.items.some(item => !item.id.trim() || item.id.length > 120 || !item.text.trim() || item.text.length > 5000)) {
    throw new Error('서버 분석은 묶음당 1~10건, 댓글당 5,000자까지 지원합니다. 비어 있는 댓글이나 중복 ID도 확인해 주세요.');
  }
  if (options.signal.aborted) throw new DOMException('사용자가 분석을 중단했습니다.', 'AbortError');
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, options.timeoutMs ?? 45000);
  try {
    const response = await fetch(`${options.apiBase.replace(/\/$/, '')}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(options.demoToken ? { 'X-Demo-Token': options.demoToken } : {}) },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!response.ok) {
      const messages: Record<number, string> = {
        400: '분석 요청 형식이나 댓글 길이를 확인해 주세요.',
        401: '서버 접근 코드가 필요하거나 올바르지 않습니다. 검토 준비 화면에서 코드를 확인해 주세요.',
        429: 'AI 호출 한도에 도달했습니다. 잠시 후 실패한 묶음을 다시 시도해 주세요.',
        502: 'AI 응답을 처리하지 못했습니다. 실패한 묶음을 다시 시도해 주세요.',
        503: 'AI 서버를 사용할 수 없습니다. 백엔드의 Gemini 키 설정과 연결 상태를 확인해 주세요.',
      };
      throw new Error(messages[response.status] ?? `분석 서버 응답 오류 (HTTP ${response.status})`);
    }
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new Error('분석 서버가 올바른 JSON 결과를 반환하지 않았습니다.'); }
    return validateAnalysisResponse(data, request);
  } catch (error) {
    if (options.signal.aborted) throw new DOMException('사용자가 분석을 중단했습니다.', 'AbortError');
    if (timedOut) throw new Error('분석 서버 응답 시간이 초과되었습니다. 실패한 묶음을 다시 시도해 주세요.');
    if (error instanceof TypeError) throw new Error('분석 서버에 연결하지 못했습니다. 백엔드 실행, API 주소, CORS 설정을 확인해 주세요.');
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal.removeEventListener('abort', onAbort);
  }
}
