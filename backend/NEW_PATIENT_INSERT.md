# 신환 접수 저장 흐름

POST /api/receipt/new-patient가 실제 프로시저 저장 서비스에 연결되어 있다.
서버 재시작 후 이 API를 호출하면 DB 쓰기가 발생한다. 개발 중 실제 DB 호출은 실행하지 않았다.

## 순서

1. ReceiptController에서 QR 세션 검사.
2. KioskBizService.submitNewPatient의 Spring 트랜잭션 시작 후 필수 동의, PNG 서명, 주민번호/전화번호, 생년월일, 이름/주소 및 중복 검사.
3. sp_Save_TMPPTNT(@HOSPCODE='A1')에서 차트번호 채번. 빈 값이면 실패.
4. sp_Save_PTNTSIGN으로 서명 저장. DocType=2, SignMethod=S, SignSw=0, Agree=1, pSw=0.
5. sp_Save_PMCPTNT로 환자 저장. 생성된 병원코드/차트번호의 행이 실제 존재하는지 확인.
6. 기존 KioskReceiptRepository.save로 sp_Save_Kiosk 호출. OUTRESULT=1만 성공; 100/기타 값은 예외.
7. 트랜잭션 커밋 후 QR 세션 완료, persisted=true 응답. 화면은 PATIENT_CONFIRM을 건너뛰어 COMPLETE로 이동.

## 매핑

- PatientInfo.Init 기본값: 문자열은 빈 문자열, 사진은 null, 진료실/포인트/내원경로/상세경로는 정수 0.
- 성별: 주민번호 뒷자리 첫 숫자 홀수 M, 짝수 F.
- 생년월일: 1/2/5/6은 1900년대, 3/4/7/8은 2000년대. YYYYMMDD 저장. 실제 날짜와 미래 여부 검증.
- PTNTMAIN: 주민번호 구분 1~4는 A(내국인), 5~8은 B(외국인). 별도 국적 선택은 없음.
- pMt: 마케팅 동의 1, 비동의 2. PTNTAGREE 등 다른 플래그는 C# 초기값 유지.
- PTNTRRNF/ PTNTRRNS: 앞 6자리/뒤 7자리. C#과 동일하게 프로시저에 ENKEY를 전달하며 이중 암호화하지 않음.
- 주소: 모바일 기본 주소/상세 주소, 우편번호: 주소검색 zonecode. 직접 입력 시 우편번호는 빈 값.
- 전화번호: 010-1234-5678 형식. 등록직원은 기존 KioskReceiptRepository의 설정 사용.
- 최초/최종내원일과 서명 날짜/시간: Asia/Seoul 기준.
- REGUSER=KIOSK. 영문명 변환 함수와 기본 사진 리소스는 제공되지 않아 초기값 사용.
- 의사/진료실 선택은 현재 모바일 기능에 없어 PatientInfo 기본값 사용.

## 실패와 검증 범위

Spring 트랜잭션 안의 예외는 전체 저장 롤백을 요청한다. SET NOCOUNT ON의 -1은 서명 저장 실패로 간주하지 않는다.
프로시저가 오류를 숨기거나 독립 트랜잭션을 커밋하는 경우까지 Java에서 보장할 수 없으므로,
실제 프로시저 정의와 테스트 DB에서 전체 롤백을 확인해야 한다. 환자 저장 scalar의 성공값은 제공되지 않아 행 존재로 확인한다.

모의 테스트로 호출 순서, 필드 매핑, 코드 분기, 실패 시 후속 호출 중단 및 QR 완료 미실행을 검증했다.
실제 DB 프로시저 실행/롤백은 검증하지 않았다.
현재 컨트롤러는 서버 인스턴스 내 신환 요청을 직렬 처리하며 완료된 QR 토큰 재사용을 차단한다.
여러 서버 인스턴스 운영 시에는 DB 기반 멱등 키 및 중복 등록 잠금/제약을 추가해야 한다.
