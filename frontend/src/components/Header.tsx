import { BookOpen, HelpCircle, Trash2 } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppStep } from '../types/activity';
interface HeaderProps {
  currentStep:AppStep; hasData:boolean; isAnalyzing:boolean;
  onStepNavigate:(step:AppStep)=>void; onOpenExportGuide:()=>void;
  onOpenTransparency:()=>void; onRequestClearSession:()=>void;
}
const steps:{key:AppStep;label:string}[]=[{key:'UPLOAD',label:'파일 불러오기'},{key:'SCOPE',label:'검토 준비'},{key:'DASHBOARD',label:'검토와 정리'}];
export function Header({currentStep,hasData,isAnalyzing,onStepNavigate,onOpenExportGuide,onOpenTransparency,onRequestClearSession}:HeaderProps) {
  return <header className="site-header"><a className="skip-link" href="#main-content">본문으로 이동</a><div className="header-inner">
    <button className="brand" onClick={()=>onStepNavigate(isAnalyzing?'DASHBOARD':'UPLOAD')} aria-label="Re:Clean 시작 화면"><span className="brand-mark"><BrandLogo size={44}/></span><span>Re:Clean<small>나의 기록, 새로운 시작</small></span></button>
    <nav className="step-nav" aria-label="진행 단계">{steps.map((step,index)=><button key={step.key} className={`step-link ${currentStep===step.key?'is-active':''}`} aria-current={currentStep===step.key?'step':undefined} disabled={(!hasData&&step.key!=='UPLOAD')||(isAnalyzing&&step.key!=='DASHBOARD')} onClick={()=>onStepNavigate(step.key)}><span>{index+1}</span>{step.label}</button>)}</nav>
    <div className="header-actions"><button className="icon-button" aria-label="내보내기 안내" title="내보내기 안내" onClick={onOpenExportGuide}><BookOpen size={19}/></button><button className="icon-button" aria-label="분석 기준 및 개인정보 안내" title="분석 기준 및 개인정보 안내" onClick={onOpenTransparency}><HelpCircle size={19}/></button>{hasData&&<button className="icon-button danger" aria-label="현재 세션 데이터 지우기" title="현재 세션 데이터 지우기" onClick={onRequestClearSession}><Trash2 size={19}/></button>}</div>
  </div><div className="session-strip">{isAnalyzing?'선택한 댓글을 검토하고 있어요. 완료된 결과부터 확인할 수 있습니다.':'프론트엔드 체험 버전 · 원본 파일은 브라우저에서 처리하며, 새로고침하면 결과가 초기화됩니다.'}</div></header>;
}