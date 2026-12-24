# MobileKiosk API 명세서

## 적용 범위

`frontend-dotnet`과 `backend-dotnet`의 현재 소스 기준입니다. 모바일 브라우저는 고정 QR의 `?ykiho=…`에서 요양기관번호를 읽어 중앙 API를 호출합니다. 중앙 API는 병원 설정을 자체 JSON 파일에서 읽고, 환자 조회·접수·대기 조회를 해당 병원 Agent에 WebSocket으로 전달합니다. Agent는 연결된 병원의 iPlus DB를 사용합니다.

## 엔드포인트 목록

| 메서드 | 경로 | 호출 주체 | 기능 |
| --- | --- | --- | --- |
| `GET` | `/api/hospitals/{ykiho}` | 프론트 | 병원 공개 정보 조회 |
| `GET` | `/api/hospitals/{ykiho}/settings` | 프론트 | 병원별 환경설정 및 접수 가능 상태 조회 |
| `PUT` | `/api/hospitals/{ykiho}/settings` | 병원 설정 화면 | 환경설정과 사전문진 저장 |
| `POST` | `/api/hospitals/{ykiho}/patients/search` | 프론트 | 전화번호로 기존 환자 조회 |
| `POST` | `/api/hospitals/{ykiho}/receipt` | 프론트 | 예약접수 및 사전문진 저장 |
| `POST` | `/api/hospitals/{ykiho}/waiting/status` | 프론트 | 발급된 대기번호와 현재 진행 상태 조회 |
| `GET` (WebSocket) | `/api/hospitals/{ykiho}/ws/agent` | 병원 Agent | 중앙 API에 연결 및 요청·응답 교환 |
| `GET` | `/health` | 상태 확인 클라이언트 | 중앙 API 프로세스 응답 확인 |

### HTTP 공통 규칙

- `{ykiho}`는 병원 등록 정보와 요청을 연결하는 경로 값입니다. 본문이 있는 요청은 `Content-Type: application/json`을 사용하고, 필드 이름은 표에 나온 `camelCase`를 사용합니다.
- 일반 성공 응답은 `{ "success": true, "data": … }`입니다. 처리 실패 응답은 주로 `{ "success": false, "message": "…" }`이며, 일부 오류는 `code` 또는 `data`를 포함합니다. 모델 바인딩 오류는 `timestamp`, `status`, `error`, `path`가 있는 `400`을 반환합니다. `/health`와 WebSocket 연결 응답은 아래에 따로 기술합니다.
- 환자 조회와 대기 조회는 `phone`에서 숫자를 추출한 뒤 `^01[016789]\d{7,8}$` 형식으로 검사합니다. 접수는 전화번호를 정규화한 결과가 비어 있지 않을 때 같은 형식을 검사합니다. 고정 QR을 사용하는 환자 조회·접수 요청에는 `qrToken`을 생략합니다. 비어 있지 않은 `qrToken`을 보내면 `400 QR_SESSION_UNSUPPORTED`가 반환됩니다.
- 예제의 병원, 환자 식별자와 전화번호는 설명용 값입니다.

## 환경설정

### `GET /api/hospitals/{ykiho}`

요청 본문 없이 조회합니다. `200`의 `data`는 `ykiho`(문자열), `name`(병원 등록명), `enabled`(불리언)입니다. 미등록 병원은 `404`입니다. 화면에 사용하는 저장된 병원명은 설정 조회의 `hospitalName`입니다.

### `GET /api/hospitals/{ykiho}/settings`

요청 본문 없이 조회합니다. 미등록 병원은 `404`입니다. 설정 파일이 없으면 등록된 병원명과 기본값으로 응답합니다. 접수 가능 여부는 병원 활성화, 접수 사용 설정 및 한국 시간 기준 접수 시간으로 계산합니다. 시작·마감 시각을 포함하며, 시작이 마감보다 늦으면 자정을 넘는 시간대로 계산합니다.

