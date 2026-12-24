# MobileKiosk 개발 작업 인수인계 요약 (`SESSION_HANDOFF.md`)

> 새 채팅에서 바로 이어서 작업할 수 있도록 현재까지 완료된 구현 내용, 주요 파일 구조, 실행/검증 방법 및 주의사항을 정리한 문서입니다.

---

## 1. 작업 지침 및 역할
- 기본 개발 원칙: [SENIOR_DEV_GUIDE.md](SENIOR_DEV_GUIDE.md)
  - 선(先) 관련 소스·호출부 분석, 후(後) 실제 파일 수정
  - 수정 후 영역별 필수 검증 실행:
    - `backend-dotnet`: `dotnet test backend-dotnet/MobileKiosk.sln`
    - `frontend-dotnet`: `npm run lint`, `npm run build`
    - `backend` (Java): `.\gradlew.bat test` (JDK 17 필요: `C:\Users\MDSOFT\.jdks\ms-17.0.20.1`)
    - `frontend` (레거시): `npm run lint`, `npm run build`

---

## 2. 완료된 주요 작업 요약

### A. `MobileKiosk.Agent` 신설 및 WebSocket 중계 구현 (Step 3-1)
- **프로젝트**: `backend-dotnet/src/MobileKiosk.Agent/MobileKiosk.Agent.csproj` (`Microsoft.NET.Sdk.Worker`, .NET 10)
- **설정**: `AgentOptions` (`ServerBaseUrl`, `Ykiho`, `AgentKey`, `HeartbeatIntervalSeconds=25`, `ReconnectMinSeconds=3`, `ReconnectMaxSeconds=30`)
  - `appsettings.Local.json` (`optional: true`, `reloadOnChange: true`) 로드 지원 및 `.gitignore` 제외 처리
  - 샘플 템플릿: `backend-dotnet/src/MobileKiosk.Agent/appsettings.Local.json.example`
- **WebSocket 워커**: `backend-dotnet/src/MobileKiosk.Agent/Relay/AgentWebSocketWorker.cs`
  - `X-Agent-Key` 헤더로 `/api/hospitals/{ykiho}/ws/agent` 아웃바운드 연결
  - `ping`/`pong` Heartbeat, 끊김 시 지수 백오프(3s → 6s → 12s → 24s → 최대 30s) 자동 재연결
  - `SemaphoreSlim` 송신 직렬화 및 `Task.Run` 비동기 요청 디스패치

### B. `dbo.UNTACT` + `dbo.PMCPTNT` 실 DB 연동 전환 (Step 3-2)
- **공유 DTO 확장** (`backend-dotnet/src/MobileKiosk.Shared/Relay/HospitalRelayDtos.cs`):
  - `AgentActions`: `SearchPatients` (`"patient.search"`), `CreateReceipt` (`"receipt.create"`), `GetWaitingStatus` (`"waiting.status"`)
  - `HospitalPatientSearchRequest`, `HospitalPatientItem` 추가
  - `WaitingStatusItem`에 `WaitNo`, `DoctorName`, `ReceiptTime` 추가 (`HospitalRelayController.GetWaitingStatus`에서도 매핑 전달)
- **에이전트 DB 연동** (`backend-dotnet/src/MobileKiosk.Agent/Iplus/`):
  - `IplusOptions`: `UseMock` (기본 `true`), `ConnectionString`, `HospCode` (`"A1"`), `ReceiptUserId` (`"UNTACT"`), `WaitingCacheSeconds` (`3`)
  - `SqlIplusReceiptRepository`:
    - `PMCPTNT` 조회 전용 (`SELECT`만 수행): `ChartNo` 또는 `Phone`(SARGable `PTNTMOBL IN (...)` + `PTNTMOBL_DIGITS` 확인 + `REPLACE` 폴백)
    - `PhoneDigitsColumnCache` 키는 비밀번호 노출 방지를 위해 `$"{connection.DataSource}|{connection.Database}"` 사용
    - `CreateMobileReceiptAsync`: `sys.sp_getapplock` (`UntactReceipt:{HospCode}:{RegDate}`) + `UPDLOCK, HOLDLOCK` 트랜잭션
      - 당일 `STATUS <> 9` 중복 체크 (`ExistingStatus == 4` 진료완료와 기타 활성 상태 구분 안내)
      - `WAITNUM` 채번 및 `dbo.UNTACT` `INSERT` (`REGDATE = 'yyyy-MM-dd'`, `REGTIME = 'HH:mm'`, `STATUS = 0`, `ISCALLED = 0`, `PTNTTYPE = 'EXISTING'`, `USERID`)
      - 유니크 인덱스 경합(`SqlException` 2601/2627) 시 롤백 후 `AlreadyExists = true` 안전 반환
      - `Korean_Wansung_CI_AS` 바이트 초과 방어: `PTNTNAME <= 25자`, `RESVMITEM <= 25자`, `RESVMEMO <= 200자`, `NVarChar` 파라미터 바인딩
  - `SqlWaitingStatusRepository`:
    - 오늘 `REGDATE` (`yyyy-MM-dd`) + `PTNTMOBL` 기준 `STATUS NOT IN (4, 9)` 조회 및 `RESVMITEM` 기준 `AHEAD_COUNT` 계산
    - `MapRow` 상태 매핑: `0(대기중)`, `1(진료대기)`, `2(호출됨)`, `3(진료중 - ISCALLED=1이어도 알림 해제)`, 기타 확장 코드(`진행중`)
  - `IplusAgentActionHandler`: `patient.search`, `receipt.create`, `waiting.status` 처리, 접수 완료 시 `IMemoryCache` 대기 캐시 무효화, 로그 내 PII 미노출
