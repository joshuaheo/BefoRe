import { useMemo, useState } from 'react';
import { ShieldCheck, LockKeyhole, Cpu } from 'lucide-react';
import type { ActivityItem, AnalysisMode, SessionMetrics } from '../types/activity';
import { buildMinimalAnalyzePayload } from '../services/analyzerService';
import { LocalAiGuideModal } from '../components/LocalAiGuideModal';

interface ScopeConfirmStepProps {
  items: ActivityItem[];
  metrics: SessionMetrics;
  parseWarnings: string[];
  onBackToUpload: () => void;
  onStartAnalysis: (options: {
    selectedCommentIds: string[];
    selectedLikeIds?: string[];
    mode: AnalysisMode;
    simulateOneBatchFailure: boolean;
    demoToken?: string;
  }) => void;
  onStartLikeAnalysis?: (likeIds: string[], mode: AnalysisMode, demoToken?: string) => void;
  onSkipToDashboard: () => void;
}

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  if (uaMobile) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches;
  }
  return false;
}

export function ScopeConfirmStep({
  items,
  metrics,
  parseWarnings,
  onBackToUpload,
  onStartAnalysis,
  onStartLikeAnalysis,
  onSkipToDashboard,
}: ScopeConfirmStepProps) {
  const isMobileDevice = useMemo(() => detectMobileDevice(), []);
  const [selectedScopes, setSelectedScopes] = useState({
    instagramComments: true,
    youtubeComments: true,
    instagramLikes: true,
    youtubeLikes: true,
  });
  const [mode, setMode] = useState<AnalysisMode>(
    metrics.isDemoData ? 'PROTOTYPE_AI' : isMobileDevice ? 'BACKEND_API' : 'LOCAL_ONLY'
  );
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [consent, setConsent] = useState(false);
  const [demoToken, setDemoToken] = useState('');
  const [localAiGuideOpen, setLocalAiGuideOpen] = useState(false);
  const [localGuideAcknowledged, setLocalGuideAcknowledged] = useState(false);

  const comments = useMemo(() => items.filter((i) => i.type === 'COMMENT'), [items]);
  const allLikes = useMemo(() => items.filter((i) => i.type === 'LIKE'), [items]);

  const igCommentCount = useMemo(
    () => comments.filter((i) => i.platform === 'INSTAGRAM').length,
    [comments]
  );
  const ytCommentCount = useMemo(
    () => comments.filter((i) => i.platform === 'YOUTUBE').length,
    [comments]
  );
  const igLikeCount = useMemo(
    () => allLikes.filter((i) => i.platform === 'INSTAGRAM').length,
    [allLikes]
  );
  const ytLikeCount = useMemo(
    () => allLikes.filter((i) => i.platform === 'YOUTUBE').length,
    [allLikes]
  );

  const targets = useMemo(
    () =>
      comments.filter((i) =>
        i.platform === 'INSTAGRAM'
          ? selectedScopes.instagramComments
          : selectedScopes.youtubeComments
      ),
    [comments, selectedScopes]
  );

  const selectedLikes = useMemo(
    () =>
      allLikes.filter((i) =>
        i.platform === 'INSTAGRAM' ? selectedScopes.instagramLikes : selectedScopes.youtubeLikes
      ),
    [allLikes, selectedScopes]
  );

  const pii = useMemo(() => targets.filter((i) => i.localRule.piiCandidates.length > 0), [targets]);

  const toggleScope = (key: keyof typeof selectedScopes) => {
    setSelectedScopes((prev) => ({ ...prev, [key]: !prev[key] }));
    setConsent(false);
  };

  const modeLabel =
    mode === 'LOCAL_ONLY' ? '로컬 검사' : mode === 'BACKEND_API' ? '실제 AI 분석' : '시연 분석';
  const totalSelectedCount = targets.length + selectedLikes.length;
  const requiresConsent = mode === 'BACKEND_API' && !consent;
  const requiresLocalGuide = mode === 'LOCAL_ONLY' && !localGuideAcknowledged;
  const startBlocked = totalSelectedCount === 0 || requiresConsent || requiresLocalGuide;

  const primaryButtonLabel =
    targets.length > 0 && selectedLikes.length > 0
      ? `${modeLabel} 시작 · 댓글 ${targets.length} + 좋아요 ${selectedLikes.length}건`
      : selectedLikes.length > 0
        ? `좋아요 ${modeLabel} 시작 · ${selectedLikes.length}건`
        : `${modeLabel} 시작 · ${targets.length}건`;

  const handlePrimaryStart = () => {
    const token = mode === 'BACKEND_API' ? demoToken : undefined;
    if (targets.length === 0 && selectedLikes.length > 0 && onStartLikeAnalysis) {
      onStartLikeAnalysis(
        selectedLikes.map((i) => i.id),
        mode,
        token
      );
      return;
    }
    onStartAnalysis({
      selectedCommentIds: targets.map((i) => i.id),
      selectedLikeIds: selectedLikes.map((i) => i.id),
      mode,
      demoToken: token,
      simulateOneBatchFailure: mode === 'PROTOTYPE_AI' && simulateFailure,
    });
  };

  return (
    <div className="page-shell scope-page">
      <button className="text-button" onClick={onBackToUpload}>
        파일 선택으로 돌아가기
      </button>
      <div className="page-heading">
        <span className="eyebrow">검토 준비</span>
        <h1>살펴볼 기록을 골라주세요.</h1>
        <p className="muted">분석 범위와 개인정보 가림 결과를 확인한 후 시작할 수 있어요.</p>
      </div>

      {!!parseWarnings.length && (
        <div className="notice notice-warning" role="alert">
          {parseWarnings.map((warning, index) => (
            <p key={index}>{warning}</p>
          ))}
        </div>
      )}

      <div className="summary-grid">
        <div className="summary-card">
          <span>불러온 댓글</span>
          <strong>
            {comments.length}
            <small>건</small>
          </strong>
        </div>
        <div className="summary-card">
          <span>좋아요 목록</span>
          <strong>
            {allLikes.length}
            <small>건</small>
          </strong>
        </div>
        <div className="summary-card">
          <span>선택 범위의 개인정보 후보</span>
          <strong>
            {pii.length}
            <small>건</small>
          </strong>
        </div>
      </div>

      <div className="scope-grid">
        <div className="stack">
          <section className="panel">
            <h2>어느 플랫폼을 확인할까요?</h2>
            <p className="muted">
              댓글과 좋아요를 플랫폼별로 선택할 수 있습니다. 선택하지 않은 항목도 목록에서 볼 수 있습니다.
            </p>
            <div className="platform-grid">
              <label className={`choice-card ${selectedScopes.instagramComments ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.instagramComments}
                  onChange={() => toggleScope('instagramComments')}
                />
                <span>
                  <strong>Instagram 댓글</strong>
                  <small>{igCommentCount}건의 댓글</small>
                </span>
              </label>

              <label className={`choice-card ${selectedScopes.youtubeComments ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.youtubeComments}
                  onChange={() => toggleScope('youtubeComments')}
                />
                <span>
                  <strong>YouTube 댓글</strong>
                  <small>{ytCommentCount}건의 댓글</small>
                </span>
              </label>

              <label className={`choice-card ${selectedScopes.instagramLikes ? 'is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selectedScopes.instagramLikes}
                  onChange={() => toggleScope('instagramLikes')}
                />
                <span>
                  <strong>Instagram 좋아요</strong>
                  <small>{igLikeCount}건의 좋아요</small>
                </span>
              </label>

              {ytLikeCount > 0 && (
                <label className={`choice-card ${selectedScopes.youtubeLikes ? 'is-selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={selectedScopes.youtubeLikes}
                    onChange={() => toggleScope('youtubeLikes')}
                  />
                  <span>
                    <strong>YouTube 좋아요</strong>
                    <small>{ytLikeCount}건의 좋아요</small>
                  </span>
                </label>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="section-heading">
              <h2>개인정보 가림 미리보기</h2>
              <LockKeyhole size={20} />
            </div>
            <p className="muted">
              전화번호·이메일 등은 브라우저에서 먼저 가립니다. 모든 개인정보를 찾아내는 것은 아니므로 직접 확인해 주세요.
            </p>
            {pii.length ? (
              pii.slice(0, 3).map((item) => (
                <article className="mask-preview" key={item.id}>
                  <div>
                    <span className="field-label">원문 · 브라우저 내부</span>
                    <p>{item.content}</p>
                  </div>
                  <div className="masked-text">
                    <span className="field-label">가림 처리한 텍스트</span>
                    <p>{item.localRule.maskedText}</p>
                  </div>
                </article>
              ))
            ) : (
              <p className="notice">
                선택된 댓글에서 개인정보 패턴이 감지되지 않았습니다. 개인정보가 없음을 보장하지는 않습니다.
              </p>
            )}
            {pii.length > 3 && (
              <p className="muted">개인정보 후보가 있는 {pii.length}건 중 3건을 표시합니다.</p>
            )}
            <details className="technical-details">
              <summary>API 요청 JSON 예시 보기</summary>
              <p className="muted">
                실제 AI 분석을 선택하면 ID와 가림 처리한 텍스트를 전송합니다. URL·계정명·작성 시각은 제외합니다. 최대 3건을 표시합니다.
              </p>
              <pre>{JSON.stringify(buildMinimalAnalyzePayload(targets.slice(0, 3)), null, 2)}</pre>
            </details>
          </section>
        </div>

        <aside className="stack">
          <section className="panel">
            <h2>어떤 방식으로 살펴볼까요?</h2>
            <p className="muted">선택한 댓글과 좋아요 항목에 아래 방식을 적용합니다.</p>
            <div className="stack choice-list">
              <label className={`choice-card ${mode === 'PROTOTYPE_AI' ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'PROTOTYPE_AI'}
                  onChange={() => setMode('PROTOTYPE_AI')}
                />
                <span>
                  <strong>시연 분석</strong>
                  <small>
                    샘플은 미리 작성한 JSON 결과를, 업로드한 댓글·좋아요는 시연용 규칙을 사용합니다. 실제 AI 호출은 없습니다.
                  </small>
                </span>
              </label>

              <label
                className={`choice-card ${
                  isMobileDevice ? 'is-disabled' : mode === 'LOCAL_ONLY' ? 'is-selected' : ''
                }`}
                onClick={() => {
                  if (isMobileDevice) return;
                  setMode('LOCAL_ONLY');
                  if (!localGuideAcknowledged) setLocalAiGuideOpen(true);
                }}
              >
                <input
                  type="radio"
                  name="mode"
                  disabled={isMobileDevice}
                  checked={!isMobileDevice && mode === 'LOCAL_ONLY'}
                  onChange={() => {
                    if (isMobileDevice) return;
                    setMode('LOCAL_ONLY');
                    if (!localGuideAcknowledged) setLocalAiGuideOpen(true);
                  }}
                />
                <span>
                  <strong>
                    로컬 규칙 검사 {isMobileDevice && <span className="badge">PC 전용</span>}
                  </strong>
                  <small>
                    {isMobileDevice
                      ? '모바일에서는 Ollama 설치 및 로컬 실행이 지원되지 않습니다. PC 환경에서 이용하거나 ‘실제 AI 분석 (Gemini)’을 선택해 주세요.'
                      : '브라우저에서 댓글·좋아요 텍스트의 개인정보 패턴과 키워드를 검사합니다. 문맥에 따른 조롱이나 인용은 구분하지 못할 수 있습니다.'}
                  </small>
                </span>
              </label>

              <label className={`choice-card ${mode === 'BACKEND_API' ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'BACKEND_API'}
                  onChange={() => {
                    setMode('BACKEND_API');
                    setConsent(false);
                  }}
                />
                <span>
                  <strong>
                    실제 AI 분석 <span className="badge">Gemini</span>
                  </strong>
                  <small>
                    웹에 연결된 Gemini API로 선택한 댓글과 좋아요(캡션·해시태그·공개 게시물)를 분석합니다.
                  </small>
                </span>
              </label>
            </div>

            {mode === 'BACKEND_API' ? (
              <div className="notice notice-warning">
                <strong>외부 AI 전송 안내</strong>
                <p>
                  선택한 댓글 {targets.length}건
                  {selectedLikes.length > 0 ? `과 좋아요 ${selectedLikes.length}건` : ''}의 분석 대상
                  텍스트가 백엔드와 Gemini API로 전송됩니다. 원본 파일은 전송하지 않습니다. 마스킹은
                  완전한 익명화를 보장하지 않으며, 외부 제공사의 처리·보관 정책을 확인한 후 이용해
                  주세요.
                </p>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  전송 범위와 세션 유지 조건을 확인했으며 실제 AI 분석에 동의합니다.
                </label>
                <details className="technical-details">
                  <summary>팀용 서버 접근 코드 입력 (선택)</summary>
                  <label className="field-label" htmlFor="demo-token">
                    Gemini API 키가 아닌 팀 공유 접근 코드
                  </label>
                  <input
                    id="demo-token"
                    className="text-input"
                    type="password"
                    autoComplete="off"
                    value={demoToken}
                    onChange={(e) => setDemoToken(e.target.value)}
                  />
                  <p>접근 코드가 설정된 서버에서만 필요합니다. 현재 세션 메모리에서만 사용하며 세션 초기화 시 지웁니다.</p>
                </details>
              </div>
            ) : mode === 'LOCAL_ONLY' ? (
              <div
                className={`notice ${localGuideAcknowledged ? 'notice-success' : 'notice-warning'}`}
                style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}
              >
                <ShieldCheck size={20} style={{ flexShrink: 0, marginTop: 3 }} />
                <div>
                  <p>
                    {localGuideAcknowledged
                      ? '로컬 AI(Ollama·Java 21) 설치·사용 가이드를 확인했습니다. 브라우저 로컬 검사를 시작할 수 있습니다.'
                      : '로컬 모드로 진행하려면 먼저 로컬 AI(Ollama·Java 21) 설치 및 사용 방법을 읽고 확인해야 합니다.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setLocalAiGuideOpen(true)}
                    className="text-button"
                    style={{ marginTop: 8, fontSize: 13, fontWeight: 700 }}
                  >
                    <Cpu size={14} />
                    {localGuideAcknowledged
                      ? '로컬 AI(Ollama·Java 21) 가이드 다시 보기'
                      : '로컬 AI(Ollama·Java 21) 설치·사용 가이드 열기 (필수)'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="notice notice-success">
                <ShieldCheck size={20} />
                <p>시연 분석은 브라우저에서 처리하며, 외부로 댓글이나 좋아요를 전송하지 않습니다.</p>
              </div>
            )}

            {mode === 'PROTOTYPE_AI' && (
              <details className="technical-details">
                <summary>시연 옵션</summary>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                  />
                  묶음 1개 실패 후 재시도 체험
                </label>
              </details>
            )}

            {totalSelectedCount === 0 && (
              <p className="notice notice-warning" role="status">
                선택된 댓글이나 좋아요가 없습니다. 플랫폼 항목을 선택하거나 목록만 확인하세요.
              </p>
            )}

            <button
              type="button"
              className="button button-primary button-full"
              disabled={startBlocked}
              onClick={handlePrimaryStart}
            >
              {primaryButtonLabel}
            </button>

            {targets.length > 0 && selectedLikes.length > 0 && onStartLikeAnalysis && (
              <button
                type="button"
                className="button button-secondary button-full"
                disabled={requiresConsent || requiresLocalGuide}
                onClick={() =>
                  onStartLikeAnalysis(
                    selectedLikes.map((i) => i.id),
                    mode,
                    mode === 'BACKEND_API' ? demoToken : undefined
                  )
                }
              >
                좋아요만 {modeLabel} 시작 · {selectedLikes.length}건
              </button>
            )}

            <button
              type="button"
              className="button button-quiet button-full"
              onClick={onSkipToDashboard}
            >
              분석 없이 목록만 보기
            </button>
          </section>

          <p className="muted file-caption">
            {metrics.isDemoData ? '합성 샘플 데이터를 사용하고 있어요.' : metrics.loadedFileNames.join(', ')}
            <br />
            좋아요는 댓글 검토 통계에 포함하지 않습니다.
          </p>
        </aside>
      </div>

      <LocalAiGuideModal
        open={localAiGuideOpen}
        acknowledged={localGuideAcknowledged}
        onAcknowledge={() => {
          setLocalGuideAcknowledged(true);
          setLocalAiGuideOpen(false);
        }}
        onDismiss={() => setLocalAiGuideOpen(false)}
      />
    </div>
  );
}
