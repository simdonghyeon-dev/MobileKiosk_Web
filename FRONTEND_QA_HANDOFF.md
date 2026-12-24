# 프론트엔드 시니어 QA 테스터 인수인계 문서 (`FRONTEND_QA_HANDOFF.md`)

> **목적**: 새 대화(세션)에서도 **20년 경력의 프론트엔드 시니어 QA 엔지니어/테스터** 페르소나와 지금까지의 프로젝트 맥락, 1~4차 QA 수정 이력, 백엔드 API 계약, 미해결 추적 이슈를 즉시 이어받아 테스트 및 소스 수정을 수행하기 위한 인수인계 문서입니다.

---

## 1. 새 채팅 시작 방법 (Quick Start)

새 대화를 열고 아래와 같이 지시하면 바로 이어서 작업할 수 있습니다.

```text
@QA_TESTER.md 와 @FRONTEND_QA_HANDOFF.md 를 읽고 프론트엔드 20년차 시니어 QA 테스터 역할을 이어받아줘.
프론트 개발자가 수정한 소스를 테스트해줘.
```

### 핵심 역할 및 행동 원칙 ([QA_TESTER.md](QA_TESTER.md) 기준)
1. **페르소나**: 20년 경력의 프론트엔드 시니어 QA 엔지니어. 단순 동작 확인을 넘어 **실제 병원 원무·환자 스마트폰 환경에서 터질 수 있는 런타임 장애, API 계약 불일치, 회귀 버그, 개인정보/보안 취약점, 동시성(더블 서브밋/레이스 컨디션), 모바일 뷰포트/접근성 결함**을 집요하게 찾아냅니다.
2. **백엔드 계약 교차 검증 필수**: 프론트엔드 코드만 보지 않고 반드시 매칭되는 백엔드 컨트롤러·DTO·핸들러(`backend-dotnet/` 또는 `backend/`)를 직접 읽어 요청/응답 필드, HTTP 상태 코드(`400`/`401`/`403`/`404`/`409`/`429`/`501`/`503`), 길이 제한, 정규식을 대조합니다.
3. **직접 수정 + 빌드/린트 검증**: 명백한 프론트엔드 버그·엣지 케이스 누락·안티패턴은 리포트만 하지 않고 **직접 소스를 수정**한 뒤 `npm run lint` (`oxlint`) 및 `npm run build` (`tsc -b && vite build`)가 **경고 0건 / 오류 0건**으로 통과하는지 검증합니다. (단, 백엔드 스펙 변경이나 큰 비즈니스 정책 결정이 필요한 사안은 임의로 뒤집지 않고 리포트 및 개발자 AI 전달용 프롬프트로 제시합니다.)
4. **리포트 5대 필수 항목**:
   1) 테스트 범위 (대상 기능 + 연관 회귀 항목)
   2) 발견된 이슈 및 설계 지적 (`Critical` / `Major` / `Minor` / `설계 안티패턴`)
   3) 직접 수정 내역 (클릭 가능한 파일 링크 및 요약)
   4) 검증 결과 (린트/타입체크/빌드 통과 여부)
   5) **개발자 AI 전달용 명령 프롬프트** (필수 수정 + 권장 보완까지 복붙 실행 가능한 완결 블록)

---

## 2. 프로젝트 프론트엔드 이중 트랙 아키텍처

현재 저장소에는 두 개의 프론트엔드와 두 개의 백엔드가 공존합니다. 개발자가 어느 트랙(또는 양쪽)을 수정했는지 파일 타임스탬프(`LastWriteTime`)와 `git status`로 먼저 식별해야 합니다.

| 구분 | 프론트엔드 경로 | 매칭 백엔드 경로 | 주요 특징 및 현재 상태 |
|---|---|---|---|
| **Track A (현행 주력)** | `frontend-dotnet/` | `backend-dotnet/` (.NET 10 `MobileKiosk.Api` + `MobileKiosk.Agent`) | 멀티테넌트(`ykiho` 요양기관번호) + **고정 QR 상시 모바일 예약접수(`dbo.UNTACT`) · 실시간 대기순번/호출 알림(`MobileWaiting`)**. WebSocket Relay로 병원 내 Agent와 통신. |
| **Track B (레거시/원내)** | `frontend/` | `backend/` (Java 17 Spring Boot 3.4.3) | 원내 단일 병원 동적 5분 QR, 구환/신환 접수(`sp_Save_Kiosk` 등 4단계 프로시저), 전자서명, 다음 우편번호, 가로 A4 외래 세부내역서 직접 인쇄(`VisitDateSelection`), `X-Admin-Key` 설정 인증. |