| `data` 필드 | 자료형 | 설명 |
| --- | --- | --- |
| `ykiho`, `hospitalName` | 문자열 | 요양기관번호와 표시용 병원명 |
| `themeColor`, `noticeMessage` | 문자열 | 기본 테마 `orange`, 기본 공지 빈 문자열 |
| `receiptEnabled` | 불리언 | 모바일 접수 사용 설정. 기본 `true` |
| `openTime`, `closeTime` | 문자열 | 접수 가능 시간 `HH:mm`. 기본 `09:00`, `17:30` |
| `patientType` | 문자열 | `EXISTING_ONLY` 또는 `ALL`. 기본 `EXISTING_ONLY` |
| `questionnaire` | 객체 | 사전문진 설정. 기본 `{ "enabled": false, "version": 1, "questions": [] }` |
| `questionnaireRevision` | 문자열 | 화면에 표시한 문진과 제출 시점의 문진을 대조하는 개정 식별자. 초기값 `legacy-v1` |
| `isOpenNow`, `closedReason` | 불리언, 문자열 또는 `null` | 조회 시점 접수 가능 여부와 마감 사유. 접수 가능 시 `closedReason`은 `null` |
| `serverTime` | 문자열 | 한국 시간과 오프셋. 예시 `2026-12-22T10:15:00+09:00` |

### `PUT /api/hospitals/{ykiho}/settings`

병원에 관리자 PIN이 구성되어 있으면 요청 헤더에 `X-Admin-Pin`을 보냅니다. PIN 불일치는 `401 INVALID_ADMIN_PIN`, 미등록 병원은 `404`, 입력 검증 실패는 `400`입니다. 성공하면 설정 조회와 동일한 형식으로 실제 저장값을 반환합니다.

| 요청 필드 | 필수 | 제약 및 처리 |
| --- | --- | --- |
| `hospitalName` | 예 | 공백 제거 후 1~100자 |
| `themeColor` | 예 | `orange`, `green`, `blue`, `purple` 중 하나 |
| `noticeMessage` | 아니요 | 공백 제거 후 최대 500자. 생략 및 `null`은 빈 문자열 |
| `receiptEnabled` | 아니요 | 불리언. 생략 및 `null`은 `true` |
| `openTime`, `closeTime` | 예 | 24시간제 `HH:mm` |
| `patientType` | 예 | `EXISTING_ONLY` 또는 `ALL`. 실 DB 접수는 기존 환자를 조회해 처리 |
| `questionnaire` | 아니요 | 생략 시 기존 문진 설정 보존. 명시적 `null`은 `400` |

`questionnaire`에는 `enabled`(불리언), `version`(정수 `1`), `questions`(배열)가 필요합니다. 문진을 켤 때는 문항이 하나 이상 필요합니다. 각 문항에는 고유한 `id`, 비어 있지 않은 `title`, `type`(`single`, `multiple`, `text`), `required`(불리언), `options`(배열)가 필요합니다. 선택형 문항은 `id`와 `label`이 유효하고 각각 중복되지 않는 선택지가 두 개 이상 필요합니다. `text` 문항에는 이 선택형 제약을 적용하지 않습니다. 모바일 접수는 현재 **선택한 문항 ID**를 전송하는 방식입니다.

```json
{
  "hospitalName": "예시병원",
  "themeColor": "blue",
  "noticeMessage": "접수 후 대기 화면을 확인해 주세요.",
  "receiptEnabled": true,
  "openTime": "09:00",
  "closeTime": "17:30",
  "patientType": "EXISTING_ONLY",
  "questionnaire": {
    "enabled": true,
    "version": 1,
    "questions": [{ "id": "q1", "title": "두통", "type": "text", "required": false, "options": [] }]
  }
}
```

환경설정은 기본적으로 중앙 API의 `data/hospital-settings/{ykiho}.json`에 저장하며, `HospitalSettings:DirectoryPath`로 디렉터리를 구성할 수 있습니다. 문진 내용이나 사용 여부가 바뀌면 `questionnaireRevision`이 바뀝니다. Agent 등록·승인 정보는 별도의 `AgentEnrollment:StatePath` 파일에서 관리합니다. 병원 등록 직후 설정 파일이 없는 상태에서 `GET /settings`를 호출하면 API는 기본값을 반환하고, 설정 파일은 `PUT /settings`에서 저장합니다.

