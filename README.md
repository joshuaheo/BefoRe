# 🫧 Re:Clean

**해달 해커톤 6조**

[서비스 바로가기](https://joshuaheo.github.io/BefoRe/)

## 📌 프로젝트 소개

Re:Clean은 인스타그램과 유튜브에 남긴 과거 SNS 활동 기록을 분석하고, 사용자가 다시 확인하거나 정리할 필요가 있는 기록을 선별해 주는 서비스입니다.

과거에 작성한 댓글과 좋아요를 누른 게시물을 하나씩 확인해야 하는 불편함을 해결하고, 개인정보 노출이나 부적절한 표현, 후회할 만한 활동을 효율적으로 검토할 수 있도록 돕습니다.

AI가 기록의 삭제 여부를 결정하는 것이 아니라, 분석 결과와 판단 근거를 제공하여 사용자의 직접적인 판단을 지원합니다.

## ✨ 주요 기능

### 1. SNS 활동 기록 불러오기

- Instagram 및 YouTube 활동 기록 파싱
- ZIP, JSON, CSV, HTML 파일 지원
- 플랫폼별 데이터 형식 정규화
- 한글 인코딩 오류 보정
- 분석할 플랫폼 및 활동 범위 선택

### 2. AI 기반 댓글 분석

- 정규표현식 및 키워드 기반 검사
- LLM을 활용한 댓글 문맥 분석
- 정치, 욕설, 음담패설, 차별, 선정성 중심 분류
- 개인정보 노출 및 흑역사 후보 탐지
- 검토 우선순위, 판단 이유 및 원문 근거 제공

### 3. AI 기반 좋아요 분석

- 내보내기 파일의 캡션·제목·해시태그 기반 고속 묶음 분석
- Open Graph 및 YouTube oEmbed 기반 공개 메타데이터 수집
- 썸네일 확보 시 텍스트와 이미지 기반 멀티모달 분석
- 콘텐츠 접근 불가 및 판단 보류 상태 구분

### 4. 활동 기록 정리 대시보드

- 검토 우선순위별 활동 기록 분류
- 플랫폼, 기간, 분석 상태별 필터링
- 흑역사 후보 별도 조회
- 원본 게시물 및 영상 이동
- 분석 진행률 및 정리 상태 관리
- 분석 중단 및 실패 항목 재분석

### 5. 클라우드 및 로컬 분석

Gemini 클라우드 분석, 내 PC에서 실행하는 로컬 분석, 샘플을 이용한 시연 분석을 지원합니다.

**사용 흐름**　내보내기 파일 불러오기 → 플랫폼·활동 범위와 분석 모드 선택 → 판단 근거 확인 → 원본에서 직접 정리

## 🛠 Tech Stack

| 구분 | 기술 |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Java 21, Spring Boot, Gradle |
| Cloud AI | Google Gemini 3.5 Flash-Lite |
| Local AI | Ollama, Qwen |
| Data Processing | JSZip, JSON, CSV, HTML, Regex |
| Data Fetching | Java HttpClient, Open Graph, YouTube oEmbed |
| Deployment | Docker, Render, GitHub Pages |
| CI/CD | GitHub Actions |
| Test | JUnit, Node.js |
| Collaboration | Git, GitHub |

## ⚙️ 핵심 기술

### 데이터 파싱 및 정규화

서로 다른 SNS 플랫폼의 내보내기 파일을 공통 데이터 구조인 `ActivityItem`으로 변환합니다.

브라우저에서 압축 해제, 데이터 추출, 인코딩 보정 및 정규화를 수행하여 플랫폼에 관계없이 일관된 분석과 필터링이 가능하도록 설계했습니다.

### 하이브리드 문맥 분석

정규표현식 및 키워드 기반 검사와 LLM 문맥 분석을 결합합니다.

단순한 키워드 일치뿐만 아니라 인용, 비판, 농담 등의 문맥을 고려하며, 로컬 검사와 AI 판단이 다른 경우 사용자에게 판단 차이를 제공합니다.

### 2가지 좋아요 분석 방식

| 분석 방식 | 분석 범위 |
|---|---|
| 고속 묶음 분석 | 내보내기 파일의 캡션·제목·해시태그 |
| 링크·썸네일 정밀 분석 | 공개 게시물의 제목·설명 및 확보 가능한 대표 이미지 |

고속 묶음 분석에서는 내보내기 파일에 텍스트 정보가 있는 항목을 함께 분석합니다.

백엔드 분석 시 텍스트가 부족한 항목은 개별적으로 공개 링크의 메타데이터 수집을 시도합니다. 대표 이미지를 확보하면 이를 Base64로 인코딩하여 이미지 분석을 지원하는 AI 모델에 전달합니다.

브라우저에서 Ollama에 직접 연결하는 방식은 내보내기 파일의 텍스트 정보만 활용합니다.

### 배치 처리 및 AI 응답 검증

여러 활동 기록을 묶음 단위로 처리하여 API 호출을 효율화합니다.

AI의 JSON 응답 구조, 항목 ID, 결과 개수 및 검토 우선순위를 검증하며, 원본 텍스트에 존재하지 않는 인용 근거를 제거합니다.

### 개인정보 보호 중심 설계

원본 파일을 서버에 업로드하지 않고 브라우저에서 직접 파싱합니다.

| 분석 대상 | 백엔드 전송 데이터 |
|---|---|
| 댓글 | 분석 ID, 마스킹된 댓글 텍스트, 정책 버전 |
| 좋아요 | 분석 ID, 플랫폼, 원본 URL, 캡션 또는 표시 텍스트, 제목, 해시태그, 대상 작성자명, 정책 버전 |

외부 댓글 분석에는 전화번호·이메일·학번·계좌번호 등 개인정보 후보를 가린 텍스트를 사용합니다. 좋아요 분석에서는 캡션·제목·해시태그·대상 작성자명과 원본 URL에 포함된 개인정보가 그대로 백엔드에 전달될 수 있습니다.

별도의 데이터베이스에 사용자 활동 기록을 영구 저장하지 않으며, 마스킹이 완전한 익명화를 보장하지는 않습니다.

## 🏗 시스템 아키텍처

```mermaid
flowchart TD
    A["Instagram / YouTube 활동 기록"] --> B["React + TypeScript"]
    B --> C["파일 파싱 · 데이터 정규화"]
    C --> D["개인정보 검사 · 분석 범위 선택"]

    D --> E["클라우드 AI 분석"]
    D --> F["로컬 Ollama 직접 연결"]
    D --> G["로컬 백엔드 연결"]
    D --> H["브라우저 규칙 검사"]

    E --> I["Spring Boot · Render"]
    I --> J["Gemini API"]

    G --> K["Local Spring Boot :8080"]
    K --> L["Ollama :11434"]
    F --> L

    I --> M["공개 SNS 메타데이터 수집"]
    K --> M

    J --> N["분석 결과 및 검토 대시보드"]
    L --> N
    H --> N

    N --> O["사용자 직접 확인 및 정리"]
```

## 🤖 분석 모드

| 모드 | 실행 환경 | 분석 범위 |
|---|---|---|
| 시연 분석 | 브라우저 | 샘플 및 시연용 규칙 |
| 브라우저 규칙 검사 | 브라우저 | 정규표현식·키워드 |
| 클라우드 AI | Spring Boot + Gemini | 텍스트 및 확보 가능한 썸네일 |
| 로컬 Ollama 직접 연결 | 개인 PC의 Ollama | 내보내기 파일의 텍스트 |
| 로컬 백엔드 연결 | 개인 PC의 Spring Boot + Ollama | 텍스트 및 확보 가능한 썸네일 |

현재 화면에서 로컬 분석 옵션은 PC에서만 선택할 수 있습니다. PC의 브라우저 규칙 검사는 Java나 Ollama 설치 없이 실행됩니다.

로컬 백엔드의 이미지 분석은 선택한 Ollama 모델의 이미지 입력 지원 여부에 따라 달라집니다.

## 🔍 분석 기준

주요 검토 대상은 다음과 같습니다.

- 정치
- 욕설
- 음담패설
- 차별
- 선정성

댓글은 개인정보 노출 및 흑역사 후보도 추가로 검토합니다.

### 검토 우선순위 (reviewPriority)

| 우선순위 | 설명 |
|---|---|
| HIGH | 명확한 검토 근거가 있어 우선 확인이 필요한 기록 |
| MEDIUM | 표현이나 문맥을 다시 확인할 필요가 있는 기록 |
| LOW | 확보된 정보에서 강한 검토 신호가 발견되지 않은 기록 |
| null | 검토 우선순위가 결정되지 않은 기록 |

### 분석 상태 (analysisStatus)

| 상태 | 설명 |
|---|---|
| NOT_REQUESTED | 분석을 요청하지 않은 상태 |
| PENDING | 분석 대기 중 |
| ANALYZING | 분석 진행 중 |
| SUCCEEDED | 분석 성공 |
| UNDETERMINED | 정보 또는 문맥 부족으로 판단 보류 |
| UNAVAILABLE | 분석에 필요한 콘텐츠 확보 불가 |
| FAILED | API 오류 등으로 분석 실패 |

검토 우선순위는 콘텐츠의 절대적인 유해성을 판정하는 지표가 아닙니다. LOW 역시 콘텐츠의 안전성을 보장하지 않습니다.

## 🚀 실행 방법

### 실행 방식별 요구사항

| 실행 방식 | Java 21 | Gemini API Key | Ollama |
|---|---|---|---|
| 배포된 웹 서비스의 클라우드 분석 | 불필요 | 사용자 설정 불필요 | 불필요 |
| 로컬 Gemini 백엔드 | 필요 | 필요 | 불필요 |
| Ollama 직접 연결 | 불필요 | 불필요 | 필요 |
| 로컬 Ollama 백엔드 | 필요 | 불필요 | 필요 |
| 브라우저 규칙 검사 | 불필요 | 불필요 | 불필요 |

프론트엔드를 소스코드에서 직접 실행하는 경우 Node.js가 필요합니다.

### 1. 프로젝트 다운로드

```bash
git clone https://github.com/joshuaheo/BefoRe.git
cd BefoRe
```

### 2. 프론트엔드 실행

```powershell
cd frontend
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`에 접속합니다.

### 3. Gemini 백엔드 실행

Java 21 설치 후 별도의 PowerShell 터미널에서 실행합니다.

```powershell
cd backend

$secure = Read-Host "Gemini API Key" -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', $secure).Password

$env:AI_PROVIDER = "gemini"

.\gradlew.bat bootRun
```

백엔드는 기본적으로 `http://localhost:8080`에서 실행됩니다.

팀 접근 코드가 설정된 서버에서는 검토 준비 화면에 해당 접근 코드를 입력합니다.

### 4. Ollama 직접 연결

[Ollama](https://ollama.com/download)를 설치하고 모델을 다운로드합니다.

```powershell
ollama pull qwen3.5:4b
```

Ollama를 실행한 뒤 웹 서비스의 검토 준비 화면에서 다음 항목을 선택합니다.

- 로컬 AI 분석
- 내 PC Ollama 직접 연결
- 연결 주소: `http://localhost:11434`
- 분석 모델: `qwen3.5:4b`

배포된 웹 서비스에서 직접 연결하는 경우 브라우저의 로컬 네트워크 접근 권한 및 Ollama의 Origin 허용 설정이 필요할 수 있습니다.

Windows에서는 다음과 같이 허용할 웹 서비스의 Origin을 설정할 수 있습니다.

```powershell
[System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "https://joshuaheo.github.io,http://localhost:5173", "User")
```

설정 후 Ollama를 완전히 종료하고 재실행합니다.

### 5. 로컬 Ollama 백엔드 실행

Java 21을 설치하고 Ollama를 실행합니다. 사용할 모델을 아직 받지 않았다면 PowerShell에서 다음 명령으로 준비합니다.

```powershell
ollama pull qwen3.5:4b
```

모델을 준비한 뒤 프로젝트 루트에서 별도의 PowerShell 터미널을 열어 로컬 백엔드를 실행합니다.

```powershell
cd backend

$env:AI_PROVIDER = "ollama"
$env:OLLAMA_MODEL = "qwen3.5:4b"
$env:FRONTEND_ORIGIN = "https://joshuaheo.github.io"

.\gradlew.bat bootRun
```

검토 준비 화면에서 내 PC 로컬 백엔드 연결을 선택합니다.

- 백엔드 주소: `http://localhost:8080`
- Ollama 기본 주소: `http://localhost:11434`

로컬 프론트엔드에서 연결하는 경우 `FRONTEND_ORIGIN`을 `http://localhost:5173`으로 변경합니다.

## 📡 REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/analyze | 댓글 묶음 분석 |
| POST | /api/analyze/like | 좋아요 개별 분석 |
| POST | /api/analyze/like/batch | 좋아요 묶음 분석 |

위 엔드포인트는 Spring Boot 백엔드의 API입니다. Ollama 직접 연결 모드는 로컬 Ollama API를 별도로 호출합니다.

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
│   ├── tests/
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── main/java/com/reclean/
│   │   │   ├── config/
│   │   │   ├── controller/
│   │   │   ├── dto/
│   │   │   └── service/
│   │   └── test/
│   ├── Dockerfile
│   └── build.gradle
└── .github/workflows/
```

## 🌐 Deployment

| 구성 | 배포 환경 |
|---|---|
| Frontend | GitHub Pages |
| Backend | Render |
| Backend Runtime | Docker |
| Frontend CI/CD | GitHub Actions |

Gemini API 키는 백엔드 환경변수에서 관리하며 프론트엔드에 포함하지 않습니다.

## 📋 한계 및 향후 개선 방향

- 외부 AI API 호출 한도 및 대량 분석 안정성 개선
- 외부 게시물 메타데이터 수집 성공률 개선
- 영상 전체 및 음성 분석으로 분석 범위 확장
- 분석 정확도 정량 평가 및 오탐 감소
- 개인정보 탐지 및 마스킹 정확도 개선

현재 좋아요 분석은 확보된 텍스트와 대표 이미지를 기준으로 수행하며, 영상 전체와 음성은 분석하지 않습니다.

또한 Re:Clean은 SNS 활동을 자동으로 삭제하거나 좋아요를 자동으로 취소하지 않습니다. 최종 정리 여부는 사용자가 원본을 확인한 후 직접 결정합니다.

---

**Re:Clean | 나의 기록, 새로운 시작**
