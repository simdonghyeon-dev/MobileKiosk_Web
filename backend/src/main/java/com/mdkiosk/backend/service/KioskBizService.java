package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.PatientDto.Patient;
import com.mdkiosk.backend.dto.PatientDto.PatientSearchRequest;
import com.mdkiosk.backend.dto.PatientDto.PatientDuplicateResult;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptDto.NewPatientReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptResult;
import com.mdkiosk.backend.dto.PaymentDto.UnpaidItem;
import com.mdkiosk.backend.dto.PaymentDto.PaymentRequest;
import com.mdkiosk.backend.dto.PaymentDto.PaymentResult;
import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.transaction.annotation.Transactional;
import java.time.ZoneId;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import java.util.Random;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class KioskBizService {

    private final PatientRepository patientRepository;
    private final KioskSettingsService settingsService;
    private final KioskReceiptRepository kioskReceiptRepository;
    private final Random random = new Random();

    public List<String> getVisitDates(String chartNo) {
        if (chartNo == null || chartNo.isBlank() || chartNo.length() > 13) {
            throw new IllegalArgumentException("유효한 차트번호가 필요합니다.");
        }
        return kioskReceiptRepository.findVisitDates(chartNo).stream()
                .map(value -> {
                    try {
                        String date = value == null ? "" : value.trim();
                        return (date.matches("[0-9]{8}")
                                ? LocalDate.parse(date, DateTimeFormatter.BASIC_ISO_DATE)
                                : LocalDate.parse(date)).toString();
                    } catch (java.time.DateTimeException e) {
                        throw new IllegalStateException("진료일자 형식을 확인하지 못했습니다.", e);
                    }
                }).distinct().sorted(java.util.Comparator.reverseOrder()).toList();
    }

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
        if (chartNo == null || chartNo.isBlank() || chartNo.length() > 13) {
            throw new IllegalArgumentException("유효한 차트번호가 필요합니다.");
        }
        List<PatientEntity> matches = patientRepository.findByChartNo(chartNo);
        // Chart numbers can repeat across hospitals; never select an arbitrary patient.
        if (matches.size() != 1) return null;
        Patient found = matches.get(0).toDto();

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

    @Transactional
    public String submitNewPatient(NewPatientReceiptRequest req) {
        prepareReceipt(req);
        byte[] signature = decodeSignature(req.getSignatureBase64());
        return saveNewPatient(patientParameters(req), signature, req.isMarketingAgree() ? "1" : "2");
    }

    private void prepareReceipt(NewPatientReceiptRequest req) {
        boolean skipAddress = settingsService.get().skipAddress();
        if (skipAddress) {
            req.setAddress("");
            req.setAddressDetail("");
            req.setPostalCode("");
        }
        if (req.getName() == null || req.getName().isBlank() || req.getName().trim().length() > 30
                || (!skipAddress && (req.getAddress() == null || req.getAddress().isBlank()))
                || (req.getAddress() != null && req.getAddress().trim().length() > 100)
                || (req.getAddressDetail() != null && req.getAddressDetail().trim().length() > 100)) {
            throw new IllegalArgumentException("성함과 주소를 정확히 입력해주세요. (성함 30자, 주소 각 100자 이내)");
        }
        if (!req.isPrivacyAgree()) throw new IllegalArgumentException("필수 개인정보 동의가 필요합니다.");
        decodeSignature(req.getSignatureBase64());
        patientParameters(req); // Validate the date and number before any database access.
        var duplicate = checkPatientDuplicate(req.getJuminNo(), req.getHpNo());
        if (duplicate.duplicateJumin() || duplicate.duplicatePhone()) {
            throw new IllegalStateException("동일한 주민등록번호 또는 전화번호가 등록되어 있습니다. 데스크로 방문해주세요.");
        }
    }

    Map<String, Object> patientParameters(NewPatientReceiptRequest req) {
        String rrn = req.getJuminNo() == null ? "" : req.getJuminNo().replace("-", "").trim();
        String phone = req.getHpNo() == null ? "" : req.getHpNo().replace("-", "").trim();
        if (!rrn.matches("[0-9]{6}[1-8][0-9]{6}") || !phone.matches("[0-9]{11}")) {
            throw new IllegalArgumentException("주민등록번호와 전화번호를 정확히 입력해주세요.");
        }
        int kind = rrn.charAt(6) - '0';
        int century = (kind == 1 || kind == 2 || kind == 5 || kind == 6) ? 1900 : 2000;
        LocalDate birth;
        try {
            birth = LocalDate.of(century + Integer.parseInt(rrn.substring(0, 2)),
                    Integer.parseInt(rrn.substring(2, 4)), Integer.parseInt(rrn.substring(4, 6)));
        } catch (java.time.DateTimeException e) {
            throw new IllegalArgumentException("주민등록번호의 생년월일을 확인해주세요.");
        }
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        if (birth.isAfter(today)) throw new IllegalArgumentException("생년월일은 미래일 수 없습니다.");
        var p = new LinkedHashMap<String, Object>();
        KioskReceiptRepository.PATIENT_PARAMETERS.forEach(key -> p.put(key, ""));
        for (String key : new String[]{"PTNTROOM", "PTNTPOINT", "PTNTVISIT", "PTNTVISSUB"}) p.put(key, 0);
        p.put("PTNTPHOTO", null); // PatientInfo.Init default; no desktop resource image on the web.
        p.put("HOSPCODE", "A1");
        p.put("PTNTNAME", req.getName().trim());
        p.put("PTNTRRNF", rrn.substring(0, 6));
        p.put("PTNTRRNS", rrn.substring(6));
        p.put("PTNTSEXX", kind % 2 == 0 ? "F" : "M");
        p.put("PTNTBITH", birth.format(DateTimeFormatter.BASIC_ISO_DATE));
        p.put("PTNTMOBL", phone.substring(0, 3) + "-" + phone.substring(3, 7) + "-" + phone.substring(7));
        p.put("PTNTMAIN", kind >= 5 ? "B" : "A");
        p.put("PTNTADDR1", req.getAddress().trim());
        p.put("PTNTADDR2", req.getAddressDetail() == null ? "" : req.getAddressDetail().trim());
        p.put("PTNTZIPF", req.getPostalCode() == null ? "" : req.getPostalCode().trim());
        p.put("PTNTFTDT", today.format(DateTimeFormatter.BASIC_ISO_DATE));
        p.put("PTNTLTDT", today.format(DateTimeFormatter.BASIC_ISO_DATE));
        p.put("REGUSER", "KIOSK");
        p.put("ENKEY", "@Imedic");
        return p;
    }

    private byte[] decodeSignature(String data) {
        String prefix = "data:image/png;base64,";
        if (data == null || !data.startsWith(prefix) || data.length() > 2_000_000) {
            throw new IllegalArgumentException("유효한 전자서명을 작성해주세요.");
        }
        try {
            byte[] bytes = Base64.getDecoder().decode(data.substring(prefix.length()));
            byte[] pngHeader = {(byte)137, 80, 78, 71, 13, 10, 26, 10};
            if (bytes.length <= pngHeader.length) throw new IllegalArgumentException();
            for (int i = 0; i < pngHeader.length; i++) {
                if (bytes[i] != pngHeader[i]) throw new IllegalArgumentException();
            }
            return bytes;
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("전자서명 형식이 올바르지 않습니다. 다시 서명해주세요.");
        }
    }

    String saveNewPatient(Map<String, Object> patientParameters, byte[] signature, String marketingCode) {
        kioskReceiptRepository.validatePatientParameters(patientParameters);
        if (signature == null || signature.length == 0 || marketingCode == null || marketingCode.isBlank()) {
            throw new IllegalArgumentException("서명과 마케팅 동의 코드가 필요합니다.");
        }
        var parameters = new LinkedHashMap<>(patientParameters);
        String hospital = (String) parameters.get("HOSPCODE");
        String name = (String) parameters.get("PTNTNAME");
        if (hospital == null || hospital.isBlank() || name == null || name.isBlank() || name.length() > 30) {
            throw new IllegalArgumentException("병원코드와 접수 가능한 환자명(30자 이내)이 필요합니다.");
        }
        String chart = kioskReceiptRepository.allocateChart(hospital);
        if (chart == null || chart.isBlank() || chart.length() > 13) {
            throw new IllegalStateException("차트번호를 생성할 수 없습니다. 데스크에서 확인해주세요.");
        }
        parameters.put("PTNTIDNO", chart);
        var now = LocalDateTime.now(ZoneId.of("Asia/Seoul"));
        // Preserve the order in the supplied C# caller.
        kioskReceiptRepository.saveSignature(hospital, chart, now.format(DateTimeFormatter.BASIC_ISO_DATE),
                now.format(DateTimeFormatter.ofPattern("HHmmss")), signature, marketingCode);
        kioskReceiptRepository.savePatient(parameters);
        // The legacy scalar's success convention is not documented; verify the row instead.
        if (!kioskReceiptRepository.patientExists(hospital, chart)) {
            throw new IllegalStateException("환자 정보가 저장되지 않았습니다. 데스크에서 확인해주세요.");
        }
        int code = kioskReceiptRepository.save(chart, name, "진료 접수");
        if (code != 1) {
            throw new IllegalStateException(code == 100
                    ? "오늘 이미 접수된 환자입니다. 데스크에서 확인해주세요."
                    : "접수 저장에 실패했습니다. 데스크에서 확인해주세요.");
        }
        return chart;
    }
}
