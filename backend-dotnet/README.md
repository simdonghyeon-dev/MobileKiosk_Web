# MobileKiosk (.NET 10 Relay API & On-Premise Agent)

`backend-dotnet`는 모바일 키오스크 웹 프론트엔드와 병원 원내 `iplus` MSSQL DB를 연결하는 **중앙 중계 API 서버(`MobileKiosk.Api`)**와 **원내 에이전트(`MobileKiosk.Agent`)**로 구성됩니다.

## 1. 아키텍처 개요

- **`MobileKiosk.Api`** (중앙 중계 API 서버, 기본 포트 `5000`)
  - **병원 중계 API** (`HospitalController`, `HospitalRelayController`):
    - `GET /api/hospitals/{ykiho}`: 등록된 병원 공개 정보 조회
    - `POST /api/hospitals/{ykiho}/patients/search`: 에이전트(`patient.search`)로 환자 조회 중계 (이름·생년월일 마스킹 반환)
    - `POST /api/hospitals/{ykiho}/receipt`: 에이전트에 접수 중계, 처리 중 동일 병원·환자 요청 차단
    - `POST /api/hospitals/{ykiho}/waiting/status`: 에이전트(`waiting.status`)로 대기 순번 및 호출 상태 조회 중계 (환자명 마스킹, `WaitNo` 포함)
  - **WebSocket 에이전트 허브** (`AgentWebSocketController`, `AgentHubService`):
    - `GET /api/hospitals/{ykiho}/ws/agent`: `X-Agent-Key` 고정 시간 비교 인증 후 병원별 단일 WebSocket 세션 유지, 하트비트/유휴 타임아웃 관리 및 `RequestId` 기반 비동기 요청/응답 중계
  - **보안 및 트래픽 제어**:
    - 슬라이딩 윈도우 Rate Limiting (`WaitingStatusPerMinute`, `PatientSearchPerMinute`, `ReceiptPerMinute`) 및 `429 Retry-After` 응답
    - 리버스 프록시(`ForwardedHeaders`: `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`) 지원

- **`MobileKiosk.Agent`** (병원 원내 `iplus` 연동 에이전트)
  - 중앙 `MobileKiosk.Api`로 WebSocket 아웃바운드 연결을 맺고, `patient.search`, `receipt.create`, `waiting.status` 요청을 `iplus` MSSQL DB(`dbo.PMCPTNT`, `dbo.MOBILE_KIOSK_RECEIPT`)로 실행합니다.
  - 실제 DB 모드에서는 연결 시마다 `dbo.PICHOSPM.HOSPNUM1`을 읽어 요양기관번호로 사용합니다.
  - 개발/시연 시 `Iplus:UseMock = true`로 DB 없이 `Agent:Ykiho`와 `MockAgentActionHandler`를 사용할 수 있습니다.

- **`MobileKiosk.Shared`**: `MobileKiosk.Api`와 `MobileKiosk.Agent` 간 공통 WebSocket 메시지 및 DTO 계약

---

## 2. 실행 및 검증

```powershell
# 전체 빌드 (경고 오류 처리)
dotnet build backend-dotnet\MobileKiosk.sln --warnaserror

# 전체 테스트 실행
dotnet test backend-dotnet\MobileKiosk.sln

# 중앙 중계 API 서버 실행 (포트 5000)
dotnet run --project backend-dotnet\src\MobileKiosk.Api

# 원내 에이전트 실행
dotnet run --project backend-dotnet\src\MobileKiosk.Agent
```

> 모바일 접속은 프론트에서 생성하는 병원별 고정 QR URL을 사용합니다. 동적 QR 및 모바일 세션 API는 제거되었습니다. 기존 `qrToken`을 보내는 환자 조회·접수 요청은 `400 QR_SESSION_UNSUPPORTED`로 거부하므로 웹과 API를 함께 업데이트해야 합니다. Agent 중계의 `STATIC-URL`은 기존 계약을 위한 고정 표식이며 세션 토큰이 아닙니다. 접수 중복 방지 상태는 API 인스턴스 메모리에만 유지되며, 타임아웃 뒤 결과 확인이나 다중 인스턴스 간 중복 방지는 제공하지 않습니다.

---

## 3. `MobileKiosk.Api` 주요 설정 키 (`appsettings.json` / 환경 변수)

