/**
 * Re:Clean 공통 데이터 구조 (기획서 수정본 7-2절 기반)
 *
 * 분석 상태(analysisStatus)와 사용자 정리 상태(actionStatus)를 엄격히 분리하며,
 * 외부 AI 전송에는 최소 필드({ id, text })만 사용합니다.
 */

export type Platform = 'INSTAGRAM' | 'YOUTUBE';

export type ActivityType = 'COMMENT' | 'LIKE';

export type AnalysisStatus =
  | 'PENDING'
  | 'ANALYZING'
  | 'SUCCEEDED'
  | 'UNDETERMINED'
  | 'FAILED'
  | 'NOT_REQUESTED'
  | 'UNAVAILABLE';

export type ReviewPriority = 'HIGH' | 'MEDIUM' | 'LOW' | null;

export type ActionStatus =
  | 'UNREVIEWED'
  | 'LATER'
  | 'NO_ACTION'
  | 'USER_MARKED_DONE';

export type DataOrigin = 'UPLOADED' | 'DEMO_SYNTHETIC' | 'DEMO_LIVE_TEST';

export type PersonalTasteTag = 'EMOTIONAL' | 'FANGIRLING' | 'DATED_SLANG';

export interface PiiCandidate {
  type: 'PHONE' | 'EMAIL' | 'STUDENT_ID' | 'ACCOUNT' | 'ADDRESS_HINT';
  label: string;
  /** 로컬 화면 표시용 원문 근거 (외부 AI 요청에는 절대 포함하지 않음) */
  rawMatch: string;
  maskedToken: string;
}

export interface LocalRuleResult {
  piiCandidates: PiiCandidate[];
  matchedKeywords: string[];
  /** 외부 AI 전송 전 식별정보 후보를 가린 텍스트 */
  maskedText: string;
  /** 로컬 규칙만 기준했을 때의 추정 우선순위 */
  ruleSuggestedPriority: ReviewPriority;
  ruleSummary: string | null;
}

export interface ActivityItem {
  id: string;
  platform: Platform;
  type: ActivityType;
  /** 댓글 본문 또는 좋아요 게시물/영상 제목 */
  content: string;
  /** ISO 8601 문자열 (화면에서는 사용자 기준 시간대로 변환 표시) */
  createdAt: string;
  /** 원본 댓글 딥링크 또는 게시물·영상 URL (확보 불가 시 null) */
  originalUrl: string | null;
  /** 이동 대상 구분: 댓글 직접 이동 vs 게시물·영상 이동 */
  linkTargetType: 'COMMENT' | 'POST_OR_VIDEO' | 'NONE';
  /** 인스타그램 등 원문 링크 부재 시 참고용 작성자/채널명 */
  targetAuthor?: string;
  /** 파싱 출처 파일명 */
  sourceFileName?: string;
  /** 시연용 합성 항목 / 실제 테스트 계정 정리 항목 / 사용자 업로드 구분 */
  dataOrigin: DataOrigin;

  /** 로컬 브라우저 규칙 검사 & 마스킹 결과 */
  localRule: LocalRuleResult;

  /** AI/규칙 분석 상태 (정리 상태와 분리) */
  analysisStatus: AnalysisStatus;
  /** 검토 우선순위 (HIGH/MEDIUM/LOW/null — 피해 확률이나 안전 보장이 아님) */
  reviewPriority: ReviewPriority;
  /** 유해 표현·개인정보 관련 분류 태그 */
  categories: string[];
  /** 표시 이유 (판단 근거) */
  reason: string | null;
  /** 하이라이트할 해당 표현 */
  evidence: string[];
  /** 분석에 사용한 정보 범위 명시 (예: 단일 댓글 텍스트 기준, 제목 기준) */
  analysisScope: string;
  /** 적용 정책 버전 */
  policyVersion: string;
  /** 로컬 규칙 결과와 AI 문맥 분석 결과가 상이해 재검토가 필요한 경우 표시 */
  ruleAiDiscrepancy?: string | null;
  /** 실패 또는 판단 보류 시 상세 사유 */
  statusDetail?: string | null;

