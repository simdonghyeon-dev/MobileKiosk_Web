# `dbo.UNTACT` 테이블 명세서

## 개요

| 항목 | 내용 |
| --- | --- |
| 데이터베이스 | 병원별 iPlus SQL Server |
| 테이블 | `dbo.UNTACT` |
| 용도 | 모바일 접수 기록, 발급 대기번호, 외래 진행 및 호출 상태 관리 |
| 데이터 단위 | 접수 내역 1건 |
| 기본 키 | `UNTACT_ID`, `BIGINT IDENTITY(1, 1)`, 클러스터형 기본 키 |
| 접수 및 조회 주체 | 원내 `MobileKiosk.Agent`의 실 DB 경로 |
| 명세 기준 | 저장소의 참조 DDL과 Agent가 실행하는 SQL. 운영 병원 DB의 실제 스키마 및 인덱스 설치 여부는 확인 범위 밖 |

`HOSPCODE`는 Agent가 DB 쿼리에 쓰는 원내 병원 코드입니다. 중앙 API에서 병원과 Agent를 식별하는 요양기관번호 `ykiho`는 별도의 값입니다.

## 컬럼 정의

기본값과 자료형은 참조 DDL 기준입니다. `—`는 DDL에 기본값 선언이 없는 경우입니다. 아래의 저장 동작은 모바일 Agent의 접수 경로를 기준으로 설명합니다.

| 컬럼 | SQL 자료형 | NULL 허용 | DDL 기본값 | 의미 및 모바일 접수 동작 |
| --- | --- | --- | --- | --- |
| `UNTACT_ID` | `BIGINT IDENTITY(1, 1)` | 아니요 | 자동 채번 | 기본 키. 접수 응답의 `receiptNo`에 문자열로 반환 |
| `HOSPCODE` | `VARCHAR(2)` | 아니요 | — | 원내 병원 코드. Agent의 `Iplus:HospCode` 사용, 기본 설정값 `A1` |
| `PTNTIDNO` | `VARCHAR(13)` | 아니요 | — | 조회한 기존 환자의 차트번호. 같은 날 동일 환자의 접수 여부를 판단하는 데 사용 |
| `REGDATE` | `VARCHAR(10)` | 아니요 | — | 한국 기준 접수일. `yyyy-MM-dd` |
| `REGTIME` | `VARCHAR(5)` | 아니요 | — | 한국 기준 접수 시각. `HH:mm` |
| `STATUS` | `INT` | 아니요 | `0` | 접수 진행 상태. 모바일 신규 접수 시 `0` |
| `REGDATETIME` | `DATETIME2(0)` | 아니요 | `SYSDATETIME()` | DB 서버 기준 접수 기록 시각. 대기 순서 계산에 사용 |
| `USERID` | `VARCHAR(20)` | 아니요 | `'UNTACT'` | 등록 사용자. Agent가 `Iplus:ReceiptUserId` 사용, 기본값 `UNTACT` |
| `PTNTNAME` | `VARCHAR(50)` | 아니요 | — | 조회한 환자명. Agent에서 공백 제거 후 1~25자로 확인 |
| `RESVMEMO` | `VARCHAR(500)` | 아니요 | `''` | 접수 메모. API의 `symptom`을 저장하며, Agent 입력 기준 최대 200자 |
| `RESVMITEM` | `VARCHAR(50)` | 아니요 | `''` | 진료 항목. Agent가 `departmentCode`의 공백을 제거하고 앞 25자까지 저장. 같은 진료 항목의 대기 건수를 계산하는 기준 |
| `RESVDOCT` | `VARCHAR(30)` | 아니요 | `''` | 의료진 표시명. 모바일 접수 시 빈 문자열 |
| `PTNTMOBL` | `VARCHAR(15)` | 아니요 | — | 휴대폰번호. 접수 시 제공된 유효 번호 또는 조회한 환자 번호를 숫자만 남겨 저장. 진행상태 조회 조건 |
| `PTNTTYPE` | `VARCHAR(10)` | 아니요 | `'EXISTING'` | 환자 구분. 현행 실 DB 모바일 접수는 `EXISTING` 저장 |
| `WAITNUM` | `INT` | 아니요 | — | 발급 대기번호. 접수 성공 응답 `waitingNum`은 문자열, 진행상태 조회 `waitNo`는 정수 |
| `ISCALLED` | `BIT` | 아니요 | `0` | 호출 플래그. 접수 시 `0`, 조회 시 상태 코드와 함께 사용 |
| `CALLMSG` | `VARCHAR(200)` | 아니요 | `''` | 호출 안내 문구. 접수 시 빈 문자열 |
| `CALLEDDATE` | `DATETIME2(0)` | 예 | — | 호출 시각. 모바일 접수 시 `NULL` |
| `MODIFYDATE` | `DATETIME2(0)` | 아니요 | `SYSDATETIME()` | DB 서버 기준 수정 시각. 모바일 접수 시 `SYSDATETIME()` 저장 |

참조 스키마는 SQL Server의 `Korean_Wansung_CI_AS` 환경을 전제로 합니다. `VARCHAR(n)`의 길이는 바이트 기준입니다. Agent는 환자명·진료 항목·메모의 문자 길이를 제한하고 해당 값들을 `NVARCHAR` SQL 매개변수로 전달합니다.