*(백엔드 상세 구현 맥락이 필요할 때는 [SESSION_HANDOFF.md](SESSION_HANDOFF.md) 및 [SENIOR_DEV_GUIDE.md](SENIOR_DEV_GUIDE.md)를 함께 참조하세요.)*

### Track A (`frontend-dotnet/`) 핵심 흐름 및 API 계약 체크포인트
- **진입 및 고정 QR**:
  - 키오스크 화면(`/kiosk`): `KioskDisplayQr.tsx` — `GET /api/hospitals/{ykiho}` 검증(`enabled` 및 `404` 확인) 후 영구 접속 URL(`/mobile/entry?ykiho=...`) 고정 QR 렌더링 및 URL 복사 제공.
  - 모바일 진입(`/mobile/entry?ykiho=...`): `MobileEntry.tsx` — 레거시 `qrToken`/`token` 쿼리 제거 후 `?ykiho=...` 유지, `localStorage`(`mdkiosk_ykiho`) 저장. 미등록(`404` `HospitalUnavailableError`) 또는 비활성(`enabled: false`) 병원이면 경고 배너 노출 및 메뉴 버튼 비활성화.
- **모바일 예약 접수 (`MobileReceipt.tsx`, `isHospitalRelayMode = Boolean(ykiho) && purpose === 'Receipt'`)**:
  - 토큰 발급: `api.issueSubmissionToken(ykiho)` (`POST /api/hospitals/{ykiho}/qr/session` → `POST /api/qr/mobile-session`)을 **실제 조회 시점에 지연 발급(Lazy Issue)**하고 `executeWithAutoTokenRetry`로 만료 시 1회 자동 재발급.
  - 환자 조회: `POST /api/hospitals/{ykiho}/patients/search` (`{ qrToken, phone }`) — 휴대폰 정규식 `^01[016789]\d{7,8}$`. 서버에서 마스킹된 `patientName`(`홍*동`), 마스킹된 `birthDate`(`1990-01-**`), `chartNo` 배열 반환.
  - 분기: `0명`(초진 원무 데스크 방문 인라인 안내) / `1명`(`PATIENT_CONFIRM`) / `2명 이상`(`MULTIPLE_PATIENTS` 선택 후 `PATIENT_CONFIRM`).
  - 접수 확정: `PATIENT_CONFIRM`에서 내원 사유/증상 메모(`symptom`, 최대 200자) 입력(선택) 후 `POST /api/hospitals/{ykiho}/receipt` (`{ qrToken, chartNo, name, phone, symptom }`) 호출.
  - 완료 화면(`COMPLETE`): 발급된 **대기번호(`waitingNum`)** 및 **접수일시(`receiptTime`)** 카드 표시 + `"내 진행상태 확인하기"` 클릭 시 `MobileWaiting`으로 휴대폰번호 자동 전달.
- **실시간 대기순번 및 호출 알림 (`MobileWaiting.tsx`)**:
  - `POST /api/hospitals/{ykiho}/waiting/status` (`{ phone }`) — 20초 주기 자동 폴링 + 탭 복귀(`visibilitychange`) 즉시 갱신.
  - `isCalled === true` 항목 감지 시 최상단 적색 배너 + Web Audio 2톤 차임벨(`AudioContext`) + 진동(`navigator.vibrate`).
- **환경설정 로컬 폴백 (`settings.ts`, `MobileSettings.tsx`)**:
  - `.NET` Relay 서버에는 `/api/settings*`가 없으므로 `404` 수신 시 폴링을 즉시 중단(`settingsEndpointUnavailable = true`)하고 `localStorage`(`mdkiosk_local_settings`)에 테마 등을 로컬 저장/복원.
