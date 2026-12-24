import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire('C:/Users/MDSOFT/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json');
const {Workbook,SpreadsheetFile}=require('@oai/artifact-tool');
const out='D:/DEV/Project/MobileKiosk_Web/outputs/functional-spec-20261109';
const wb=Workbook.create();
const rows=[];
function f(id,area,name,input,rule,result,exception,status,source){rows.push([id,area,name,input,rule,result,exception,status,source]);}
f('QR-01','QR·진입','키오스크 QR 발급','/kiosk 진입, kioskId','공용 QR과 휴대폰 업무 토큰을 분리. QR 유효시간 5분.','모바일 진입 URL·QR·남은 시간 표시','발급 실패 시 화면 재발급 필요','구현','KioskDisplayQr.tsx; QrSessionService.createSession');
f('QR-02','QR·진입','QR 자동·수동 갱신','카운트 종료 또는 새로고침','300초 카운트 종료 시 새 QR 발급 요청','새 QR과 카운트 표시','통신 실패 시 새 QR 발급 여부 확인','구현','KioskDisplayQr.tsx');
f('QR-03','QR·진입','개별 모바일 세션 생성','URL qrToken','유효한 공용 QR로 휴대폰별 300초 세션 생성','URL을 개별 token으로 교체','QR 만료·토큰 누락 시 재스캔 안내','구현','MobileEntry.tsx; QrSessionService.openMobileSession');
f('QR-04','QR·진입','세션 재사용·계속 이용','URL token, 처음으로 이동','유효 세션은 유지. 완료 세션은 후속 세션 1개 생성·재사용','메뉴 재진입 가능','만료 세션 및 만료된 후속 세션은 거부','구현','MobileEntry.tsx; QrSessionService.continueMobileSession');
f('QR-05','QR·진입','업무 완료·재사용 제한','접수 또는 모의 결제 성공','성공 시 COMPLETED, isUsed=true. PENDING/ACTIVE만 업무 허용','완료 토큰의 직접 재처리 차단','세션 메모리 저장으로 서버 재시작 시 소실','구현','QrSessionService.completeSession/validateToken');
f('COM-01','공통','메뉴 선택','유효 모바일 세션','진료 접수·진료비 수납·서류 출력 메뉴 분기','선택 업무 화면 이동','세션 연결 실패 시 메뉴 진입 차단','구현','App.tsx; MobileEntry.tsx');
f('PAT-01','환자 조회','주민번호·휴대폰 조회','주민번호 13자리 또는 휴대폰 11자리','화면에서 숫자만 입력. 주민번호 6+7자리 분리. API 조회','환자 0명/1명/복수 결과에 따라 분기','DB 오류는 신환으로 간주하지 않고 오류 표시','구현','MobileReceipt.tsx; KioskBizService.searchPatients');
f('PAT-02','환자 조회','복수 환자 선택','조회 환자 목록','복수 결과를 목록에 표시하고 1명 선택','선택 환자 확인 화면','선택 결과 재확인 필요','구현','MobileReceipt.handleConfirmMultipleSelection');
f('PAT-03','환자 조회','기존 환자 정보 확인','선택 환자','환자정보 확인 후 접수 또는 서류 출력 이동','환자별 업무 분기','조회 실패 시 재시도·데스크 안내','구현','MobileReceipt.tsx');
f('REC-01','진료 접수','기존 환자 접수','token, chartNo, name, symptom','서버에서 차트 유일성 확인 후 DB 환자명 사용. 메모는 화면에서 진료 접수 고정','sp_Save_Kiosk 호출 후 성공 화면','차트 없음·복수, 이름 30자 초과, 메모 500자 초과 거부','구현','KioskBizService.saveReceipt; KioskReceiptRepository.save');
f('REC-02','진료 접수','중복·실패 접수 처리','접수 프로시저 반환값','1=성공, 100=당일 기접수, 그 외 실패','성공 시만 세션 완료','DB 예외 시 저장 여부를 원무에 확인하도록 안내','구현','KioskBizService.saveReceipt; ReceiptController.submitReceipt');
f('REC-03','진료 접수','연속 제출 방지','접수 버튼 클릭','프런트 submittingRef와 로딩 상태로 중복 요청 방지','처리 중 버튼 비활성','서버 동시성 전체 보장 여부는 별도 검증 필요','구현','MobileReceipt.handleSubmit/handleCreateNewPatient');
f('NEW-01','신환 등록','신환 진입 정책','조회 결과 없음 또는 신환 버튼','ALL이면 신환 진입. EXISTING_ONLY이면 화면에서 신환 차단. 서류 출력 목적이면 신환 등록하지 않음','신환 입력 화면 또는 데스크 안내','서버 신환 API에는 patientType 제한 검증 없음','부분 구현','MobileReceipt.handleSearch; KioskBizService.prepareReceipt');
f('NEW-02','신환 등록','기본 정보 입력','성명, 주민번호, 휴대폰, 주소·상세주소·우편번호','성명 30자 이내. 주민번호 13자리, 휴대폰 11자리. 주소 각 100자 이내','중복 확인 후 동의 단계 이동','필수값 누락 시 안내 후 진행 차단','구현','MobileReceipt.handleGoToNewPatientTerms; KioskBizService.prepareReceipt');
f('NEW-03','신환 등록','주소 검색','주소검색 버튼, 검색어','Kakao 우편번호 SDK 로드 후 주소 선택','기본주소·우편번호 반영, 상세주소 입력','SDK 로드 실패 처리, 12초 타임아웃','구현','PostcodeSearch.tsx; MobileReceipt.handleSelectAddress');
f('NEW-04','신환 등록','주소 입력 생략','skipAddress 설정','ON이면 화면 주소 항목 숨김. 서버도 필수 검증 생략 및 주소·우편번호 빈값 처리','주소 없이 동의 단계 진행','OFF이면 기본 주소 필수','구현','SETTINGS.md; KioskBizService.prepareReceipt');
f('NEW-05','신환 등록','중복 등록 확인','token, juminNo, hpNo','주민번호 또는 휴대폰이 기존 등록과 중복이면 차단. 최종 저장 전 재검사','비중복일 때 동의 단계 진행','중복은 데스크 안내. 조회 실패도 진행 차단','구현','KioskBizService.checkPatientDuplicate/prepareReceipt');
f('NEW-06','신환 등록','개인정보·마케팅 동의','필수 개인정보 동의, 선택 마케팅 동의','필수 동의 없으면 제출 불가. 전체 동의 선택 제공','동의값 저장 요청에 포함','마케팅 미동의는 등록 차단하지 않음','구현','MobileReceipt.tsx; KioskBizService.prepareReceipt');
f('NEW-07','신환 등록','전자서명 작성·초기화','마우스 또는 터치 서명','Canvas PNG Base64 생성. 지우기로 서명 초기화','서명 데이터 저장 요청에 포함','미서명 거부. 서버 PNG 헤더·Base64 및 문자열 2,000,000자 상한 검증','구현','SignatureCanvas.tsx; KioskBizService.decodeSignature');
f('NEW-08','신환 등록','생년월일·성별 파생','주민번호','뒷자리 첫 숫자 1~8. 1900/2000년대 파생. 유효 날짜 및 서울 기준 미래 생일 거부','생년월일·성별·내외국인 구분값 생성','전체 주민번호 진위/체크섬 검증은 확인되지 않음','구현','KioskBizService.patientParameters');
f('NEW-09','신환 등록','환자·서명·접수 일괄 저장','검증된 신환 정보·서명','트랜잭션 내 차트 발급, 서명 저장, 환자 저장, 환자 존재 확인, 진료 접수 순서','커밋 후 persisted=true 및 세션 완료','저장 실패 시 트랜잭션 예외. DB 오류는 데스크 확인 안내','구현','KioskBizService.submitNewPatient/saveNewPatient; ReceiptController');
f('PAY-01','진료비 수납','미수납 내역 조회','숫자 입력값','실제 조회는 차트번호 기준. 환자가 유일할 때 고정 진료비 반환','총 15,400원 / 공단 10,000원 / 본인 5,400원 표시','화면 문구의 주민번호·휴대폰 조회는 구현과 불일치','모의 구현','MobileReceive.handleSearchUnpaid; KioskBizService.getUnpaidItem');
f('PAY-02','진료비 수납','결제수단 선택','CARD, KAKAO_PAY, TOSS','1개 선택, 기본 CARD. 최종 금액 표시','결제 요청 전송','실제 PG 또는 간편결제 연결 없음','모의 구현','MobileReceive.tsx');
f('PAY-03','진료비 수납','결제 승인·완료 표시','token, chartNo, amount, payMethod','유효 세션 확인 후 임의 8자리 승인번호와 현재 시각 반환','완료 화면과 승인번호·금액 표시, 세션 완료','실승인·수납 DB 반영·결제취소 구현 없음','모의 구현','KioskBizService.processPayment; ReceiveController');
f('DOC-01','서류 출력','진료일 조회','token, chartNo','sp_Select_PAOSUNAB_Receipt의 수납일자를 조회. 날짜 표준화·중복 제거·최신순 정렬','진료일 목록 표시','세션 오류 401, 차트 오류 400, DB/날짜 형식 오류 503','구현','KioskBizService.getVisitDates; KioskReceiptRepository.findVisitDates');
f('DOC-02','서류 출력','연도·진료일 선택','연도, 날짜 체크박스','서울 기준 현재 연도 기본값. 개별/전체 선택. 연도 변경 시 선택 초기화','1개 이상 선택하면 서류 선택 활성화','로딩·실패·내역 없음 구분, 실패 시 다시 불러오기','구현','VisitDateSelection.tsx');
f('DOC-03','서류 출력','서류 종류 선택','영수증 / 영수증 및 세부내역서','영수증 기본 포함, 2가지 유형 중 선택','선택 날짜·서류 유형 표시','인쇄 실행 버튼 비활성. 출력 API 없음','부분 구현','VisitDateSelection.tsx');
f('SET-01','환경설정','환경설정 조회·저장','키오스크 환경 설정 진입','서버 설정 조회 후 편집·전체 PUT 저장. 마지막 저장 우선','저장 완료 안내 및 파일 영속화','최초 조회 성공 전 저장 차단. 저장 실패 안내','구현','MobileSettings.tsx; KioskSettingsService; SETTINGS.md');
f('SET-02','환경설정','병원명·테마 설정','hospitalName, themeColor','병원명 최대 200자. orange/green/blue/purple 선택','키오스크·모바일 제목과 색상 적용','서버 허용값 외 입력은 400','구현','KioskSettings.java; frontend services/settings.ts');
f('SET-03','환경설정','접수 대상·주소 정책','patientType, skipAddress','ALL 또는 EXISTING_ONLY. skipAddress 기본 false','모바일 신환 화면 정책 반영','신환 대상 제한은 화면 수준','구현','KioskSettings.java; MobileReceipt.tsx');
f('SET-04','환경설정','접수 담당자 설정','직원 목록, receiptUserId','ID 최대 20자. 접수 프로시저 담당자로 전달. 비어 있으면 서버 설정값 사용','접수 담당자 저장·반영','목록 로딩·오류 중 선택 차단 및 재조회 제공','구현','MobileSettings.tsx; KioskReceiptRepository.save');
f('SET-05','환경설정','수납 담당자 설정','paymentUserId','ID 최대 30자로 공통 설정 저장','설정값 유지','모의 결제 서비스에 담당자 반영 없음','부분 구현','KioskSettings.java; MobileSettings.tsx; KioskBizService.processPayment');
f('SET-06','환경설정','서버 프린터 조회·선택','서버 프린터 목록, printerName','서버 실행 계정이 볼 수 있는 프린터 조회. 이름 최대 255자 저장','기본 프린터 표시·선택값 유지','목록 조회 실패 503. 선택/저장은 인쇄를 실행하지 않음','구현','KioskSettingsController.printers; SETTINGS.md');
f('SET-07','환경설정','다중 기기 설정 동기화','서버 공통 설정','정상 연결 시 5초 주기, 화면 복귀·네트워크 복구 시 갱신','일반 화면에 최신 설정 반영','오류 시 마지막값/최초 기본값 유지. 편집 폼은 자동 덮어쓰지 않음','구현','frontend services/settings.ts; SETTINGS.md');
f('COM-02','공통','모바일 키보드·화면 대응','화면 크기, 입력 포커스','visualViewport 높이 반영 및 키보드 종료 후 스크롤 복원','모바일 입력 화면 영역 유지','핀치 확대·주소검색 화면은 별도 예외 처리','구현','App.tsx useMobileViewport');

