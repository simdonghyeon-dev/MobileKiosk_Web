package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.NewPatientReceiptRequest;
import com.mdkiosk.backend.repository.NewPatientProcedureRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class NewPatientReceiptService {
    private final KioskBizService bizService;
    private final NewPatientPersistenceService persistence;

    public String submit(NewPatientReceiptRequest req) {
        prepareReceipt(req);
        byte[] signature = decodeSignature(req.getSignatureBase64());
        return persistence.save(patientParameters(req), signature, req.isMarketingAgree() ? "1" : "2");
    }

    public void prepareReceipt(NewPatientReceiptRequest req) {
        if (req.getName() == null || req.getName().isBlank() || req.getName().trim().length() > 30
                || req.getAddress() == null || req.getAddress().isBlank() || req.getAddress().trim().length() > 100
                || (req.getAddressDetail() != null && req.getAddressDetail().trim().length() > 100)) {
            throw new IllegalArgumentException("성함과 주소를 정확히 입력해주세요. (성함 30자, 주소 각 100자 이내)");
        }
        if (!req.isPrivacyAgree()) throw new IllegalArgumentException("필수 개인정보 동의가 필요합니다.");
        decodeSignature(req.getSignatureBase64());
        patientParameters(req); // Validate the date and number before any database access.
        var duplicate = bizService.checkPatientDuplicate(req.getJuminNo(), req.getHpNo());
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
        NewPatientProcedureRepository.PATIENT_PARAMETERS.forEach(key -> p.put(key, ""));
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
}