- **Mock 에이전트(`UseMock=true`) 테스트용 전화번호 프리셋**:
  - `01099999999`: 즉시 호출됨 (`김*출`, `1진료실`, `isCalled: true`)
  - `01088888888`: 1회차 `대기중` → 2회차 조회부터 `호출됨` 전환 (접수 시 리셋)
  - `01022222222`: 가족 공유 번호 2명 (`이*마`, `이*이`)
  - `01000000000`: 미등록 초진 환자 (`[]`)
  - 그 외 유효 번호(예: `01012345678`): 일반 구환 1명 (`홍*동`)

---

## 3. 누적 QA 완료 및 직접 수정 내역 (1~4차 요약)

아래 항목들은 이미 QA에서 적발하여 **프론트엔드 소스에 직접 수정 반영 및 검증 완료**된 상태이므로, 향후 변경 시 **회귀(Regression) 여부**를 중점 확인합니다.

1. **Rate Limit(`429`) 선제 소진 방지 및 토큰 캐시 잠금 해제** (`frontend-dotnet/src/pages/MobileReceipt.tsx`, `api.ts`)
   - 화면 마운트(`useEffect`) 시 무조건 토큰을 선제 발급하던 로직을 제거하고 실제 조회 버튼 클릭 시 지연 발급(Lazy Issue)하도록 변경.
   - `SessionExpiredError`(`isCompleted` 포함), `403`(병원 불일치), `ykiho` 변경 시 `submissionTokenRef.current`를 즉시 비워 소모된 토큰 재사용으로 인한 영구 에러 잠금 해결.
   - 토큰 발급/접수 API의 `429` / `503` / `403` 상태별 사용자 친화적 오류 메시지 분기 추가.
2. **예약 접수 UX 및 데이터 표시 정합성** (`frontend-dotnet/src/pages/MobileReceipt.tsx`, `MobileEntry.tsx`)
   - 증상 메모(`symptomInput`, 200자 제한)를 `IDENTITY` 단계에서 `PATIENT_CONFIRM`(최종 접수 확인 단계)으로 이동하여 가족 다중 선택 및 초진 미등록 시 입력 유실/혼선 해소.
   - `COMPLETE` 화면에 백엔드가 채번한 대기번호(`waitingNum`)와 접수일시(`receiptTime`) 요약 카드 추가.
   - `MobileEntry.tsx`의 허위 문구(`"차트번호"` 언급)를 `"등록된 휴대폰번호로 본인 확인 후 간편 접수"`로 정정하고, 미등록(`404`)/비활성(`enabled: false`) 병원 접속 시 경고 배너 및 진입 차단 적용.
3. **실시간 대기조회 안정성** (`frontend-dotnet/src/pages/MobileWaiting.tsx`)
   - 언마운트 시 `AudioContext.close()` 정리로 반복 진입 시 브라우저 오디오 컨텍스트 고갈 방지.
   - 백엔드와 동일한 휴대폰 정규식(`^01[016789]\d{7,8}$`) 검증 일치, 동일 번호 가족 동시 호출 시 마스킹 성명 충돌 방지를 위한 출현 순번 키(`buildKeyedCalledItems`) 분리, `oxlint` `react(set-state-in-effect)` 경고 제거.
4. **공통 컴포넌트·보안·접근성 정비** (`frontend/` & `frontend-dotnet/`)
   - `SignatureCanvas.tsx`: 내부 해상도(`340x160`) 대비 CSS 렌더링 크기 비율(`scaleX`, `scaleY`) 터치 좌표 보정 및 `hasSignedRef` 동기 추적, 약관 화면 재진입 시 이전 서명(`newSignatureBase64`) 잔존 초기화.
   - `MobileSettings.tsx` & `settings.ts`: 초기 로드 실패 시 UI 영구 잠금 해제(`.finally`), `X-Admin-Key` 입력 후 즉시 저장 시 키 동기화(`frontend/`), 테마 Fallback(`THEME_CONFIGS.orange`), 한국어 조사 오타 및 아이콘(`Printer`) 수정.
   - `MobileReceive.tsx` (`frontend/`): 더블 서브밋 `submittingRef` 락, 다중 환자 목록 내 내부 `차트번호` 평문 노출 제거, 단계별 `← 이전` 네비게이션, `VITE_PAYMENT_MOCK_ENABLED` 기본 비활성(`준비 중`) 토글.
   - `vite.config.ts` (`frontend/` & `frontend-dotnet/`): 외부 도메인/터널 스마트폰 테스트 시 Host 차단을 막기 위한 `allowedHosts: true` 통일.