| 섹션 / 키 | 설명 | 기본값 |
|---|---|---|
| `Hospitals` | 기관번호를 사전에 지정하는 병원 목록 (`Ykiho`, `Name`, `AgentKey`, `Enabled`) | `[]` |
| `AgentRegistrations` | 승인형 Agent 등록 목록 (`Id`, `Name`, `AgentKey`, `Enabled`) | `[]` |
| `AgentEnrollment:StatePath` | 승인 요청과 결과를 저장할 단일 서버의 절대 파일 경로 | 없음 |
| `Cors:AllowedOrigins` | 허용할 프론트엔드 Origin 목록 | `[]` |
| `Relay:MaxConnectedAgents` | 최대 동시 연결 에이전트 수 | `200` |
| `Relay:RequestTimeoutSeconds` | 에이전트 응답 대기 타임아웃(초) | `15` |
| `Relay:HeartbeatIntervalSeconds` | WebSocket Ping 전송 주기(초) | `25` |
| `Relay:IdleTimeoutSeconds` | 에이전트 무응답 연결 종료 임계치(초) | `90` |
| `RateLimiting:WaitingStatusPerMinute` | 대기 순번 조회 분당 허용 횟수 (`IP:ykiho`) | `30` |
| `RateLimiting:PatientSearchPerMinute` | 환자 본인 확인 조회 분당 허용 횟수 (`IP:ykiho`) | `20` |
| `RateLimiting:ReceiptPerMinute` | 모바일 접수 분당 허용 횟수 (`IP:ykiho`) | `20` |
| `ForwardedHeaders:KnownProxies` | 신뢰할 리버스 프록시 IP 목록 (IPv4/IPv6 듀얼스택 자동 매핑) | `[]` |
| `ForwardedHeaders:KnownNetworks` | 신뢰할 리버스 프록시 CIDR 대역 목록 | `[]` |
| `ForwardedHeaders:ForwardLimit` | 처리할 프록시 홉 수 제한 | `1` |

### 기관별 사전문진 설정 API

`GET /api/hospitals/{ykiho}/settings`와 `PUT /api/hospitals/{ykiho}/settings`는 `questionnaire`를 지원합니다. 기본 경로는 API 콘텐츠 루트의 `data\hospital-settings\{ykiho}.json`이며, 기존 관리자 PIN과 기관 확인을 사용합니다. 기존 파일에 필드가 없으면 `{ "enabled": false, "version": 1, "questions": [] }`를 반환합니다. PUT에서 필드가 생략되면 잠금 안에서 최신 저장값을 읽어 보존하며, 명시적인 `null`은 거부합니다. OFF로 바꿀 때도 전송한 문항을 보존합니다.

문항과 선택지의 원래 문자열 및 배열 순서는 변경하지 않습니다. ON일 때 문항이 최소 하나 필요하며, 문항 ID·내용, 유형, 선택형 선택지 및 중복을 검사합니다. `text` 문항의 기존 선택지는 검증 가능한 객체 형태로 보존하지만 선택형 제약은 적용하지 않습니다. 예시는 다음과 같습니다.

```json
{
  "questionnaire": {
    "enabled": false,
    "version": 1,
    "questions": [
      {
        "id": "q1",
        "title": "불편한 증상을 선택해 주세요",
        "type": "single",
        "required": true,
        "options": [
          { "id": "o1", "label": "두통" },
          { "id": "o2", "label": "발열" }
        ]
      }
    ]
  }
}
```

`version`은 JSON 형식 버전이며 양식 개정 식별자가 아닙니다. GET과 PUT 응답의 별도 `questionnaireRevision`은 기관별 문진 내용이나 ON/OFF가 바뀔 때마다 새로 발급되고 파일에 함께 저장됩니다. 기존 파일은 `legacy-v1`에서 시작합니다. 일반 설정이나 동일한 문진 저장은 개정 식별자를 바꾸지 않습니다. 과거 문항 내용으로 되돌려도 새 식별자가 발급됩니다. 파일을 외부에서 직접 편집하거나 과거 백업으로 되돌리면 변경 감지가 보장되지 않습니다.

PUT 성공 응답은 실제 저장한 문진을 반환합니다. 파일 저장은 원자적이며 단일 API 인스턴스 안에서 기관별 읽기·수정을 직렬화합니다. 여러 인스턴스나 외부 프로세스가 같은 디렉터리에 쓰는 것은 지원하지 않습니다. 두 관리자가 모두 문진을 포함해 저장하면 나중에 저장한 내용이 우선하므로 동시 편집 충돌 방지 기능은 아직 없습니다.

