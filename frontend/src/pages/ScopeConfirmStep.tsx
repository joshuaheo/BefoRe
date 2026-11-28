import { useMemo, useState } from 'react';
import { ShieldCheck, LockKeyhole } from 'lucide-react';
import type { ActivityItem, AnalysisMode, Platform, SessionMetrics } from '../types/activity';
import { buildMinimalAnalyzePayload } from '../services/analyzerService';
interface ScopeConfirmStepProps {
  items:ActivityItem[]; metrics:SessionMetrics; parseWarnings:string[]; onBackToUpload:()=>void;
  onStartAnalysis:(options:{selectedCommentIds:string[];mode:AnalysisMode;simulateOneBatchFailure:boolean;demoToken?:string})=>void;
  onStartLikeAnalysis?:(likeIds:string[])=>void;
  onSkipToDashboard:()=>void;
}
export function ScopeConfirmStep({items,metrics,parseWarnings,onBackToUpload,onStartAnalysis,onStartLikeAnalysis,onSkipToDashboard}:ScopeConfirmStepProps) {
  const [platforms,setPlatforms]=useState<Record<Platform,boolean>>({YOUTUBE:true,INSTAGRAM:true});
  const [mode,setMode]=useState<AnalysisMode>(metrics.isDemoData?'PROTOTYPE_AI':'LOCAL_ONLY');
  const [simulateFailure,setSimulateFailure]=useState(false);
  const [consent,setConsent]=useState(false);
  const [demoToken,setDemoToken]=useState('');
  const comments=useMemo(()=>items.filter(i=>i.type==='COMMENT'),[items]);
  const targets=comments.filter(i=>platforms[i.platform]);
  const pii=targets.filter(i=>i.localRule.piiCandidates.length>0);
  return <div className="page-shell scope-page"><button className="text-button" onClick={onBackToUpload}>파일 선택으로 돌아가기</button>
    <div className="page-heading"><span className="eyebrow">검토 준비</span><h1>살펴볼 기록을 골라주세요.</h1><p className="muted">분석 범위와 개인정보 가림 결과를 확인한 후 시작할 수 있어요.</p></div>
    {!!parseWarnings.length&&<div className="notice notice-warning" role="alert">{parseWarnings.map((warning,index)=><p key={index}>{warning}</p>)}</div>}<div className="summary-grid"><div className="summary-card"><span>불러온 댓글</span><strong>{comments.length}<small>건</small></strong></div><div className="summary-card"><span>좋아요 목록</span><strong>{items.length-comments.length}<small>건</small></strong></div><div className="summary-card"><span>선택 범위의 개인정보 후보</span><strong>{pii.length}<small>건</small></strong></div></div>
    <div className="scope-grid"><div className="stack"><section className="panel"><h2>어느 플랫폼을 확인할까요?</h2><p className="muted">선택하지 않은 댓글도 목록에서 볼 수 있습니다.</p>
      <div className="platform-grid">{(['INSTAGRAM','YOUTUBE'] as const).map(platform=><label className={`choice-card ${platforms[platform]?'is-selected':''}`} key={platform}><input type="checkbox" checked={platforms[platform]} onChange={()=>{setPlatforms(p=>({...p,[platform]:!p[platform]}));setConsent(false);}}/><span><strong>{platform==='YOUTUBE'?'YouTube':'Instagram'}</strong><small>{comments.filter(i=>i.platform===platform).length}건의 댓글</small></span></label>)}</div></section>
      <section className="panel"><div className="section-heading"><h2>개인정보 가림 미리보기</h2><LockKeyhole size={20}/></div><p className="muted">전화번호·이메일 등은 브라우저에서 먼저 가립니다. 모든 개인정보를 찾아내는 것은 아니므로 직접 확인해 주세요.</p>
        {pii.length?pii.slice(0,3).map(item=><article className="mask-preview" key={item.id}><div><span className="field-label">원문 · 브라우저 내부</span><p>{item.content}</p></div><div className="masked-text"><span className="field-label">가림 처리한 텍스트</span><p>{item.localRule.maskedText}</p></div></article>):<p className="notice">선택된 댓글에서 개인정보 패턴이 감지되지 않았습니다. 개인정보가 없음을 보장하지는 않습니다.</p>}
        {pii.length>3&&<p className="muted">개인정보 후보가 있는 {pii.length}건 중 3건을 표시합니다.</p>}
        <details className="technical-details"><summary>API 요청 JSON 예시 보기</summary><p className="muted">실제 AI 분석을 선택하면 ID와 가림 처리한 텍스트를 전송합니다. URL·계정명·작성 시각은 제외합니다. 최대 3건을 표시합니다.</p><pre>{JSON.stringify(buildMinimalAnalyzePayload(targets.slice(0,3)),null,2)}</pre></details>
      </section></div><aside className="stack"><section className="panel"><h2>어떤 방식으로 살펴볼까요?</h2><div className="stack choice-list">
        <label className={`choice-card ${mode==='PROTOTYPE_AI'?'is-selected':''}`}><input type="radio" name="mode" checked={mode==='PROTOTYPE_AI'} onChange={()=>setMode('PROTOTYPE_AI')}/><span><strong>시연 분석</strong><small>샘플은 미리 작성한 JSON 결과를, 업로드한 댓글은 시연용 규칙을 사용합니다. 실제 AI 호출은 없습니다.</small></span></label>
        <label className={`choice-card ${mode==='LOCAL_ONLY'?'is-selected':''}`}><input type="radio" name="mode" checked={mode==='LOCAL_ONLY'} onChange={()=>setMode('LOCAL_ONLY')}/><span><strong>로컬 규칙 검사</strong><small>개인정보 패턴과 키워드를 검사합니다. 문맥에 따른 조롱이나 인용은 구분하지 못할 수 있습니다.</small></span></label>
        <label className={`choice-card ${mode==='BACKEND_API'?'is-selected':''}`}><input type="radio" name="mode" checked={mode==='BACKEND_API'} onChange={()=>{setMode('BACKEND_API');setConsent(false);}}/><span><strong>실제 AI 분석 <span className="badge">Gemini</span></strong><small>마스킹된 댓글을 백엔드와 Gemini로 보내 문맥을 분석합니다. 백엔드 실행과 서버의 API 키 설정이 필요합니다.</small></span></label>
      </div>{mode==='BACKEND_API'?<div className="notice notice-warning"><strong>외부 AI 전송 안내</strong><p>선택한 댓글 {targets.length}건의 ID와 마스킹된 텍스트가 백엔드와 Gemini에 전송됩니다. 원본 파일은 전송하지 않습니다. 마스킹은 완전한 익명화를 보장하지 않으며, 외부 제공사의 처리·보관 정책을 확인한 후 이용해 주세요.</p><label className="checkbox-row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>전송 범위와 세션 유지 조건을 확인했으며 실제 AI 분석에 동의합니다.</label><details className="technical-details"><summary>팀용 서버 접근 코드 입력 (선택)</summary><label className="field-label" htmlFor="demo-token">Gemini API 키가 아닌 팀 공유 접근 코드</label><input id="demo-token" className="text-input" type="password" autoComplete="off" value={demoToken} onChange={e=>setDemoToken(e.target.value)}/><p>접근 코드가 설정된 서버에서만 필요합니다. 현재 세션 메모리에서만 사용하며 세션 초기화 시 지웁니다.</p></details></div>:<div className="notice notice-success"><ShieldCheck size={20}/><p>시연 분석과 로컬 규칙 검사는 브라우저에서 처리하며, 외부로 댓글을 전송하지 않습니다.</p></div>}
      {mode==='PROTOTYPE_AI'&&<details className="technical-details"><summary>시연 옵션</summary><label className="checkbox-row"><input type="checkbox" checked={simulateFailure} onChange={e=>setSimulateFailure(e.target.checked)}/>묶음 1개 실패 후 재시도 체험</label></details>}
      {comments.length === 0 && items.length > 0 ? (
        <>
          <p className="notice notice-success" role="status">
            불러온 댓글은 0건이고, <strong>좋아요 {items.length}건</strong>이 준비되었습니다. 파일에 포함된 캡션·해시태그는 5건씩 고속 묶음 분석하고, 캡션이 없는 항목은 공개 링크·썸네일을 자동 조회합니다.
          </p>
          {onStartLikeAnalysis && (
            <button
              className="button button-primary button-full"
              onClick={() => onStartLikeAnalysis(items.filter(i => i.type === 'LIKE').map(i => i.id))}
            >
              좋아요 전체 고속 AI 분석 시작 · {items.length}건
            </button>
          )}
          <button className="button button-quiet button-full" onClick={onSkipToDashboard}>
            분석 없이 좋아요 목록만 보기
          </button>
        </>
      ) : (
        <>
          {!targets.length&&<p className="notice notice-warning" role="status">선택된 댓글이 없습니다. 플랫폼을 선택하거나 목록만 확인하세요.</p>}
          <button className="button button-primary button-full" disabled={!targets.length||(mode==='BACKEND_API'&&!consent)} onClick={()=>onStartAnalysis({selectedCommentIds:targets.map(i=>i.id),mode,demoToken:mode==='BACKEND_API'?demoToken:undefined,simulateOneBatchFailure:mode==='PROTOTYPE_AI'&&simulateFailure})}>{mode==='LOCAL_ONLY'?'로컬 검사':mode==='BACKEND_API'?'실제 AI 분석':'시연 분석'} 시작 · {targets.length}건</button>
          <button className="button button-quiet button-full" onClick={onSkipToDashboard}>분석 없이 목록만 보기</button>
        </>
      )}</section><p className="muted file-caption">{metrics.isDemoData?'합성 샘플 데이터를 사용하고 있어요.':metrics.loadedFileNames.join(', ')}<br/>좋아요는 댓글 검토 통계에 포함하지 않습니다.</p></aside></div>
  </div>;
}
