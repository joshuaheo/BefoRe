import { useRef, useState } from 'react';
import { FileUp, ShieldCheck, MessageSquare, ScanText, CheckCheck, Download } from 'lucide-react';
import { downloadSampleExportJson } from '../data/demoDataset';
interface LandingUploadStepProps {
  isParsing:boolean; parseWarnings:string[];
  onFilesSelected:(files:File[])=>void; onLoadDemo:(mode:'compact'|'scale')=>void;
  onOpenExportGuide:()=>void; onOpenTransparency:()=>void;
}
export function LandingUploadStep({isParsing,parseWarnings,onFilesSelected,onLoadDemo,onOpenExportGuide,onOpenTransparency}:LandingUploadStepProps) {
  const input=useRef<HTMLInputElement>(null);
  const [dragging,setDragging]=useState(false);
  const choose=(files:File[])=>{if(!isParsing&&files.length)onFilesSelected(files);};
  return <div className="page-shell"><section className="landing-grid">
    <div className="hero-copy"><span className="eyebrow">나의 디지털 기록, 가볍게 정리하기</span>
      <h1>그때 남긴 댓글,<br/><em>지금의 나로</em><br/>다시 살펴보세요.</h1>
      <p className="hero-description">잊고 있던 Instagram과 YouTube 활동을 모아<br/>다시 읽어볼 기록부터 차근차근 정리해요.</p>
      <div className="privacy-note"><ShieldCheck size={22}/><p>파일은 내 브라우저에서만 읽습니다.<br/>계정 연결이나 로그인 없이 시작하세요.</p></div>
      <button className="text-button" onClick={onOpenTransparency}>데이터 처리 기준 알아보기</button>
    </div>
    <div className="panel upload-panel"><div className="section-heading"><span className="eyebrow">내 활동 불러오기</span><span className="badge">브라우저에서 처리</span></div>
      <h2>어떤 기록을 살펴볼까요?</h2><p className="muted">플랫폼에서 내려받은 활동 파일을 선택하세요.</p>
      <div className={`dropzone ${dragging?'is-dragging':''}`} aria-busy={isParsing}
        onDragOver={e=>{e.preventDefault();if(!isParsing)setDragging(true);}} onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);choose(Array.from(e.dataTransfer.files));}}>
        <span className="upload-icon"><FileUp size={30}/></span><h3>{isParsing?'활동 파일을 읽고 있어요':'파일을 여기에 놓아주세요'}</h3><p className="muted">ZIP · JSON · CSV · HTML</p>
        <input ref={input} type="file" multiple accept=".zip,.json,.csv,.html,.htm" hidden disabled={isParsing} aria-label="활동 파일 선택" onChange={e=>{choose(Array.from(e.target.files??[]));e.target.value='';}}/>
        <button className="button button-primary" disabled={isParsing} onClick={()=>input.current?.click()}>{isParsing?'파일 읽는 중…':'내 활동 파일 선택'}</button>
      </div>
      {!!parseWarnings.length&&<div className="notice notice-warning" role="alert">{parseWarnings.map((w,i)=><p key={i}>{w}</p>)}</div>}
      <button className="text-button guide-button" onClick={onOpenExportGuide}>활동 파일을 내려받는 방법이 궁금한가요?</button>
      <div className="demo-block"><strong>파일 없이 먼저 둘러보기</strong><p className="muted">합성 데이터로 검토와 정리 과정을 체험해요.</p>
        <button className="button button-secondary" disabled={isParsing} onClick={()=>onLoadDemo('compact')}>샘플 26건으로 체험</button>
        <div className="demo-links"><button className="text-button" disabled={isParsing} onClick={()=>onLoadDemo('scale')}>120건 묶음 처리 체험</button><button className="text-button" onClick={downloadSampleExportJson}><Download size={15}/>샘플 JSON 받기</button></div>
      </div>
    </div></section>
    <section className="journey-section"><div className="section-heading"><h2>정리는 세 단계면 충분해요.</h2><span className="muted">결정은 언제나 내가 직접</span></div><div className="journey-grid">{[
      {Icon:MessageSquare,title:'흩어진 활동을 한곳에',text:'댓글과 좋아요를 불러와 오래된 기록을 살펴봐요.'},
      {Icon:ScanText,title:'다시 읽어볼 기록 찾기',text:'개인정보 후보와 검토할 표현을 확인해요. 시연 분석은 실제 AI를 호출하지 않아요.'},
      {Icon:CheckCheck,title:'내가 결정하고 정리하기',text:'원본 플랫폼에서 직접 처리하고 완료한 기록을 체크해요.'},
    ].map(({Icon,title,text})=><article className="journey-card" key={title}><Icon size={24}/><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <div className="session-note"><ShieldCheck size={20}/><p>결과와 정리 상태는 현재 세션에서만 유지됩니다. 새로고침하거나 탭을 닫으면 사라집니다.</p></div>
  </div>;
}