**기존 환자 사전문진 접수:** `POST /api/hospitals/{ykiho}/receipt`에 화면에 표시된 `questionnaireRevision`과 선택한 문항 ID 배열 `selectedQuestionIds`를 보냅니다. 선택하지 않은 경우 빈 배열을 보냅니다. API는 활성 문진의 개정과 ID·중복을 검증하고, 선택한 문항 제목을 문항 순서대로 `, `로 연결하여 Agent로 보냅니다. 설정이 바뀌었거나 답변이 누락되면 `409 QUESTIONNAIRE_CHANGED`를 반환합니다. 설정 확인 후 접수 완료 전 설정이 바뀌는 경합까지 원자적으로 차단하지는 않습니다.

Agent는 기존 환자 접수와 함께 `EMRDATA`를 같은 DB 트랜잭션에서 저장합니다. `HOSPCODE`는 Agent 설정, `DocDate`는 한국 기준 접수일, `PTNTIDNO`는 조회한 환자번호, `BCODE`는 `CC`, 등록·수정 사용자는 `모바일`입니다. 같은 조건의 행이 있으면 `BMEMO`에 줄바꿈 후 추가하며, 선택 항목이 없거나 기존 접수로 판정되면 `EMRDATA`를 변경하지 않습니다. 신환 문진은 지원하지 않습니다. Mock Agent는 DB에 저장하지 않습니다.

문진 ON 기관에는 새 `receipt.create.questionnaire` 작업을 사용하므로 배포 전 Agent를 업데이트해야 합니다. 구버전 Agent는 이 작업을 처리하지 않고 접수를 거부합니다. 운영 전 병원 DB의 `EMRDATA` 컬럼 타입·길이·제약, `CC` 행의 유일성, 계정 권한 및 원내 시스템 호환성을 확인해야 합니다. 접수 처리 중 타임아웃이 나면 결과를 확인한 후 재시도하세요. 요청별 멱등성 키와 재처리 결과 조회는 아직 제공하지 않습니다.

건강정보이므로 TLS/WSS 및 DB 암호화, 최소 권한과 병원별 접근 통제, 감사 기록을 적용하고 요청 본문·답변·민감 식별자는 로그에 남기지 않습니다. 보관기간, 삭제·파기, 백업 및 열람 권한은 의료기관 정책과 법적 요구를 확인해 결정해야 합니다. 휴대폰번호만으로 환자 소유권을 확인하지 못하므로 인증·권한 설계도 선행되어야 합니다.

---

## 4. `MobileKiosk.Agent` 설정 및 DB 준비

### 1) DB 테이블 준비

병원 `iplus` 데이터베이스에 [001_create_mobile_kiosk_receipt.sql](sql/001_create_mobile_kiosk_receipt.sql)을 실행해 `dbo.MOBILE_KIOSK_RECEIPT` 테이블과 인덱스를 생성합니다.

### 2) 로컬/병원 설정 (`appsettings.Local.json`)

`appsettings.Local.json`은 `.gitignore`에 의해 Git 추적에서 제외됩니다. [appsettings.Local.json.example](src/MobileKiosk.Agent/appsettings.Local.json.example)을 `src/MobileKiosk.Agent/appsettings.Local.json`으로 복사한 뒤 병원 환경에 맞게 값을 입력합니다:

```json
{
  "Agent": {
    "ServerBaseUrl": "https://relay.example.com",
    "AgentKey": "hospital-secret-key"
  },
  "Iplus": {
    "UseMock": false,
    "HospCode": "A1",
    "ReceiptUserId": "KIOSK",
    "WaitingCacheSeconds": 3
  }
}
```

실제 DB 모드에서는 Agent가 `MD_FW.DBConnect.Initialize()`로 병원 PC의 `C:\IChart\config\DBConnect.Config`에서 DB 정보를 읽어 기관번호 및 환자·접수·대기 데이터를 조회합니다. `MD_FW.dll`과 필요한 종속 DLL, 설정 파일 및 필요한 DB 권한이 있어야 합니다. 기관번호 조회 결과는 정확히 한 행이고 `HOSPNUM1`이 비어 있지 않아야 하며, 조회 실패 시 Agent는 로그를 남기고 재시도합니다. 실제 DB 모드에서는 `Agent:Ykiho`를 사용하지 않습니다.

