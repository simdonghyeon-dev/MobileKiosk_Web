# 중앙 중계 API 기반 멀티 병원 모바일 키오스크 (TO-BE) 기획 요약

> **문서 목적**: 대화 컨텍스트 초기화(클리어) 이후에도 기획자 AI(`PLANNER.md`)가 프로젝트 목표, 확정된 아키텍처, 진행 현황, 다음 작업 단계를 즉시 이어서 파악할 수 있도록 정리한 기준 문서입니다.
>
> **참고 문서**: 아키텍처 장단점·오버엔지니어링·트레이드오프 상세는 [`docs/knowage/outbound-relay-architecture-tradeoffs.md`](../knowage/outbound-relay-architecture-tradeoffs.md) 참조.

---

## 1. 서비스 목표 (AS-IS → TO-BE)

| 구분 | 기존 (`MobileKiosk_Web` AS-IS) | 신규 목표 (TO-BE) |
|---|---|---|
| **네트워크 / 배포** | 병원 내부망(Wi-Fi, `:5173` / `:5000`) | **로컬 PC 전체 통합 테스트 우선 → 자체 외부 중계 서버 (HTTPS/WSS, AWS 미사용)** |
| **병원 범위** | 단일 병원(`HOSPCODE = "A1"`, DB 1개 고정) | **다수 병원(`요양기관번호(ykiho)` 기반 멀티 병원)** |
| **주 백엔드** | Spring Boot (`backend/`) | **ASP.NET Core .NET 10 (`backend-dotnet/`)** |
| **핵심 기능** | 접수 / 수납 / 서류출력 | **① 예약 접수 / ② 대기 순번 확인 / ③ 웹 화면 내 실시간 호출 알림** |
| **대기 순번 · 알림** | 미구현 (`waitingNum: ""`), 접수 즉시 세션 종료 | **병원 DB에서 대기자 순번·호출 상태 조회 후 웹 화면에서 지속 확인 및 호출 알림** |

---

## 2. 확정 아키텍처 (Hub & Spoke / WebSocket 아웃바운드 중계)

```text
[환자 스마트폰]                   [원내 태블릿 (QR화면)]
   │                                  │
   │ Rest API (HTTPS)                 │ Rest API (QR 발급 요청)
   ▼                                  ▼
┌────────────────────────────────────────────────────────┐
│              외부망 / 자체 중앙 중계 서버                 │
│  ┌────────┐   요양기관번호(ykiho) 라우팅   ┌──────────┐ │
│  │ Nginx  │ ───────────────────────────▶ │ API 서버 │ │
│  │(프록시)│                              │(.NET 10) │ │
│  └────▲───┘                              └──────────┘ │
└───────┼────────────────────────────────────────────────┘
        │ WebSocket 아웃바운드 연결 유지 (ykiho + AgentKey)
        │ + 20~30초 Heartbeat + 끊김 시 자동 재연결
        │ (병원 공유기 포트포워딩 / 방화벽 오픈 불필요)
════════╪══════════════════════════ [병원 내부망] ════════
        ▼
┌─────────────────────┐
│  병원 서버PC 에이전트 │ ◀──▶ [ iplus DB (MSSQL) ]
│ (MobileKiosk.Agent) │
└──────────┬──────────┘
           ▼
     [ 원내 프린터 ]
```

### 필요한 프로그램 3종 (+ 공통 모델)
1. **`frontend/`**: 원내 태블릿 `QR화면`(`/kiosk`) + 환자 스마트폰 화면(`/mobile/entry`, 예약접수 / 내 진행상태 확인)
2. **`backend-dotnet/src/MobileKiosk.Api`** (중앙 중계 서버): 헬스체크, `요양기관번호` 병원 등록부, QR 발급, `Nginx` 뒤에서 다중 서버 분산이 가능하도록 `ykiho` 기준 요청 라우팅, 연결된 병원 에이전트로 요청 중계 (환자 개인정보 비저장 통과형)
3. **`backend-dotnet/src/MobileKiosk.Agent`** (신규 예정, 각 병원 `서버PC` 설치): .NET 10 Windows 서비스/콘솔 실행파일 — 시작 시 중앙 서버로 WebSocket 아웃바운드 연결 유지, 요청 수신 시 로컬 `iplus` DB(환자 조회·접수·대기순번·호출상태) 및 원내 프린터 처리 후 결과 회신
4. **`backend-dotnet/src/MobileKiosk.Shared`** (신규 예정): `Api`와 `Agent`가 주고받는 공통 요청/응답 계약 DTO (JSON)

