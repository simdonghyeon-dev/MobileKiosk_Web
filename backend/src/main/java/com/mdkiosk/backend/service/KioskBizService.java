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
import java.util.List;
import java.util.Random;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class KioskBizService {

    private final PatientRepository patientRepository;
    private final Random random = new Random();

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
            log.error("MSSQL 환자 조회 오류: {}", e.getMessage(), e);
        }

        // DB에 결과가 없는 경우, 신규 환자 정보 생성이 필요한 조건이면 신규 환자 객체 리턴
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
            log.error("MSSQL 차트번호 조회 오류: {}", e.getMessage(), e);
        }

        if (found == null) {
            return null;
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