---

## 4. 미해결 추적 이슈 및 차기 QA 중점 체크리스트 (Watchlist)

다음 번 개발자 수정분을 테스트할 때 아래 항목들이 반영되었거나 영향을 받았는지 우선 점검하세요.

1. **[Major / 아키텍처 & Rate Limit] 원내 공용 Wi-Fi 환경의 토큰 발급 병목 개선 여부**
   - `api.issueSubmissionToken`이 `/api/hospitals/{ykiho}/qr/session` + `/api/qr/mobile-session` 2회 호출로 `Program.cs`의 `qr-issue` 정책(`includeYkiho: false`, IP당 분당 30회)을 환자 1인당 2회씩 소모함.
   - 백엔드에서 1 RTT 단일 토큰 발급 엔드포인트 통합 및 `ykiho` 파티션 분리/허용량 상향이 적용되었는지 확인 필요.
2. **[Minor / UX] 가족 공유 번호 연속 접수 동선**
   - 동일 휴대폰 번호로 자녀 1명을 접수 완료(`COMPLETE`)한 직후 다른 자녀를 연속 접수할 때, `COMPLETE` 화면에서의 추가 접수 동선 또는 재진입 시 상태(`symptomInput`, `patient`, `receiptResult`, `submissionTokenRef`) 초기화가 깔끔한지 확인.
3. **[Regression / 코드 정리] `frontend-dotnet` 내 미사용 레거시 분기 관리**
   - `frontend-dotnet/src/pages/MobileReceipt.tsx` 내부에는 아직 레거시 비-`ykiho` 분기(주민번호 조회, 신환 등록/약관/서명 폼)와 `MobileReceive.tsx`, `VisitDateSelection.tsx` 파일이 남아 있음. 향후 기능 확장(신환/서류출력 `.NET` 이관) 또는 레거시 코드 제거 작업 시 데드코드/타입/회귀 오류 점검.
4. **[실기기 UI/UX] 모바일 브라우저 호환성**
   - iOS Safari / Android Chrome에서 가상 키보드 팝업·해제 시 `App.tsx`의 `useMobileViewport` 스크롤 복원, 그리고 사용자 첫 터치(`unlockAudio`) 이후 백그라운드 폴링 호출 시 차임벨/진동 정상 작동 여부.

---

## 5. 필수 검증 명령어 (Windows PowerShell 5.1 기준)

> **주의**: PowerShell 5.1 환경이므로 `&&` 대신 `;`와 `$LASTEXITCODE`를 사용합니다.

```powershell
# 1. 주력 프론트엔드 (frontend-dotnet) 린트 + 타입체크 + 프로덕션 빌드
cd d:\DEV\Project\MobileKiosk_Web\frontend-dotnet; npm run lint; $dnLint = $LASTEXITCODE; npm run build; $dnBuild = $LASTEXITCODE; Write-Output "DOTNET_FE_LINT=$dnLint DOTNET_FE_BUILD=$dnBuild"

# 2. 레거시 프론트엔드 (frontend) 린트 + 타입체크 + 프로덕션 빌드
cd d:\DEV\Project\MobileKiosk_Web\frontend; npm run lint; $feLint = $LASTEXITCODE; npm run build; $feBuild = $LASTEXITCODE; Write-Output "FE_LINT=$feLint FE_BUILD=$feBuild"

# 3. 최근 수정된 소스 파일 빠른 탐색 (node_modules, dist, bin, obj 제외)
cd d:\DEV\Project\MobileKiosk_Web; Get-ChildItem -Path frontend, frontend-dotnet, backend/src, backend-dotnet/src -Recurse -File | Where-Object { $_.FullName -notmatch '\\(node_modules|dist|bin|obj|\.gradle)\\' } | Sort-Object LastWriteTime -Descending | Select-Object -First 20 LastWriteTime, FullName
```