## 예약접수 및 대기 조회

### `POST /api/hospitals/{ykiho}/patients/search`

요청 본문은 `{ "phone": "01000000000" }`입니다. API는 등록·활성 병원인지와 접수 가능 시간을 확인한 뒤 Agent에 `patient.search`를 보냅니다. Agent는 iPlus의 환자 정보에서 전화번호를 조회합니다.

```json
{
  "success": true,
  "data": [{ "chartNo": "EXAMPLE000001", "patientName": "예*자", "birthDate": "1990-01-**" }]
}
```

환자 항목의 세 필드는 문자열입니다. API는 환자명과 생년월일을 마스킹하며, 프론트는 입력한 전화번호를 환자 화면에 사용합니다. 0건은 `200`과 빈 배열로 내려오며 프론트에서 방문 안내를 표시합니다. 1건은 환자 확인으로, 여러 건은 선택 목록으로 이어집니다. 미등록 병원은 `404`, 비활성·잘못된 전화번호·접수 마감은 `400`입니다. 접수 마감에는 `RECEIPT_CLOSED`가 포함됩니다.

### `POST /api/hospitals/{ykiho}/receipt`

병원이 활성 상태이고 모바일 접수 가능 시간일 때 처리합니다. `chartNo` 또는 `phone` 중 하나가 필요합니다. 둘 다 있으면 Agent는 차트번호로 기존 환자를 찾고, 유효한 전화번호가 함께 제공되면 접수 행 연락처에 반영합니다. 차트번호 없이 전화번호로 여러 환자가 조회되면 환자를 선택해야 합니다.

| 요청 필드 | 자료형 | 필수 및 처리 |
| --- | --- | --- |
| `chartNo` | 문자열 | `phone`과 택일. 최대 13자. 환자 조회에서 얻은 차트번호 |
| `phone` | 문자열 | `chartNo`와 택일. 제공 시 휴대폰번호 형식 검증 |
| `symptom` | 문자열 | 선택. 공백 제거 후 최대 200자. 접수 메모로 저장 |
| `departmentCode` | 문자열 | 선택. Agent가 앞 25자까지 `UNTACT.RESVMITEM`에 사용 |
| `name`, `birthDate`, `reservationNo` | 문자열 | 선택. 중계 DTO에서 수용하며, 실 DB 접수에 사용하는 환자 정보는 Agent가 조회한 환자 레코드에서 결정 |
| `questionnaireRevision` | 문자열 | 문진 사용 시 필수. 조회한 설정의 개정 식별자 |
| `selectedQuestionIds` | 문자열 배열 | 문진 사용 시 필수. 미선택은 `[]`. 등록된 문항 ID만 허용하며 빈 문자열과 중복 ID는 거부 |

문진 사용이 꺼져 있으면 두 문진 제출 필드를 생략합니다. 문진 사용이 켜져 있으면 API가 선택한 문항의 제목을 설정에 등록된 순서대로 `, `로 연결해 Agent에 전달합니다. 새 접수이면서 문진 내용이 있으면 Agent가 접수와 문진을 같은 DB 트랜잭션에서 저장합니다.

```json
{
  "chartNo": "EXAMPLE000001",
  "phone": "01000000000",
  "symptom": "진료 접수",
  "questionnaireRevision": "legacy-v1",
  "selectedQuestionIds": ["q1"]
}
```

위 예제의 `questionnaireRevision`은 호출 시 병원 설정 API에서 받은 값으로 교체합니다. `200` 예제는 다음과 같습니다.

```json
{
  "success": true,
  "data": {
    "success": true,
    "message": "예*자 님의 예약접수가 완료되었습니다.",
    "receiptNo": "42",
    "waitingNum": "7",
    "receiptTime": "2026-12-22 10:15:00"
  }
}
```

