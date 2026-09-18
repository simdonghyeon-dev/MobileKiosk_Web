package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.*;
import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class KioskBizService {

    private final PatientRepository patientRepository;
    private final Random random = new Random();

    private final List<Patient> mockPatients = Arrays.asList(
            Patient.builder().chartNo("10001").name("강두팔").juminNo("870429-1234567").birthDate("1987-04-29").hpNo("010-1234-1111").address("경기도 수원시 장안구 수일로123번길 115 (송죽동, 갑을원유황오리)").isNew(false).recentDept("내과").build(),
            Patient.builder().chartNo("10002").name("강아지").juminNo("000209-2234567").birthDate("2000-02-09").hpNo("010-1234-1111").address("서울특별시 강남구 테헤란로 123").isNew(false).recentDept("정형외과").build(),
            Patient.builder().chartNo("10003").name("강아지").juminNo("880226-2234567").birthDate("1988-02-26").hpNo("010-1234-1111").address("경기도 성남시 분당구 판교역로 55").isNew(false).recentDept("이비인후과").build(),
            Patient.builder().chartNo("10004").name("김대히").juminNo("750505-1234567").birthDate("1975-05-05").hpNo("010-1234-1111").address("인천광역시 부평구 부평대로 77").isNew(false).recentDept("내과").build(),
            Patient.builder().chartNo("10005").name("박강현").juminNo("890502-1234567").birthDate("1989-05-02").hpNo("010-1234-1111").address("서울특별시 마포구 월드컵북로 99").isNew(false).recentDept("피부과").build(),
            Patient.builder().chartNo("10006").name("박은태").juminNo("820101-1234567").birthDate("1982-01-01").hpNo("010-1234-1111").address("경기도 용인시 수지구 포은대로 10").isNew(false).recentDept("내과").build(),
            Patient.builder().chartNo("10007").name("심").juminNo("001223-2234567").birthDate("2000-12-23").hpNo("010-1234-1111").address("서울특별시 서초구 반포대로 33").isNew(false).recentDept("소아과").build(),
            Patient.builder().chartNo("10008").name("심동현").juminNo("001223-1234567").birthDate("2000-12-23").hpNo("010-1234-1111").address("경기도 고양시 일산동구 중앙로 12").isNew(false).recentDept("내과").build(),
            Patient.builder().chartNo("10009").name("홍길동").juminNo("900101-1234567").birthDate("1990-01-01").hpNo("010-9876-5432").address("서울특별시 종로구 세종대로 1").isNew(false).recentDept("내과").build()
    );

    public List<Patient> searchPatients(PatientSearchRequest req) {
        String val = req.getSearchValue() != null ? req.getSearchValue().replace("-", "") : "";

        try {
            List<PatientEntity> dbResults = List.of();
            if ("JUMIN".equals(req.getSearchType())) {
                dbResults = patientRepository.searchByJuminNoPrefix(val);
            } else if ("HP".equals(req.getSearchType())) {
                dbResults = patientRepository.searchByHpNo(val, val);
            }

            if (dbResults != null && !dbResults.isEmpty()) {
                return dbResults.stream()
                        .map(PatientEntity::toDto)
                        .collect(Collectors.toList());
            }
        } catch (Exception e) {
            log.warn("MSSQL 환자 조회 중 오류 발생 (목업 데이터로 대체): {}", e.getMessage());
        }

        // DB 조회 결과 없는 경우 목업 데이터 fallback 검색
        if ("JUMIN".equals(req.getSearchType())) {
            List<Patient> list = mockPatients.stream()
                    .filter(p -> p.getJuminNo().replace("-", "").startsWith(val))
                    .collect(Collectors.toList());
            if (!list.isEmpty()) return list;
        } else if ("HP".equals(req.getSearchType())) {
            List<Patient> list = mockPatients.stream()
                    .filter(p -> p.getHpNo().replace("-", "").endsWith(val) || p.getHpNo().replace("-", "").equals(val))
                    .collect(Collectors.toList());
            if (!list.isEmpty()) return list;
        }

        // 조회 결과 없는 경우 단일 환자 생성 또는 비어있는 리스트 리턴
        if (req.getName() != null && !req.getName().trim().isEmpty()) {
            Patient newP = Patient.builder()
                    .chartNo("NEW" + (1000 + random.nextInt(9000)))
                    .name(req.getName())
                    .juminNo(req.getSearchValue())
                    .birthDate("2000-01-01")
                    .hpNo("HP".equals(req.getSearchType()) ? req.getSearchValue() : "010-0000-0000")
                    .address("주소 정보 없음")
                    .isNew(true)
                    .recentDept("신규접수")
                    .build();
            return List.of(newP);
        }

        return List.of();
    }

    public Patient searchPatient(PatientSearchRequest req) {
        List<Patient> list = searchPatients(req);
        return list.isEmpty() ? null : list.get(0);
    }

    public ReceiptResult saveReceipt(ReceiptRequest req) {
        String waitingNo = String.valueOf(10 + random.nextInt(90));
        String receiptNo = "RCP" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));

        return ReceiptResult.builder()
                .success(true)
                .message(req.getName() + " 님의 " + req.getDeptName() + " 접수가 정상적으로 완료되었습니다.")
                .receiptNo(receiptNo)
                .waitingNum(waitingNo)
                .receiptTime(LocalDateTime.now())
                .build();
    }

    public UnpaidItem getUnpaidItem(String chartNo) {
        Patient found = null;
        try {
            found = patientRepository.findById(chartNo)
                    .map(PatientEntity::toDto)
                    .orElse(null);
        } catch (Exception e) {
            log.warn("MSSQL 차트번호 조회 오류 (목업데이터대체): {}", e.getMessage());
        }

        if (found == null) {
            found = mockPatients.stream()
                    .filter(p -> p.getChartNo().equals(chartNo) || p.getHpNo().replace("-", "").endsWith(chartNo))
                    .findFirst().orElse(mockPatients.get(0));
        }

        return UnpaidItem.builder()
                .chartNo(found.getChartNo())
                .patientName(found.getName())
                .date(LocalDate.now().toString())
                .deptName("내과 진료비")
                .totalAmt(15400)
                .insuranceAmt(10000)
                .patientAmt(5400)
                .status("UNPAID")
                .build();
    }

    public PaymentResult processPayment(PaymentRequest req) {
        String apprNo = String.valueOf(10000000 + random.nextInt(90000000));
        String apprDate = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));

        return PaymentResult.builder()
                .success(true)
                .message("결제가 정상적으로 완료되었습니다.")
                .apprNo(apprNo)
                .apprDate(apprDate)
                .amount(req.getAmount())
                .build();
    }
}