const apis=[
['API-01','POST','/api/qr/session','kioskId','success, data, mobileUrl','공용 QR 발급','없음','QR-01'],
['API-02','POST','/api/qr/mobile-session','qrToken','success, data','잘못된 QR 400','공용 QR','QR-03'],
['API-03','POST','/api/qr/continue','token','success, data','이어가기 불가 400','이전 업무 토큰','QR-04'],
['API-04','GET','/api/qr/validate','query: token','success, data 또는 code','완료는 HTTP 200 + SESSION_COMPLETED, 만료 400','업무 토큰','QR-05'],
['API-05','POST','/api/qr/test-session','query: seconds (기본 10)','success, data, mobileUrl','테스트용 세션 발급. 일반 업무 API와 분리 운영 필요','없음','QR-05'],
['API-06','POST','/api/receipt/patient-search','searchType: JUMIN/HP, searchValue','success, isNew, isMultiple, data, patients','방식 오류 400, DB 오류 503','토큰 검사 없음','PAT-01'],
['API-07','POST','/api/receipt/check-duplicate','token, juminNo, hpNo','duplicateJumin, duplicatePhone','만료 401, 형식 400, DB 오류 503','업무 토큰','NEW-05'],
['API-08','POST','/api/receipt/submit','token, chartNo, name, symptom','success, message, receiptNo, waitingNum, receiptTime','만료 400. 업무 실패는 200 + success=false. 번호 두 필드는 현재 빈 문자열','업무 토큰','REC-01'],
['API-09','POST','/api/receipt/new-patient','token, name, juminNo, hpNo, address, addressDetail, postalCode, privacyAgree, marketingAgree, signatureBase64','success, persisted, message, chartNo','입력 400, 세션 401, 중복/저장상태 409, DB 503','업무 토큰','NEW-09'],
['API-10','POST','/api/receipt/visit-dates','token, chartNo','날짜 문자열 배열 YYYY-MM-DD','입력 400, 세션 401, DB/형식 503','업무 토큰','DOC-01'],
['API-11','GET','/api/receive/unpaid/{chartNo}','path: chartNo','success, data: 진료비 항목','없음/차트 비유일 404. 실제 금액 조회 아님','토큰 검사 없음','PAY-01'],
['API-12','POST','/api/receive/pay','token, chartNo, amount, payMethod','success, message, apprNo, apprDate, amount','세션 만료 400. 승인 결과는 모의값','업무 토큰','PAY-03'],
['API-13','GET','/api/settings','없음','KioskSettings 전체','Cache-Control: no-store','관리자 인증 없음','SET-01'],
['API-14','PUT','/api/settings','KioskSettings 전체','저장한 KioskSettings','유효성 오류 400, 저장 실패 500','관리자 인증 없음','SET-01'],
['API-15','GET','/api/settings/receipt-users','없음','배열: id, name','DB 오류 503','관리자 인증 없음','SET-04'],
['API-16','GET','/api/settings/printers','없음','배열: name, isDefault','프린터 조회 실패 503','관리자 인증 없음','SET-06']
];
const checks=[
['V-01','QR-03','동일 QR을 서로 다른 휴대폰에서 열기','휴대폰별 다른 업무 토큰 발급','미실행'],
['V-02','QR-05','만료 토큰과 완료 토큰으로 접수 제출','업무 요청 거부, 성공으로 표시하지 않음','미실행'],
['V-03','PAT-01','환자 0명/1명/복수 및 DB 오류 각각 조회','신환/확인/선택/오류로 정확하게 분기','미실행'],
['V-04','REC-02','접수 프로시저 1/100/기타 반환 및 DB 오류','성공/당일중복/실패/저장확인 안내 구분','미실행'],
['V-05','NEW-05','주민번호 또는 전화번호 중복 및 조회 장애','동의 단계 또는 최종 저장 진입 차단','미실행'],
['V-06','NEW-04','skipAddress ON/OFF로 신환 등록','ON 주소 빈값 저장, OFF 기본주소 필수','미실행'],
['V-07','NEW-07','미서명·잘못된 PNG·초과 크기 제출','서버에서 저장 거부','미실행'],
['V-08','NEW-08','불가능한 생일·미래 생일·구분값 0/9 제출','유효성 오류로 저장 거부','미실행'],
['V-09','NEW-09','환자/서명/접수 저장 단계별 오류 발생','트랜잭션 롤백 및 세션 미완료 확인','미실행'],
['V-10','DOC-02','연도 변경·전체선택·빈목록·조회 실패','선택 초기화, 버튼 상태 및 재시도 동작 확인','미실행'],
['V-11','SET-07','태블릿 A에서 설정 저장 후 B·휴대폰 확인','정상 연결 시 약 5초 내 반영, 서버 재시작 후 유지','미실행'],
['V-12','PAY-03','실제 운영 수납 연계 검토','현재 모의 승인임을 확인. 실승인·금액 검증·수납 저장 추가 필요','미실행'],
['V-13','DOC-03','서류 선택 후 인쇄 단계 확인','현재 버튼 비활성. 출력 생성·전송 구현 추가 필요','미실행'],
['V-14','NEW-01','EXISTING_ONLY에서 신환 API 직접 호출 검토','서버 patientType 정책 검사 추가 여부 결정','미실행'],
['V-15','SET-01','설정 API 및 환자 조회 접근 정책 검토','관리자 인증 및 환자 접근 제어 범위 결정','미실행']
];
function sheet(name,title,headers,data,widths){
 const s=wb.worksheets.add(name); s.showGridLines=false;
 s.getRange('A2').values=[[title]]; s.getRange('A2').format.font={name:'Malgun Gothic',size:15,bold:true,color:'#17365D'};
 s.getRangeByIndexes(4,0,1,headers.length).values=[headers];
 s.getRangeByIndexes(5,0,data.length,headers.length).values=data;
 const r=s.getRangeByIndexes(4,0,data.length+1,headers.length);
 r.format.font={name:'Malgun Gothic',size:10,color:'#243746'}; r.format.wrapText=true;r.format.verticalAlignment='center';
 widths.forEach((w,i)=>s.getRangeByIndexes(0,i,data.length+5,1).format.columnWidth=w);
 const h=s.getRangeByIndexes(4,0,1,headers.length); h.format.fill='#17365D';h.format.font={name:'Malgun Gothic',size:10,bold:true,color:'#FFFFFF'};h.format.horizontalAlignment='center';h.format.rowHeight=30;
 for(let i=0;i<data.length;i++){const row=s.getRangeByIndexes(i+5,0,1,headers.length); row.format.rowHeight=Math.max(48,...data[i].map((v,j)=>Math.ceil(String(v).length/(widths[j]*0.54))*15+12)); if(i%2===0)row.format.fill='#EEF3F8';}
 const table=s.tables.add(`A5:${String.fromCharCode(64+headers.length)}${data.length+5}`,true,'Table'+wb.worksheets.items.length);table.showFilterButton=true;
 s.freezePanes.freezeRows(5); s.freezePanes.freezeColumns(2);return s;
}
sheet('문서 개요','모바일 키오스크 기능명세서',['항목','내용'],[
 ['프로젝트','MobileKiosk_Web'],['작성 기준','2026-11-09 / 현재 저장소 구현 기준 / 버전 1.0'],['문서 범위','태블릿 QR, 모바일 환자 조회·접수·신환 등록·수납·서류 선택, 서버 공통 설정'],['구현 상태 정의','구현: 해당 처리 코드 존재 / 부분 구현: 일부 단계만 구현 / 모의 구현: 고정 데이터 또는 가상 승인 사용'],['검증 범위','소스코드 정적 분석 기준. 실제 DB·PG·프린터 통합 실행 및 검수 시나리오는 수행하지 않음.'],['주요 업무 흐름','QR 스캔 → 메뉴 선택 → 환자 확인 → 접수 또는 신환 등록 / 모의 수납 / 서류 선택'],['수납 제한','미수납 금액은 고정값이며 결제는 임의 승인번호 반환. 실제 PG 승인·수납 저장 없음.'],['출력 제한','진료일·서류 종류 선택과 서버 프린터 설정 구현. 실제 인쇄 기능은 미구현.'],['환자 조회 의미','주민번호·전화번호로 DB 환자를 찾는 기능이며 별도 본인 인증 서비스 연동은 없음.'],['운영 확인 사항','서버 설정 API 관리자 인증 없음. 신환 대상 제한의 서버 검증, API 주소·모바일 포트 설정화 검토 필요.'],['근거 표기','기능명세의 근거 열은 코드 파일명과 메서드. API 명세는 backend controller의 실제 매핑 기준.'],['기술 구성','React·TypeScript 프런트엔드, Spring Boot 백엔드, SQL Server 저장 프로시저 연계'],['기능 수',rows.length],['API 수',apis.length]
],[26,118]);
sheet('기능명세','기능별 입력·처리·예외 명세',['기능 ID','업무 영역','기능명','입력·시작 조건','처리 규칙','출력·후속 처리','예외·제약','구현 상태','코드 근거'],rows,[13,17,25,38,61,45,55,16,52]);
sheet('API 명세','서버 API 계약',['API ID','방식','경로','요청 항목','응답 항목','오류·주의사항','접근 조건','관련 기능'],apis,[13,10,40,65,47,60,24,15]);
sheet('검수 항목','기능 검수 시나리오',['검수 ID','관련 기능','검수 조건','기대 결과·확인 사항','실행 상태'],checks,[13,15,57,80,16]);
wb.recalculate();
console.log((await wb.inspect({kind:'table',range:'기능명세!A5:C9',include:'values',tableMaxRows:5,tableMaxCols:3})).ndjson);
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?',options:{useRegex:true,maxResults:10}})).ndjson);
for(const [name,range] of [['문서 개요','A1:B10'],['기능명세','A1:D10'],['API 명세','A1:D9'],['검수 항목','A1:E9']]){const p=await wb.render({sheetName:name,range,scale:1,format:'png'});await fs.writeFile(`${out}/${name}.png`,new Uint8Array(await p.arrayBuffer()));}
await (await SpreadsheetFile.exportXlsx(wb)).save(`${out}/MobileKiosk_기능명세서.xlsx`);
console.log(JSON.stringify({features:rows.length,apis:apis.length,checks:checks.length,output:`${out}/MobileKiosk_기능명세서.xlsx`}));