### 아키텍처 운영 원칙
- **로컬 PC 전체 테스트 지원**: 개발 단계에서는 내 PC 1대에서 `frontend` + `MobileKiosk.Api` + `MobileKiosk.Agent`를 동시에 실행해 전체 흐름 검증.
- **확장성 고려**: 추후 병원 수 증가 시 앞단 `Nginx`가 `ykiho` 기준으로 A/B 서버로 분산할 수 있도록 API 및 WebSocket 경로에 `ykiho` 포함. 서버당 수용 상한선(`MaxConnectedAgents`) 설정 지원.
- **성능·부하 보호**: 에이전트→중앙 서버 통신은 `RequestId` 기반 비동기 병렬 처리, 병원 DB 보호를 위해 에이전트 내 대기순번 조회 결과 단기 캐시(3~5초) 적용.

---

## 3. 확정된 기능 기획 및 정책

### 3.1 QR 진입 및 멀티 병원 식별
- 원내 `QR화면`은 중앙 서버에 `요양기관번호(ykiho)`를 실어 REST API로 QR을 발급받음.
- 환자가 QR 스캔 후 진입하면 `요양기관번호` 컨텍스트가 세션 및 이후 REST API 요청에 유지되어, 해당 병원 에이전트/DB로 라우팅됨.

### 3.2 모바일 핵심 기능 (3종)
1. **[예약 접수]**: 본인 조회 → 구환 접수 / 신환 등록+접수 → 병원 `iplus` DB에 접수 데이터 저장. 접수 완료 화면에서 바로 **[내 진행상태 확인]**으로 이동 가능.
2. **[내 진행상태(순번) 확인]**:
   - **입력값**: **휴대폰번호만 입력** (사용자 확정)
   - **조회 방식**: 해당 병원의 `iplus` DB에 대기자 순번 조회 SQL을 실행해 순번 반환.
   - **화면 갱신**: **15~30초 주기 자동 새로고침 + [새로고침] 수동 버튼** + *"진료 상황에 따라 대기 순번은 변동될 수 있습니다"* 안내 문구.
3. **[웹 화면 내 실시간 호출 알림 (방식 A 확정)]**:
   - **추가 비용 0원, 외부 알림톡/문자 미연동**으로 확정.
   - `MobileKiosk.Agent`가 `iplus` DB에서 진료실 호출/차례 상태를 감지해 응답(`IsCalled`, `CallMessage`)에 포함하면, 환자가 열어둔 **[내 진행상태 확인]** 화면에 배너·팝업·알림음을 표시.
   - **모바일 브라우저 제약 보완**: 조회 버튼 터치 시 오디오/진동 권한 활성화, 타 앱/화면 꺼짐 후 복귀 시(`visibilitychange`) 즉시 재조회, *"화면을 켜두시면 차례 시 알림이 표시됩니다"* 안내 노출.

### 3.3 최소 보안·운영 안전장치 (휴대폰번호 단독 조회 보완)
- 결과 화면 환자명 마스킹 (`홍길동` → `홍*동`).
- 과거 진료 이력은 절대 노출하지 않고 **당일 활성 대기 건**만 반환.
- 가족이 동일 번호로 2명 이상 접수한 경우 **목록(배열/카드)**으로 모두 표시.
- IP 기반 단시간 반복 조회 제한(Rate Limiting) 적용.
- **세션 분리**: 예약접수(쓰기)는 중복 방지를 위해 1회성 세션 유지, 내 진행상태 확인(읽기)은 브라우저를 닫았다가 다시 열어도 등록된 `요양기관번호` 기준으로 재조회 가능하게 분리.

---

## 4. 진행 현황 및 단계별 개발 로드맵