`receiptNo`는 `UNTACT_ID`, `waitingNum`은 발급된 `WAITNUM`을 문자열로 반환한 값입니다. `receiptTime`은 한국 시간입니다. 접수 실패 시 이 값들은 `null`일 수 있습니다.

| HTTP | `code` | 조건 |
| --- | --- | --- |
| `400` | `RECEIPT_CLOSED` | 모바일 접수 가능 시간이 아니거나 접수가 중단됨 |
| `400` | — | 비활성 병원, 입력 검증 실패, 환자 미등록·미선택, 당일 중복접수 등. Agent가 접수를 거부한 경우 `data.success`도 `false` |
| `404` | — | 미등록 병원 |
| `409` | `QUESTIONNAIRE_CHANGED` | 문진 개정 불일치, 활성 문진 제출값 누락, 문진 비활성 상태에서 문진 필드를 전송 |
| `409` | `ALREADY_PROCESSING` | 같은 API 인스턴스에서 동일 기관·차트번호의 접수를 처리 중. 차트번호가 없으면 전화번호 기준 |

당일 중복접수는 `HOSPCODE + REGDATE + PTNTIDNO`가 같고 취소 상태(`STATUS = 9`)가 아닌 접수가 있을 때입니다. 이미 진료 완료(`STATUS = 4`)된 접수에는 별도 안내가 반환됩니다. 중복 응답의 HTTP 상태는 `400`이고, 동시 처리 중 요청을 막는 `409 ALREADY_PROCESSING`과는 별개입니다.

현재 병원 중계 프론트는 접수 실패 메시지를 제출한 화면에 표시합니다. 성공하면 발급 번호와 접수일시를 보여주고, 사용자가 **내 진행상태 확인하기**를 눌러 대기 조회 화면으로 이동합니다.

### `POST /api/hospitals/{ykiho}/waiting/status`

요청 본문은 `{ "phone": "01000000000" }`입니다. 등록된 활성 병원의 Agent에 `waiting.status`를 보내며, 당일 해당 전화번호의 진행 중 접수를 조회합니다. `200`의 `data`는 배열이며, 조회 내역이 없으면 빈 배열을 반환합니다. 잘못된 전화번호 또는 비활성 병원은 `400`, 미등록 병원은 `404`입니다.

| 항목 | 자료형 | 설명 |
| --- | --- | --- |
| `patientName` | 문자열 | 마스킹된 환자명 |
| `waitNo` | 정수 | `UNTACT.WAITNUM`에 저장된 발급 번호 |
| `waitingOrder` | 정수 | 같은 진료 항목에서 앞선 대기 건수 + 1. 호출 또는 진료 중이면 `0` |
| `departmentName` | 문자열 | `RESVMITEM`. 비어 있으면 `진료실` |
| `doctorName`, `receiptTime` | 문자열 또는 `null` | `RESVDOCT`, `REGTIME`. 값이 비어 있으면 `null` |
| `status` | 문자열 | `대기중`, `진료대기`, `호출됨`, `진료중`, `진행중` |
| `isCalled` | 불리언 | 현재 호출 여부 |
| `callMessage` | 문자열 또는 `null` | 호출 상태에서 안내 메시지. 메시지가 비어 있으면 진료실 입장 안내 생성 |

대기 화면은 최초 조회 후 20초마다 다시 조회합니다. 접수 완료 응답의 `waitingNum`은 발급 번호이고, 진행상태 조회의 `waitingOrder`는 조회 시점에 계산한 순서입니다. 계산 조건은 [UNTACT 테이블 명세서](untact-table-specification.md)에 있습니다.

### 중계 API 공통 응답

| HTTP | 조건 |
| --- | --- |
| `429` | 요청 제한 초과. 환자 조회·접수는 각각 기본 분당 20회, 대기 조회는 분당 30회. 클라이언트 IP와 기관번호를 기준으로 제한하며 `Retry-After`로 대기 초를 전달 |
| `502` | 병원 DB 처리 오류 또는 Agent의 응답 형식 오류 |
| `503` | 해당 병원 Agent와 연결할 수 없거나 연결이 끊김 |
| `504` | Agent 응답 시간 초과. 중앙 API 중계의 기본 대기 시간은 15초 |

