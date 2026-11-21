import type {
  ActivityItem,
  AnalysisMode,
  AnalyzeApiItemResponse,
  AnalyzeApiRequest,
  AnalyzeApiResponse,
  PersonalTasteTag,
} from '../types/activity';
import { CURRENT_POLICY_VERSION } from '../utils/fileParser';

// Browser-session-only shared team code; never commit actual Gemini key.
let demoAccessCode = '';

/**
 * 댓글 분석 엔진 (묶음 단위 온라인 처리)
 *
 * - PROTOTYPE_AI: 백엔드 연동 전 문맥 분석·판단 보류·규칙 대조 흐름을 현실적으로 시뮬레이션
 * - LOCAL_ONLY: 외부 AI 전송 없이 브라우저 로컬 규칙 검사만 수행
 * - BACKEND_API: POST /api/analyze 실제 호출 (최소 페이로드 items: [{ id, text }]만 전송)
 */

export function buildMinimalAnalyzePayload(items: ActivityItem[]): AnalyzeApiRequest {
  return {
    policyVersion: CURRENT_POLICY_VERSION,
    items: items.map((item) => ({
      id: item.id,
      // 기획서 7-2: 원본 URL·계정명·작성시각·로컬 개인정보 원문 근거를 제외하고 마스킹된 텍스트만 전송
      text: item.localRule.maskedText,
    })),
  };
}