### 1단계: 외부/프록시 접근 기반 (완료)
- [x] **Step 1-1 (`backend-dotnet`)**: `PublicWeb:BaseUrl` 설정화(`:5173` 하드코딩 제거), `UseForwardedHeaders()` 추가, `Cors:AllowedOrigins` 설정화 완료.
- [x] **Step 1-2 (`frontend`)**: `API_BASE` 상대경로(`/api`) 전환, `vite.config.ts` `/api` 프록시 설정 완료.

### 2단계: 중앙 중계 API 서버 (`MobileKiosk.Api`) MVP 구축 (진행 예정)
- [ ] **Step 2-1 (다음 시작 지점)**:
  - `GET /health` (서버 생존 확인용 헬스체크)
  - `appsettings.json` 기반 `요양기관번호` 병원 등록부(`HospitalRegistry`, `AgentKey`는 공개 응답 절대 미노출)
  - `GET /api/hospitals/{ykiho}` (병원 기본 정보 조회)
  - `QrSession`에 `Ykiho` 필드 추가 및 `POST /api/hospitals/{ykiho}/qr/session` 추가 (`mobile-session`/`continue`/`validate` 시 `ykiho` 전파 유지)
- [ ] **Step 2-2**: 병원 원내 에이전트 WebSocket 중계 허브 구축 (`/ws/agent`, `ykiho` + `X-Agent-Key` 인증, `MaxConnectedAgents` 상한 설정, 20~30초 Heartbeat/유휴 감지, `RequestId` 기반 비동기 요청/응답 타임아웃, 오프라인 병원 `503` 처리)
- [ ] **Step 2-3**: 환자용 핵심 중계 API 2종 (`POST /api/hospitals/{ykiho}/receipt`, `POST /api/hospitals/{ykiho}/waiting/status` — `IsCalled`/`CallMessage`·마스킹·Rate Limit 포함)

### 3단계: 병원 원내 에이전트 (`MobileKiosk.Agent`) 구축
- [ ] **Step 3-1**: `MobileKiosk.Shared` + `MobileKiosk.Agent` 프로젝트 생성 및 중앙 중계 허브 WebSocket 자동 연결/재연결·Heartbeat 구현
- [ ] **Step 3-2**: 로컬 `iplus` MSSQL DB 연동 (환자 조회, 구환/신환 접수 프로시저, **사용자 제공 대기자 순번/호출 상태 SQL 연결**, 3~5초 단기 메모리 캐싱)
- [ ] **Step 3-3**: 원내 물리 프린터 출력 기능 연결 (필요 시)

### 4단계: Frontend 화면 개편 및 로컬/운영 통합 테스트
- [ ] **Step 4-1**: `MobileEntry.tsx` 메인 2버튼(예약접수 / 내 진행상태 확인) 개편 및 `요양기관번호` 연동
- [ ] **Step 4-2**: `MobileWaiting.tsx` (휴대폰번호 조회 → 대기 순번 카드 + 15~30초 자동 갱신 + 호출 알림 배너/알림음 + `visibilitychange` 즉시 재조회) 신설 및 `MobileReceipt.tsx` 완료 화면 연동
- [ ] **Step 4-3**: 로컬 PC 통합 테스트(`Api` + `Agent` + `Frontend`) 완료 후 자체 외부 서버 배포 및 Nginx/HTTPS·WSS 연결

---

## 5. 추후 사용자로부터 확인/수령할 항목
1. **대기자 순번 및 호출 상태 조회 SQL 쿼리문** (`iplus` DB 기준 — Step 3-2 전까지 수령 예정)
2. **운영 배포 정보** (추후 실제 운영 시 사용할 자체 서버 도메인, SSL 인증서, 실제 병원 `요양기관번호` 목록)

---

## 6. 새 대화(클리어 후) 재개 방법
새 기획자 대화창을 열면 첫 메시지에 아래처럼 말씀해 주시면 즉시 이어서 진행합니다.
> `PLANNER.md`랑 `docs/feature/aws-multi-hospital-kiosk.md` 읽고 이어서 진행하자.