  /**
   * 개인 취향 필터 태그 (유해 표현 검토 및 통계와 완전 분리)
   * 사용자가 취향 필터를 직접 활성화한 경우에만 별도 표시합니다.
   */
  tasteTags: PersonalTasteTag[];
  tasteReason?: string | null;

  /** 사용자 정리 상태 (AI 분석 결과를 덮어쓰지 않고 별도 관리) */
  actionStatus: ActionStatus;
  /** 원본이 삭제·비공개·접근 제한되어 사용자가 기록한 상태 */
  sourceUnavailableNote?: boolean;
  /** User-recorded source handling; deletion completion cannot be undone in this session. */
  sourceCleanupAction?: 'DELETED' | 'PRIVATE';
  /** 사용자가 원본 새 탭을 열어본 시각 (열기만으로 완료 처리하지 않음) */
  lastOpenedOriginalAt?: string | null;
  /** 정리 대상 체크 여부 (진행률 분모 계산용) */
  selectedForCleanup: boolean;

  /** 좋아요 선택적 콘텐츠 분석용(시연/확장): 접근 가능 메타데이터 시뮬레이션 */
  likeMetadataPreview?: {
    accessible: boolean;
    title?: string;
    description?: string;
    scopeLabel?: string;
    note?: string;
  };
  /** 좋아요 내보내기 파일에 포함된 캡션·제목·해시태그(브라우저 파싱 결과) */
  likeCaption?: string;
  likeSource?: 'INSTAGRAM_LIKED_POSTS';
  likeTitle?: string;
  likeHashtags?: string[];
  /** 백엔드 선택적 좋아요 분석으로 확보된 공개 메타데이터 요약 */
  likeAnalysisMeta?: {
    visibleThumbnailDetails?: string | null;
    inferredContext?: string | null;
    fetchedTitle?: string | null;
    fetchedDescription?: string | null;
    thumbnailAnalyzed?: boolean;
    linkAccessible?: boolean;
  };
}

/**
 * POST /api/analyze 요청 계약 (기획서 7-2절)
 * 원본 URL, 계정명, 작성 시각, 로컬 개인정보 원문 근거를 제외하고
 * 마스킹된 텍스트와 ID만 전달합니다.
 */
export interface AnalyzeApiRequest {
  policyVersion: string;
  items: Array<{
    id: string;
    text: string;
  }>;
}

export interface AnalyzeApiItemResponse {
  id: string;
  analysisStatus: 'SUCCEEDED' | 'UNDETERMINED' | 'FAILED';
  reviewPriority: ReviewPriority;
  categories: string[];
  reason: string | null;
  evidence: string[];
  analysisScope: string;
  policyVersion: string;
  tasteTags?: PersonalTasteTag[];
  tasteReason?: string | null;
  statusDetail?: string | null;
}

export interface AnalyzeApiResponse {
  policyVersion: string;
  results: AnalyzeApiItemResponse[];
}

export interface LikeAnalyzeApiRequest {
  policyVersion: string;
  id: string;
  platform: Platform;
  originalUrl: string | null;
  caption?: string;
  title?: string;
  hashtags?: string[];
  targetAuthor?: string;
}

export interface LikeAnalyzeApiResponse {
  id: string;
  analysisStatus: 'SUCCEEDED' | 'UNDETERMINED' | 'UNAVAILABLE' | 'FAILED';
  reviewPriority: ReviewPriority;
  categories: string[];
  reason: string | null;
  evidence: string[];
  analysisScope: string;
  policyVersion: string;
  statusDetail?: string | null;
  fetchedTitle?: string | null;
  fetchedDescription?: string | null;
  thumbnailAnalyzed: boolean;
  linkAccessible: boolean;
}

export type AnalysisMode = 'PROTOTYPE_AI' | 'LOCAL_ONLY' | 'BACKEND_API';

export interface BatchProgress {
  batchIndex: number;
  itemIds: string[];
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  errorMessage?: string;
  durationMs?: number;
}

export interface SessionMetrics {
  parseDurationMs: number;
  firstResultDurationMs: number | null;
  totalAnalysisDurationMs: number | null;
  loadedFileNames: string[];
  isDemoData: boolean;
}

export type AppStep = 'UPLOAD' | 'SCOPE' | 'DASHBOARD';