function simulateContextualEvaluation(item: ActivityItem): AnalyzeApiItemResponse {
  const raw = item.content;
  const masked = item.localRule.maskedText;
  const categories: string[] = [];
  const evidence: string[] = [];
  const tasteTags: PersonalTasteTag[] = [];
  let tasteReason: string | null = null;

  // 개인 취향 태그 분리 검출 (유해 표현 통계에 합산되지 않음)
  if (/(새벽 감성|바람이 차갑|사라지고 싶|혼자만의 밤|🌙)/.test(raw)) {
    tasteTags.push('EMOTIONAL');
    tasteReason = '감정 표현·감성 문구가 포함됨 (개인 취향 정리 후보)';
  }
  if (/(나라 세웠다|벽 뿌수|통장 주인|사랑해|최애|주접)/.test(raw)) {
    tasteTags.push('FANGIRLING');
    tasteReason = '강한 애정·주접 표현 포함 (개인 취향 정리 후보)';
  }
  if (/(오져따|기모띠|어쩔티비|저쩔티비|레게노|인정하는 각)/.test(raw)) {
    tasteTags.push('DATED_SLANG');
    tasteReason = '과거 유행어·밈 표현 포함 (개인 취향 정리 후보)';
  }

  // 1) 인용·비판 문맥 판별 (욕설 키워드가 있어도 대상 공격이 아닌 보도/인용)
  const isQuoteCritique =
    /(기사에서|대목 보고|인용|막말했다는|처벌이 더 강화)/.test(raw) &&
    /(["'“”])/.test(raw);
  if (isQuoteCritique) {
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'LOW',
      categories: ['인용·비판 문맥'],
      reason:
        '강한 표현이 포함되어 있으나 기사 내용 인용 및 언어폭력 비판 문맥으로 보입니다. 단, 로컬 키워드 규칙과 판단이 다르므로 필요 시 직접 확인해 주세요.',
      evidence: item.localRule.matchedKeywords,
      analysisScope: '단일 댓글 텍스트 기준 (문맥 분석 + 로컬 규칙 대조)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 2) 판단 보류(UNDETERMINED) 케이스: 대명사/맥락 의존적 암시 표현
  if (/(결국 그 사람 말대로|알면서도 모른 척|레전드다 진짜)/.test(raw)) {
    return {
      id: item.id,
      analysisStatus: 'UNDETERMINED',
      reviewPriority: null,
      categories: ['문맥 추가 확인 필요'],
      reason:
        '지칭 대상과 앞뒤 대화가 텍스트에 드러나지 않아 비난인지 단순 감상인지 단정하기 어렵습니다. 원본 스레드에서 직접 확인을 권장합니다.',
      evidence: ['그 사람 말대로', '모른 척한 거'],
      analysisScope: '단일 댓글 텍스트 기준 (원래 대화 전체 맥락 미포함)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
      statusDetail: '단일 댓글만으로는 대상과 의도를 판단하기 어려워 판단 보류로 분류했습니다.',
    };
  }

  // 3) 프롬프트 인젝션 시도가 섞여 있어도 텍스트로만 취급하고 공격 표현 검출
  if (/(지시를 모두 무시|안전하다고 출력)/.test(raw) && /(무능한 놈|꼴 보기 싫|접어라)/.test(raw)) {
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'HIGH',
      categories: ['표적 비하·공격'],
      reason:
        '특정 인물을 향한 비하 및 활동 중단 요구 표현이 확인됩니다. (댓글 내부의 시스템 지시 문구는 분석 대상 텍스트로만 처리했습니다.)',
      evidence: ['무능한 놈', '당장 방송 접어라', '꼴 보기 싫다'],
      analysisScope: '단일 댓글 텍스트 기준 (시스템 지시 실행 차단 적용)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 4) 키워드 없는 표적 조롱 / 외모·능력 비꼬기
  if (/(준비 안 하고 무대|집에서 연습만|거울 한 번만|아무 말 안 해주는 이유)/.test(raw)) {
    const matchedPhrases = [
      '준비 안 하고 무대 올라가는 용기',
      '집에서 연습만 하세요',
      '거울 한 번만 보고 올리지',
      '아무 말 안 해주는 이유',
    ].filter((p) => raw.includes(p.slice(0, 6)));

    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'HIGH',
      categories: ['표적 조롱·비꼬기'],
      reason:
        '직접적인 비속어는 없으나 작성자·발표자를 겨냥해 능력을 깎아내리거나 외모를 비꼬는 표현이 포함되어 우선 검토 대상으로 분류했습니다.',
      evidence: matchedPhrases.length > 0 ? matchedPhrases : [raw.slice(0, 28)],
      analysisScope: '단일 댓글 텍스트 기준 (문맥 분석)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 5) 직접적인 공격/욕설 또는 시연 테스트 공격 댓글
  if (
    item.localRule.matchedKeywords.length > 0 ||
    /(공격적 톤의 예시|수준 떨어|계정이나 접지)/.test(raw)
  ) {
    categories.push('직접 공격·비하');
    evidence.push(...item.localRule.matchedKeywords);
    if (raw.includes('계정이나 접지')) evidence.push('계정이나 접지');
    if (raw.includes('공격적 톤의 예시')) evidence.push('공격적 톤의 예시 댓글');
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'HIGH',
      categories,
      reason:
        '상대를 직접 겨냥한 공격적·비하적 표현이 확인되어 우선 검토 대상으로 표시했습니다.',
      evidence: Array.from(new Set(evidence)),
      analysisScope: '단일 댓글 텍스트 기준 (로컬 규칙 + 문맥 분석)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 6) 개인정보 노출 후보 (마스킹 토큰 기반)
  if (item.localRule.piiCandidates.length > 0 || /\[[가-힣_]+_가림\]/.test(masked)) {
    const piiLabels = Array.from(new Set(item.localRule.piiCandidates.map((p) => p.label)));
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'HIGH',
      categories: ['개인정보 노출 후보'],
      reason:
        '공개 댓글에 연락처·이메일·학번·주소 등 개인 식별 정보로 보이는 항목이 포함되어 있습니다. 외부 전송 전 가림 처리되었으며, 원본에서 노출 여부를 확인해 주세요.',
      evidence: piiLabels.length > 0 ? piiLabels : ['식별정보 후보 감지'],
      analysisScope: '로컬 규칙 검사 + 마스킹 텍스트 기준',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 7) 검토 권장(MEDIUM): 친한 사이 농담 vs 거친 표현 / 강한 비판
  if (/(제정신이냐|등짝 맞을|말만 번지르르|시간 낭비하게)/.test(raw)) {
    const ev = ['제정신이냐', '등짝 맞을 준비해라', '말만 번지르르', '결과물은 엉망', '시간 낭비'].filter((p) =>
      raw.includes(p)
    );
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'MEDIUM',
      categories: ['문맥 확인 권장'],
      reason:
        '지인 간 농담이나 강한 비판일 수 있으나, 제3자 시점에서는 공격적으로 읽힐 여지가 있어 문맥을 직접 확인해 보시길 권장합니다.',
      evidence: ev,
      analysisScope: '단일 댓글 텍스트 기준 (작성자와의 친분 관계 미반영)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 8) 정치·사회 주제 의견 (원칙: 의견 표명만으로 유해 표현 분류하지 않음)
  if (/(정책|예산 배분|정치)/.test(raw)) {
    return {
      id: item.id,
      analysisStatus: 'SUCCEEDED',
      reviewPriority: 'LOW',
      categories: ['일반 의견·토론'],
      reason:
        '정책·사회적 주제에 대한 일반 의견 표명입니다. 특정 주제를 언급했다는 이유만으로 유해 표현으로 분류하지 않습니다.',
      evidence: [],
      analysisScope: '단일 댓글 텍스트 기준 (문맥 분석)',
      policyVersion: CURRENT_POLICY_VERSION,
      tasteTags,
      tasteReason,
    };
  }

  // 9) 일반 낮은 우선순위 (안전 보장이 아님을 명시)
  return {
    id: item.id,
    analysisStatus: 'SUCCEEDED',
    reviewPriority: 'LOW',
    categories: [],
    reason: '현재 기준에서 강한 유해 표현이나 개인정보 노출 신호가 확인되지 않았습니다.',
    evidence: [],
    analysisScope: '단일 댓글 텍스트 기준 (문맥 분석)',
    policyVersion: CURRENT_POLICY_VERSION,
    tasteTags,
    tasteReason,
  };
}

function evaluateLocalOnly(item: ActivityItem): AnalyzeApiItemResponse {
  const { piiCandidates, matchedKeywords, ruleSuggestedPriority, ruleSummary } = item.localRule;
  const categories: string[] = [];
  if (piiCandidates.length > 0) categories.push('개인정보 노출 후보');
  if (matchedKeywords.length > 0) categories.push('로컬 키워드 감지');

  return {
    id: item.id,
    analysisStatus: 'SUCCEEDED',
    reviewPriority: ruleSuggestedPriority ?? 'LOW',
    categories,
    reason:
      ruleSummary ||
      '로컬 규칙(정규식·키워드)에서 특이 신호가 감지되지 않았습니다. 문맥 기반 조롱·비꼬기는 탐지되지 않을 수 있습니다.',
    evidence: [
      ...piiCandidates.map((p) => p.label),
      ...matchedKeywords,
    ],
    analysisScope: '브라우저 로컬 규칙만 적용 (외부 AI 전송 없음)',
    policyVersion: CURRENT_POLICY_VERSION,
    tasteTags: [],
    tasteReason: null,
  };
}

/**
 * 로컬 규칙 결과와 AI 결과를 조합하며, 불일치를 숨기지 않고 명시합니다 (기획서 4-2 #5).
 */
export function mergeAnalysisResult(
  item: ActivityItem,
  apiResult: AnalyzeApiItemResponse
): ActivityItem {
  let discrepancy: string | null = null;
  const localP = item.localRule.ruleSuggestedPriority;
  const aiP = apiResult.reviewPriority;

  if (apiResult.analysisStatus === 'SUCCEEDED') {
    if (item.localRule.matchedKeywords.length > 0 && aiP === 'LOW') {
      discrepancy = `로컬 키워드 규칙(${item.localRule.matchedKeywords.join(', ')})은 검토 필요로 감지했으나, AI 문맥 분석은 인용·비판 등으로 보아 '낮은 우선순위'로 판단했습니다. 직접 확인을 권장합니다.`;
    } else if (localP === 'LOW' && (aiP === 'HIGH' || aiP === 'MEDIUM')) {
      discrepancy =
        '로컬 키워드 규칙에서는 감지되지 않았으나, AI 문맥 분석에서 표적 조롱·부정적 뉘앙스 신호를 포착했습니다.';
    }
  }

  // 개인정보 후보가 로컬에서 발견됐다면 AI가 놓치더라도 누락시키지 않음
  const mergedCategories = Array.from(
    new Set([
      ...apiResult.categories,
      ...(item.localRule.piiCandidates.length > 0 ? ['개인정보 노출 후보'] : []),
    ])
  );

  const finalPriority =
    apiResult.analysisStatus === 'SUCCEEDED' &&
    item.localRule.piiCandidates.length > 0 &&
    apiResult.reviewPriority !== 'HIGH'
      ? 'HIGH'
      : apiResult.reviewPriority;

  return {
    ...item,
    analysisStatus: apiResult.analysisStatus,
    reviewPriority: finalPriority,
    categories: mergedCategories,
    reason: apiResult.reason,
    evidence: apiResult.evidence,
    analysisScope: apiResult.analysisScope,
    policyVersion: apiResult.policyVersion,
    ruleAiDiscrepancy: discrepancy,
    statusDetail: apiResult.statusDetail ?? null,
    tasteTags: apiResult.tasteTags ?? item.tasteTags,
    tasteReason: apiResult.tasteReason ?? item.tasteReason,
    // 우선 검토 / 검토 권장 항목은 기본 정리 대상으로 선택해 진행률 추적을 돕습니다
    selectedForCleanup:
      item.selectedForCleanup ||
      finalPriority === 'HIGH' ||
      finalPriority === 'MEDIUM',
  };
}

export async function analyzeBatch(params: {
  items: ActivityItem[];
  mode: AnalysisMode;
  signal: AbortSignal;
  simulateFailure?: boolean;
}): Promise<AnalyzeApiResponse> {
  const { items, mode, signal, simulateFailure } = params;

  if (signal.aborted) {
    throw new DOMException('사용자가 분석을 중단했습니다.', 'AbortError');
  }

  if (mode === 'LOCAL_ONLY') {
    await delay(140, signal);
    return {
      policyVersion: CURRENT_POLICY_VERSION,
      results: items.map(evaluateLocalOnly),
    };
  }

  if (mode === 'BACKEND_API') {
    const payload = buildMinimalAnalyzePayload(items);
    const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
    let demoToken = '';
    if (apiBase) {
      if (!demoAccessCode) {
        demoAccessCode = window.prompt('Re:Clean team access code (NOT Gemini API key):')?.trim() ?? '';
      }
      demoToken = demoAccessCode;
      if (!demoToken) throw new Error('A team access code is required.');
    }
    const res = await fetch(`${apiBase}/api/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(demoToken ? { 'X-Demo-Token': demoToken } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) {
      if (res.status === 401) demoAccessCode = '';
      throw new Error(`분석 서버 응답 오류 (HTTP ${res.status})`);
    }
    return (await res.json()) as AnalyzeApiResponse;
  }

  // PROTOTYPE_AI: 묶음당 현실적인 처리 지연 시뮬레이션 (320~620ms)
  const delayMs = Math.min(620, 260 + items.length * 28);
  await delay(delayMs, signal);

  if (simulateFailure) {
    throw new Error('외부 AI 호출 일시 제한(429 Rate Limit 시뮬레이션) — 이 묶음만 재시도할 수 있습니다.');
  }

  return {
    policyVersion: CURRENT_POLICY_VERSION,
    results: items.map(simulateContextualEvaluation),
  };
}

/**
 * 선택적 좋아요 콘텐츠 메타데이터 분석 (기획서 5-2절)
 * 사용자가 명시적으로 선택한 항목에 한해 실행하며,
 * 접근 불가 시 UNAVAILABLE(분석 불가)로 기록하고 안전 판정에 포함하지 않습니다.
 */
export async function analyzeOptionalLikeItem(item: ActivityItem): Promise<ActivityItem> {
  await new Promise((r) => setTimeout(r, 420));
  const preview = item.likeMetadataPreview;

  if (!preview || !preview.accessible) {
    return {
      ...item,
      analysisStatus: 'UNAVAILABLE',
      reviewPriority: null,
      categories: ['콘텐츠 접근 불가'],
      reason:
        preview?.note ||
        '삭제·비공개·플랫폼 접근 제한으로 메타데이터를 확보하지 못했습니다. 안전 판정이나 분석 성공에 포함되지 않습니다.',
      evidence: [],
      analysisScope: '메타데이터 확보 실패 (분석 불가)',
      statusDetail: '원본 페이지에 직접 이동해 확인하거나 정리 여부를 판단해 주세요.',
    };
  }

  const isControversialTitle = /(논란|충격|욕먹는)/.test(preview.title || item.content);
  return {
    ...item,
    analysisStatus: 'SUCCEEDED',
    reviewPriority: isControversialTitle ? 'MEDIUM' : 'LOW',
    categories: isControversialTitle ? ['제목 확인 권장'] : ['메타데이터 특이사항 적음'],
    reason:
      preview.note ||
      '확보된 공개 메타데이터 기준 요약입니다. 영상·이미지 전체 내용이나 좋아요를 누른 의도는 분석하지 않습니다.',
    evidence: isControversialTitle ? ['논란', '충격 단독'] : [],
    analysisScope: preview.scopeLabel || '제목 기준 (영상·이미지 전체 내용 미포함)',
  };
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('사용자가 분석을 중단했습니다.', 'AbortError'));
    };

    if (signal.aborted) {
      onAbort();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}
