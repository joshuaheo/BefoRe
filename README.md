# 🫧 Re:Clean | 나의 기록, 새로운 시작

> 과거의 SNS 활동을 돌아보고, 나답게 정리하다.

**해달 해커톤 6조**

## 📌 프로젝트 소개

Re:Clean은 인스타그램과 유튜브에 남긴 과거 활동 기록을 AI로 분석하고, 사용자가 다시 확인하거나 정리할 필요가 있는 기록을 선별해 주는 서비스입니다.

SNS에 무심코 남긴 댓글과 좋아요 기록을 직접 하나씩 확인해야 하는 불편함을 해결하고, 개인정보 노출이나 과거의 부적절한 표현, 후회할 만한 활동을 효율적으로 검토할 수 있도록 돕습니다.

🔗 [서비스 바로가기](https://joshuaheo.github.io/BefoRe/)

## ✨ 주요 기능

### 1. SNS 활동 기록 불러오기

- Instagram 및 YouTube 내보내기 파일 지원
- ZIP, JSON, CSV, HTML 파일 파싱
- 플랫폼별 데이터 형식 정규화
- 원본 게시물 링크 및 활동 기록 추출

### 2. AI 기반 댓글 분석

- 정규표현식 및 키워드 기반 검사
- Gemini를 활용한 댓글 문맥 분석
- 정치, 욕설, 음담패설, 차별, 선정성 분류
- 개인정보 노출 및 흑역사 후보 탐지
- 검토 우선순위, 판단 이유, 원문 근거 제공

### 3. AI 기반 좋아요 분석

- 캡션·제목·해시태그 기반 고속 묶음 분석
- Open Graph 및 YouTube oEmbed 기반 공개 메타데이터 수집
- 게시물 썸네일을 활용한 멀티모달 AI 분석
- 접근 불가 및 판단 보류 상태 구분

### 4. 활동 기록 정리 대시보드

- 검토 우선순위별 활동 기록 분류
- 플랫폼, 기간, 분석 상태별 필터링
- 흑역사 후보 별도 조회
- 원본 게시물 이동 및 정리 상태 관리
- 분석 진행률 및 정리 현황 시각화

### 5. 개인정보 보호 및 로컬 AI

- 브라우저 내부에서 원본 파일 파싱
- 외부 댓글 분석 요청 전 개인정보 후보 마스킹
- 분석에 필요한 데이터만 서버로 전송
- Ollama 기반 로컬 AI 실행 지원
- 세션 초기화를 통한 활동 기록 및 분석 결과 제거

## 🛠 Tech Stack

| 구분 | 기술 |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Java 21, Spring Boot, Gradle |
| AI | Google Gemini 3.5 Flash-Lite, Ollama, Qwen |
| Data Processing | JSZip, JSON, CSV, HTML, Regex |
| Data Fetching | Java HttpClient, Open Graph, YouTube oEmbed |
| Deployment | Docker, Render, GitHub Pages |
| CI/CD | GitHub Actions |
| Test | JUnit, Node.js |
| Collaboration | Git, GitHub |

## ⚙️ 핵심 기술

### 데이터 파싱 및 정규화

플랫폼마다 다른 SNS 내보내기 파일을 공통 데이터 구조로 변환합니다. 다양한 파일 형식과 인코딩 문제를 처리하여 일관된 분석 환경을 제공합니다.

### 하이브리드 문맥 분석

규칙 기반 키워드 검사와 LLM 문맥 분석을 결합합니다. 단순한 키워드 일치뿐만 아니라 인용, 비판, 농담 등 표현의 문맥을 고려하도록 설계했습니다.

### 멀티모달 AI 분석

좋아요를 누른 게시물의 공개 캡션, 해시태그 및 썸네일을 확보하고, 텍스트와 이미지 데이터를 Gemini에 전달하여 검토 우선순위를 분류합니다.

### 배치 처리 및 응답 검증

여러 활동 기록을 묶음 단위로 분석하여 API 호출을 효율화합니다. AI 응답의 JSON 구조, ID, 결과 개수 및 인용 근거를 검증합니다.

### 개인정보 보호 중심 설계

원본 파일은 브라우저에서 처리하며, 댓글 분석 시 개인정보 후보를 마스킹합니다. 별도의 데이터베이스에 사용자 활동 기록을 영구 저장하지 않습니다.

## 🏗 시스템 아키텍처

    Instagram / YouTube Export
                │
                ▼
      React + TypeScript
       ├─ 파일 파싱 및 정규화
       ├─ 개인정보 마스킹
       └─ 로컬 규칙 검사
                │
             REST API
                │
                ▼
          Spring Boot
       ├─ 분석 요청 관리
       ├─ 메타데이터 수집
       └─ AI 응답 검증
                │
        ┌───────┴───────┐
        ▼               ▼
     Gemini API       Ollama
     Cloud AI        Local AI

## 🔍 분석 기준

| 검토 우선순위 | 설명 |
|---|---|
| HIGH | 명확한 검토 근거가 있어 우선 확인이 필요한 기록 |
| MEDIUM | 문맥 및 표현을 다시 확인할 필요가 있는 기록 |
| LOW | 확보된 정보에서 강한 검토 신호가 발견되지 않은 기록 |
| UNDETERMINED | 정보 또는 문맥 부족으로 판단하기 어려운 기록 |
| UNAVAILABLE | 분석에 필요한 콘텐츠에 접근할 수 없는 기록 |

주요 검토 대상은 정치, 욕설, 음담패설, 차별, 선정성이며, 댓글의 경우 개인정보 노출 및 흑역사 후보도 추가로 분석합니다.

분석 결과는 콘텐츠의 절대적인 유해성 판정이 아닌, 사용자의 직접 검토를 돕기 위한 참고 정보입니다.

## 🚀 로컬 실행 방법

### 사전 요구사항

- Java 21
- Node.js 22 권장
- Gemini API Key

### 프로젝트 다운로드

```bash
git clone https://github.com/joshuaheo/BefoRe.git
cd BefoRe
```

### Backend

프로젝트 루트에서 PowerShell을 실행합니다.

```powershell
cd backend

$secure = Read-Host "Gemini API Key" -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', $secure).Password

$env:AI_PROVIDER = "gemini"

.\gradlew.bat bootRun
```

### Frontend

새로운 터미널에서 실행합니다.

```bash
cd frontend
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`에 접속합니다.

## 📡 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/analyze | 댓글 묶음 분석 |
| POST | /api/analyze/like | 좋아요 개별 분석 |
| POST | /api/analyze/like/batch | 좋아요 묶음 분석 |

## 📂 프로젝트 구조

```text
BefoRe/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   └── tests/
├── backend/
│   ├── src/
│   │   ├── main/
│   │   │   └── java/com/reclean/
│   │   │       ├── config/
│   │   │       ├── controller/
│   │   │       ├── dto/
│   │   │       └── service/
│   │   └── test/
│   ├── Dockerfile
│   └── build.gradle
└── .github/workflows/
```

## 📋 한계 및 향후 개선 방향

- AI API 호출 한도 및 대량 분석 안정성 개선
- 외부 게시물 메타데이터 수집 성공률 개선
- 영상 전체 및 음성 분석 지원
- 분석 정확도 평가 및 오탐 감소

현재 Re:Clean은 SNS 활동을 자동으로 삭제하지 않습니다. 분석 결과와 원본 링크를 제공하며, 최종 정리 여부는 사용자가 직접 결정합니다.

## 💚 Our Goal

과거의 기록을 무조건 지우는 것이 아니라, 다시 돌아보고 스스로 정리할 수 있도록 돕는 것.

**Re:Clean, 나의 기록에서 시작하는 새로운 출발.**
