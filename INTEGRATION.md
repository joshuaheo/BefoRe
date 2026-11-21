# 프론트엔드·백엔드 통합본

GitHub `main`의 `600e01b`를 기준으로 로컬에서 수정한 JSON·CSS 프론트엔드를 합쳤습니다. 백엔드는 이 커밋의 코드를 유지합니다. 통합 변경은 GitHub `main` 브랜치에 반영했습니다.

## 포함된 변경

- 최신 `/api/analyze`, Gemini 클라이언트, 요청·응답 DTO, CORS·데모 접근 설정, 백엔드 자동 테스트
- 로컬에서 작성한 페이지, JSON 샘플·결과, 공통 CSS, 목록 페이지 분할, 비동기 상태 처리 보완
- 최신 프론트엔드의 `VITE_API_BASE_URL` 지원과 `vite-env.d.ts` 보존

화면에서 시연 분석·로컬 규칙 검사·실제 AI 분석을 선택할 수 있습니다. 실제 AI 분석은 외부 전송에 동의해야 시작합니다. 마스킹된 텍스트와 ID만 전송하며, 원본 URL·계정명·작성 시각은 요청에서 제외합니다.

## 로컬 실행

프론트엔드:

```powershell
Set-Location frontend
npm.cmd install
npm.cmd run dev
```

별도의 PowerShell에서 백엔드:

```powershell
# 실제로 설치된 Java 21 경로를 지정합니다. 이 설정은 현재 창에만 적용합니다.
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21.0.12.1'
Set-Location backend
.\gradlew.bat bootRun
```

프론트엔드 `/api` 개발 프록시는 `localhost:8080`을 사용합니다. `VITE_API_BASE_URL`을 지정하면 해당 서버를 사용하며, 브라우저에 노출되는 이 변수에 Gemini API 키를 넣으면 안 됩니다.

실제 Gemini 호출에는 백엔드 프로세스의 `GEMINI_API_KEY` 설정이 필요합니다. 키 값은 Git이나 프론트엔드에 저장하지 않습니다. 이 통합 과정에서는 실제 Gemini 호출을 실행하지 않았습니다. Gemini 키는 현재 PowerShell에 아래처럼 화면에 드러내지 않고 입력할 수 있습니다. 이 창에서 백엔드를 실행해야 합니다.

```powershell
$keyInput = Read-Host 'Gemini API 키' -AsSecureString
$keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($keyInput)
try { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer) }
# Java 21을 지정한 같은 창에서 backend 폴더의 gradlew.bat bootRun 실행
```

`RECLEAN_DEMO_TOKEN`을 사용한 서버는 검토 준비 화면의 선택 입력에 팀 공유 접근 코드를 입력합니다. 여기에 Gemini API 키를 입력하지 않습니다. 이 코드는 세션 메모리에서만 유지하며 세션 초기화 시 제거합니다.

## 검증 명령

통합본의 프론트엔드 자동 테스트 4개와 로컬 Postman HTTP 검증 6개가 통과했습니다. Java 21을 프로세스에 지정한 백엔드 테스트 5개도 통과했습니다. 실제 Gemini 호출은 포함하지 않습니다. CSS 누락 수정 후 Chrome에서 1440px 데스크톱·390px 모바일 화면, 샘플 로컬 검사, 실제 AI 동의 전 비활성화, 정리 완료 목록 이동을 확인했으며 브라우저 오류는 없었습니다.

```powershell
# frontend 폴더
npm.cmd run build
npm.cmd test

# backend 폴더, Java 21 사용
.\gradlew.bat test --no-daemon
```

안전폴더의 실행 거부 권한은 변경하지 않았습니다. 실행·Git 작업은 별도로 만든 `BefoRe-integrated-20261121` 체크아웃에서 수행합니다.

## 실제 키 없이 HTTP 경로 검증

Postman CLI 1.93.0으로 검증했습니다. 로그인·공유·배포 없이 로컬에서 실행합니다. 소유자 mock 검색은 CLI 미로그인 상태여서 생략했으며, mock은 저장소의 백엔드 DTO를 기준으로 작성했습니다.

```powershell
# 저장소 루트, 첫 번째 창
postman.cmd simulation run postman/simulations/frontend-analysis.sim.yaml --port 5190 --no-history --output ndjson

# 두 번째 창, frontend 폴더
$env:SIMULATION_BASE_URL = 'http://127.0.0.1:5190/backend'
npm.cmd run test:api
```

검증 대상은 실제 `backendClient.ts`의 직렬화·응답 검증·실패 처리입니다. 테스트가 끝나면 첫 번째 창에서 Ctrl+C로 모의 서버를 종료합니다. Gemini의 실제 성능·가용성은 이 검증으로 확인되지 않습니다.