Agent는 최초로 읽은 DB 연결 정보를 프로세스가 종료될 때까지 사용하므로 병원 DB 설정을 변경한 후에는 Agent를 재시작하세요. SQL Server 연결은 기존 병원 프로그램과 같은 `System.Data.SqlClient`의 기본 설정을 사용하며, 이 설정은 전송 암호화를 요구하지 않습니다. 따라서 서버 설정에 따라 환자 데이터가 암호화되지 않을 수 있습니다. 운영 환경에서는 신뢰할 수 있는 SQL Server 인증서와 서버 측 암호화 정책을 구성하고 실제 연결을 확인하세요. 서버에서 암호화를 강제하면 클라이언트가 인증서를 신뢰하지 못해 연결에 실패할 수 있습니다. MD_FW와 .NET 런타임의 호환성도 병원 환경에서 확인하세요. Agent에서 MD_FW의 접속 정보에 접근할 수 있으므로 프로세스나 PC가 침해되면 정보가 노출될 수 있습니다. DB 계정에는 필요한 최소 권한만 부여하세요.

### 3) 기관번호 자동 등록 및 관리자 승인

1. API 서버에 병원별로 고유한 `AgentRegistrations` 항목을 설정합니다. `Id`는 변경하거나 다른 병원에 재사용하지 않는 식별자, `Name`은 프론트에 표시할 병원명입니다. Agent와 API에 동일한 병원 전용 `AgentKey`를 안전하게 설정하세요. 각 신규 등록의 키는 다른 신규 등록 및 기존 `Hospitals` 키와 달라야 합니다. 예를 들어 환경 변수로 API 프로세스에 다음을 지정합니다(실제 키를 소스나 명령 기록에 남기지 마세요).

   - `AgentRegistrations__0__Id`: 병원별 고유 식별자
   - `AgentRegistrations__0__Name`: 병원명
   - `AgentRegistrations__0__AgentKey`: 안전하게 발급한 병원 전용 키
   - `AgentEnrollment__StatePath`: 미리 만들어진 영구 디렉터리 안의 절대 파일 경로

2. API와 Agent를 실행하면 Agent가 DB에서 읽은 기관번호로 연결을 시도합니다. 유효한 키의 최초 연결은 승인 대기로 저장되며 연결은 거부됩니다. 잘못된 키나 이미 다른 등록에 묶인 번호는 승인 대기로 등록되지 않습니다. 승인 전 프론트의 병원 조회는 404이고 Agent는 재시도합니다.
3. API를 중지하고 **API와 같은 `ASPNETCORE_ENVIRONMENT`, 등록 정보 및 상태 파일 경로**를 설정한 서버 관리자 터미널에서 다음을 실행합니다. 목록에서 병원과 기관번호를 별도 신뢰할 수 있는 경로로 확인한 후 정확히 일치하는 값을 승인하세요. `--no-launch-profile`은 개발용 실행 프로필이 운영 환경을 덮어쓰는 것을 방지합니다.

   ```powershell
   dotnet run --no-launch-profile --project backend-dotnet\src\MobileKiosk.Api -- --list-agent-enrollments
   dotnet run --no-launch-profile --project backend-dotnet\src\MobileKiosk.Api -- --approve-agent <등록ID> <기관번호>
   # 잘못된 대기 요청을 지우고 Agent가 다시 요청하도록 하려면:
   dotnet run --no-launch-profile --project backend-dotnet\src\MobileKiosk.Api -- --reject-agent <등록ID> <기관번호>
   ```

4. API를 다시 시작하면 Agent의 다음 재시도에서 승인된 기관번호로 연결됩니다. 기관번호를 `Hospitals`에 따로 입력할 필요는 없습니다. 기존 `Hospitals`의 사전 등록 방식도 그대로 사용할 수 있습니다.

승인 파일과 잠금 파일은 단일 API 인스턴스만 사용해야 하며, API와 관리자만 읽고 쓸 수 있도록 디렉터리 권한을 제한하고 승인 파일을 백업하세요. 다른 서버나 프로세스에서 동시에 수정하지 마세요. 등록 ID의 기존 승인은 해당 ID에 영구적으로 묶이므로 다른 병원에 재사용하면 안 됩니다. 키를 교체하거나 등록을 비활성화할 때는 API 설정을 변경하고 재시작하세요. 운영 환경에서는 개발용 키를 사용하지 말고 HTTPS/WSS를 사용하세요. DB 없이 테스트하려면 `Iplus:UseMock`을 `true`로 설정하고 `Agent:Ykiho`를 지정하세요.
