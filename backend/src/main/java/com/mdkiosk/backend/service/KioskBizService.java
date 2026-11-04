package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.*;
import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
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
    private final KioskReceiptRepository kioskReceiptRepository;
    private final Random random = new Random();

    public PatientDuplicateResult checkPatientDuplicate(String juminNo, String hpNo) {
        String jumin = juminNo == null ? "" : juminNo.replaceAll("[-\\s]", "");
        String phone = hpNo == null ? "" : hpNo.replaceAll("[-\\s]", "");
        if (!jumin.matches("[0-9]{13}") || !phone.matches("[0-9]{11}")) {
            throw new IllegalArgumentException("주민등록번호 13자리와 전화번호 11자리를 정확히 입력해주세요.");
        }
        // Let DB failures propagate: a failed lookup must never mean 'no duplicate'.
        return new PatientDuplicateResult(
                !patientRepository.searchByJuminNo(jumin).isEmpty(),
                !patientRepository.searchByHpNo(phone).isEmpty());
    }

    public List<Patient> searchPatients(PatientSearchRequest req) {
        String val = req.getSearchValue() != null ? req.getSearchValue().replace("-", "") : "";

        List<PatientEntity> dbResults;
        if ("JUMIN".equals(req.getSearchType())) {
            dbResults = patientRepository.searchByJuminNo(val);
        } else if ("HP".equals(req.getSearchType())) {
            dbResults = patientRepository.searchByHpNo(val);
        } else {
            throw new IllegalArgumentException("지원하지 않는 환자 조회 방식입니다.");
        }
        // Database failures propagate to the API; only a successful empty query means no patient.
        return dbResults.stream().map(PatientEntity::toDto).collect(Collectors.toList());
    }

    public Patient searchPatient(PatientSearchRequest req) {
        List<Patient> list = searchPatients(req);
        return list.isEmpty() ? null : list.get(0);
    }

    public ReceiptResult saveReceipt(ReceiptRequest req) {
        if (req.getChartNo() == null || req.getChartNo().isBlank() || req.getChartNo().length() > 13) {
            return receiptResult(false, "유효한 차트번호가 필요합니다.");
        }
        try {
            var patients = patientRepository.findByChartNo(req.getChartNo());
            if (patients.size() != 1) {
                return receiptResult(false, "환자 차트가 없거나 중복됩니다. 신환은 먼저 원무에서 환자 등록을 진행해 주세요.");
            }
            String name = patients.get(0).getName();
            String memo = req.getSymptom() == null ? "" : req.getSymptom();
            if (name == null || name.length() > 30 || memo.length() > 500) {
                return receiptResult(false, "환자명 또는 메모가 접수 프로시저의 허용 길이를 초과합니다.");
            }
            int result = kioskReceiptRepository.save(req.getChartNo(), name, memo);
            return switch (result) {
                case 1 -> receiptResult(true, name + " 님의 접수가 정상적으로 완료되었습니다.");
                case 100 -> receiptResult(false, "오늘 이미 접수된 환자입니다. 원무에 확인해 주세요.");
                default -> receiptResult(false, "접수를 저장하지 못했습니다. 원무에 확인해 주세요.");
            };
        } catch (org.springframework.dao.DataAccessException e) {
            log.error("접수 DB 처리 실패: {}", e.getClass().getSimpleName());
            return receiptResult(false, "접수 결과를 확인하지 못했습니다. 재시도 전에 원무에 접수 여부를 확인해 주세요.");
        }
    }

    private ReceiptResult receiptResult(boolean success, String message) {
        return ReceiptResult.builder().success(success).message(message)
                .receiptNo("").waitingNum("").receiptTime(LocalDateTime.now()).build();
    }

    public UnpaidItem getUnpaidItem(String chartNo) {
        Patient found = null;
        try {
            List<PatientEntity> matches = patientRepository.findByChartNo(chartNo);
            // Chart numbers can repeat across hospitals; never select an arbitrary patient.
            if (matches.size() != 1) return null;
            found = matches.get(0).toDto();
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