## 병원 Agent WebSocket

### `GET /api/hospitals/{ykiho}/ws/agent`

병원 Agent가 `X-Agent-Key` 헤더를 포함해 중앙 API로 WebSocket 연결을 엽니다. 실 DB 모드의 기관번호는 병원 DB의 `dbo.PICHOSPM.HOSPNUM1`에서 읽습니다. 승인형으로 구성된 Agent의 최초 연결은 등록 상태 파일에 승인 대기로 기록됩니다. 승인 및 기관 설정이 완료된 연결은 업그레이드(`101`)됩니다.

| 연결 응답 | 조건 |
| --- | --- |
| `400` | WebSocket 업그레이드가 아닌 요청 |
| `401` | 기관·키가 일치하지 않거나 비활성 병원 |
| `403` | 신규 Agent 승인 대기 |
| `503` | Agent 연결 수용 한도 도달 |

메시지는 JSON입니다. `type`은 `request`, `response`, `ping`, `pong`이며 `timestamp`가 포함됩니다. `request`에는 `requestId`, `action`, `ykiho`, `payloadJson`, `createdAt`이 있고, `response`에는 같은 `requestId`, `success`, `statusCode`, `payloadJson`, `errorMessage`가 있습니다. `payloadJson`은 JSON 객체나 배열을 직렬화한 **문자열**입니다. `ping`과 `pong`은 연결 유지에 사용합니다.

| `action` | 처리 |
| --- | --- |
| `patient.search` | 전화번호로 환자 조회 |
| `receipt.create` | 기존 환자 접수 |
| `receipt.create.questionnaire` | 기존 환자 접수와 선택 문진 저장 |
| `waiting.status` | 당일 대기 상태 조회 |

## 상태 확인

`GET /health`는 `200`과 `{ "status": "ok" }`를 반환하며 중앙 API 프로세스 응답을 확인하는 데 사용합니다.

## 확인한 소스

- HTTP 경로, 요청 검증 및 응답 처리. [병원 설정 컨트롤러](../backend-dotnet/src/MobileKiosk.Api/Controllers/HospitalController.cs), [환자·접수 중계 컨트롤러](../backend-dotnet/src/MobileKiosk.Api/Controllers/HospitalRelayController.cs), [HTTP 구성](../backend-dotnet/src/MobileKiosk.Api/Program.cs)
- 설정 저장과 문진 검증. [병원 설정 서비스](../backend-dotnet/src/MobileKiosk.Api/Hospitals/HospitalSettingsService.cs), [문진 설정 모델](../backend-dotnet/src/MobileKiosk.Api/Hospitals/QuestionnaireSettings.cs)
- Agent 인증과 WebSocket 계약. [연결 컨트롤러](../backend-dotnet/src/MobileKiosk.Api/Controllers/AgentWebSocketController.cs), [병원 등록 서비스](../backend-dotnet/src/MobileKiosk.Api/Hospitals/HospitalRegistryService.cs), [등록 상태 저장](../backend-dotnet/src/MobileKiosk.Api/Hospitals/AgentEnrollmentStore.cs), [중계 허브](../backend-dotnet/src/MobileKiosk.Api/Relay/AgentHubService.cs), [공유 DTO](../backend-dotnet/src/MobileKiosk.Shared/Relay/HospitalRelayDtos.cs), [WebSocket 메시지](../backend-dotnet/src/MobileKiosk.Shared/Relay/AgentMessages.cs)
- 실 DB 처리 및 프론트 호출. [Agent 처리기](../backend-dotnet/src/MobileKiosk.Agent/Handlers/IplusAgentActionHandler.cs), [프론트 API 클라이언트](../frontend-dotnet/src/services/api.ts), [접수 화면](../frontend-dotnet/src/pages/MobileReceipt.tsx), [대기 화면](../frontend-dotnet/src/pages/MobileWaiting.tsx)