- **Mock 시나리오 프리셋** (`MockAgentActionHandler.cs`):
  - `01099999999`: 즉시 호출 상태 (`김호출`, `1진료실`, `IsCalled=true`)
  - `01088888888`: 1회차 `대기중` → 2회차부터 `호출됨` 전환 (`receipt.create` 시 카운터 리셋)
  - `01022222222`: 가족 동일 번호 2명 (`이엄마`, `이아이`)
  - `01000000000`: 미등록 신환 (`[]` / 접수 실패)
  - 그 외 번호(`01012345678` 등): 기본 `홍길동`
- **DDL 문서**:
  - 현행 기준: `backend-dotnet/sql/002_untact_schema_reference.sql`
  - 구버전(사용 중단 표시): `backend-dotnet/sql/001_create_mobile_kiosk_receipt.sql` (`[DEPRECATED]`)

### C. `frontend-dotnet` 중계 모드 연동
- `frontend-dotnet/src/services/api.ts`: `searchHospitalPatients(ykiho, qrToken, phone)` 추가 (`POST /api/hospitals/{ykiho}/patients/search`)
- `frontend-dotnet/src/pages/MobileReceipt.tsx`: `isHospitalRelayMode`에서 휴대폰번호 조회 시 `searchHospitalPatients` 호출 → 1명(`PATIENT_CONFIRM`) / 2명 이상(`MULTIPLE_PATIENTS`) 선택 후 선택된 `chartNo`로 `POST /api/hospitals/{ykiho}/receipt` 호출

### D. 레거시 `backend/` & `frontend/` QA 1~4차 보안/안정성 정비
- `PatientDto.PatientSearchRequest`에 `token` 추가 및 `ReceiptController.searchPatient`, `ReceiveController.getUnpaidItem` 세션 토큰 `401` 검증 적용
- `QrSessionService` 토큰별 락 기반 `tryBeginProcessing` / `cancelProcessing` / `completeSession` 도입 및 `ReceiptController` (`submitNewPatient`, `submitReceipt`), `ReceiveController` (`processPayment`) 일관 적용
- `ReceiptDetailsPrintable`: 2줄 초과 시 예외 대신 말줄임(`...`) 처리
- `KioskSettingsController`: `app.settings-admin-key` 설정 시 `X-Admin-Key` 상수 시간 비교(`MessageDigest.isEqual`) 검증
- `ReceiveController`: `app.payment.mock-enabled` (기본 `false`) 미활성 시 `501` 반환, `MobileEntry.tsx` 수납 버튼 비활성화(`준비 중`), `VisitDateSelection.tsx` 미구현 영수증 옵션 비활성화
- `MobileReceive.tsx`: 본인확인(`searchPatient`) 및 다중 환자 선택(`차트번호` 미노출) 흐름 일치화
- `frontend/src/services/api.ts`: `SessionExpiredError` (`401` 시 만료 안내 화면 유도) 및 `safeJson` 파싱 방어 일관 적용
- `backend/src/main/resources/application.yml`: DB 평문 기본값 제거(환경변수 주입), `show-sql: false`, `QrSessionController` `app.public-base-url` 분리

---

## 3. 최근 검증 결과 (모두 통과)
- `dotnet test backend-dotnet/MobileKiosk.sln`:
  - `MobileKiosk.Api.Tests`: 45개 통과, 0개 실패
  - `MobileKiosk.Agent.Tests`: 51개 통과, 0개 실패
- `frontend-dotnet` (`npm run lint`, `npm run build`):
  - `oxlint`: 경고 0개, 오류 0개
  - `tsc -b && vite build`: 빌드 성공
- (`backend` Java / `frontend` 레거시는 마지막 수정 직후 `.\gradlew.bat test` BUILD SUCCESSFUL, `oxlint` 0 warnings/errors, `vite build` 성공 확인 완료)

---

## 4. 새 채팅 시작 시 참고사항
- 새 채팅에서 이 파일(`@SESSION_HANDOFF.md` 및 `@SENIOR_DEV_GUIDE.md`)을 먼저 읽고 이어서 작업을 요청하시면 됩니다.
- `MobileKiosk.Agent` 실행 시 로컬에서 `Debug` 프로세스가 떠 있으면 `bin\Debug\net10.0\` 파일 잠금이 발생할 수 있으므로, 테스트만 돌릴 때는 실행 중인 `MobileKiosk.Agent`/`MobileKiosk.Api`를 종료하거나 `-c Release` 옵션을 사용할 수 있습니다.