## 상태 코드

| `STATUS` | 참조 DDL 의미 | Agent 진행상태 처리 |
| --- | --- | --- |
| `0` | 대기 | `대기중`. 앞선 대기 건수에 포함 |
| `1` | 접수 | `진료대기`. 앞선 대기 건수에 포함 |
| `2` | 호출 | `호출됨`. `waitingOrder = 0` |
| `3` | 진료 중 | `진료중`. `waitingOrder = 0` |
| `4` | 완료 | 진행상태 조회 대상에서 제외. 당일 중복접수 확인에는 포함 |
| `9` | 취소 | 진행상태 조회 및 당일 중복접수 확인 대상에서 제외 |

`STATUS = 3`이면 진료 중이 우선합니다. 그 외에는 `STATUS = 2` 또는 `ISCALLED = 1`이면 호출 상태로 표시합니다. 호출 안내 문구가 비어 있으면 진료실 입장 안내를 생성합니다.

## 접수 및 대기 순서 규칙

1. **중복 확인**. 같은 `HOSPCODE`, 한국 기준 `REGDATE`, `PTNTIDNO`에 `STATUS <> 9`인 접수가 있으면 중복으로 처리합니다. 전화번호는 환자를 찾고 대기 상태를 조회하는 데 사용합니다.
2. **대기번호 발급**. 같은 `HOSPCODE`와 `REGDATE`의 모든 상태를 포함해 `MAX(WAITNUM) + 1`을 계산합니다. 첫 접수는 `1`이며, 취소된 행이 남아 있으면 채번 계산에 포함됩니다. Agent는 병원 코드·접수일 단위의 SQL 애플리케이션 잠금과 트랜잭션으로 중복 확인과 번호 발급을 묶습니다.
3. **접수 저장**. 접수 행을 추가하고 `OUTPUT INSERTED.UNTACT_ID`로 생성된 PK를 얻습니다. 비어 있지 않은 사전문진 메모가 함께 저장되는 경우 문진 기록과 같은 트랜잭션으로 처리합니다. 중복이면 새 접수 행과 문진 기록을 추가하지 않습니다.
4. **진행 상태 조회**. 같은 병원 코드·접수일·전화번호에 대해 완료(`4`)와 취소(`9`)가 아닌 내역을 `REGDATETIME`, `UNTACT_ID` 순으로 반환합니다.
5. **화면 대기 순서 계산**. `waitingOrder`는 같은 병원 코드·접수일·진료 항목(`RESVMITEM`)에서 내 접수보다 앞서는 `STATUS IN (0, 1)` 건수에 `1`을 더한 값입니다. 먼저 `REGDATETIME`을 비교하고 시각이 같으면 `UNTACT_ID`로 순서를 정합니다. 호출·진료 중이면 화면 대기 순서는 `0`입니다.

예를 들어 `WAITNUM`이 `7`인 접수 앞에 같은 진료 항목의 대기 건이 두 건 남아 있으면, 발급 번호는 `7`이고 현재 대기 순서는 `3`입니다.

## 키 및 인덱스

| 이름 | 종류 | 키 / 조건 | 목적 |
| --- | --- | --- | --- |
| `PK_UNTACT` | 클러스터형 기본 키 | `UNTACT_ID ASC` | 접수 식별 |
| `UX_UNTACT_DAILY_PTNT` | 필터링된 고유 비클러스터형 | `(HOSPCODE, REGDATE, PTNTIDNO)` / `WHERE STATUS <> 9` | 당일 환자별 유효 접수 중복 방지 |
| `IX_UNTACT_QUEUE_ORDER` | 비클러스터형 | `(HOSPCODE, REGDATE, RESVMITEM, STATUS, REGDATETIME, UNTACT_ID)` | 진료 항목별 앞선 대기 건 조회 |
| `IX_UNTACT_MOBILE_LOOKUP` | 비클러스터형 | `(HOSPCODE, REGDATE, PTNTMOBL, STATUS)` / 포함 컬럼은 아래 참조 | 전화번호로 당일 접수 목록 조회 |

`IX_UNTACT_MOBILE_LOOKUP`의 포함 컬럼은 `PTNTNAME`, `WAITNUM`, `RESVMITEM`, `RESVDOCT`, `REGTIME`, `ISCALLED`, `CALLMSG`, `REGDATETIME`입니다.

## 확인한 소스

- 컬럼·기본값·인덱스. [UNTACT 참조 DDL](../backend-dotnet/sql/002_untact_schema_reference.sql)
- 중복 조건·채번·접수 및 문진 저장. [Agent 접수 저장소](../backend-dotnet/src/MobileKiosk.Agent/Iplus/SqlIplusReceiptRepository.cs)
- 대기 순서와 호출 상태 계산. [Agent 대기 조회 저장소](../backend-dotnet/src/MobileKiosk.Agent/Iplus/SqlWaitingStatusRepository.cs)
- 접수 값 구성과 응답 매핑. [Agent 처리기](../backend-dotnet/src/MobileKiosk.Agent/Handlers/IplusAgentActionHandler.cs), [Agent DB 설정 모델](../backend-dotnet/src/MobileKiosk.Agent/Iplus/IplusOptions.cs), [MobileKiosk API 명세서](api-specification.md)
