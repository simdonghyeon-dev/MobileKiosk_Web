package com.mdkiosk.backend.service;

import com.mdkiosk.backend.repository.NewPatientProcedureRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

/** All four legacy writes share the same Spring transaction. */
@Service
@RequiredArgsConstructor
public class NewPatientPersistenceService {
    private final NewPatientProcedureRepository procedures;
    private final KioskReceiptRepository receipts;

    @Transactional
    public String save(Map<String, Object> patientParameters, byte[] signature, String marketingCode) {
        procedures.validatePatientParameters(patientParameters);
        if (signature == null || signature.length == 0 || marketingCode == null || marketingCode.isBlank()) {
            throw new IllegalArgumentException("서명과 마케팅 동의 코드가 필요합니다.");
        }
        var parameters = new LinkedHashMap<>(patientParameters);
        String hospital = (String) parameters.get("HOSPCODE");
        String name = (String) parameters.get("PTNTNAME");
        if (hospital == null || hospital.isBlank() || name == null || name.isBlank() || name.length() > 30) {
            throw new IllegalArgumentException("병원코드와 접수 가능한 환자명(30자 이내)이 필요합니다.");
        }
        String chart = procedures.allocateChart(hospital);
        if (chart == null || chart.isBlank() || chart.length() > 13) {
            throw new IllegalStateException("차트번호를 생성할 수 없습니다. 데스크에서 확인해주세요.");
        }
        parameters.put("PTNTIDNO", chart);
        var now = LocalDateTime.now(ZoneId.of("Asia/Seoul"));
        // Preserve the order in the supplied C# caller.
        procedures.saveSignature(hospital, chart, now.format(DateTimeFormatter.BASIC_ISO_DATE),
                now.format(DateTimeFormatter.ofPattern("HHmmss")), signature, marketingCode);
        procedures.savePatient(parameters);
        // The legacy scalar's success convention is not documented; verify the row instead.
        if (!procedures.patientExists(hospital, chart)) {
            throw new IllegalStateException("환자 정보가 저장되지 않았습니다. 데스크에서 확인해주세요.");
        }
        int code = receipts.save(chart, name, "진료 접수");
        if (code != 1) {
            throw new IllegalStateException(code == 100
                    ? "오늘 이미 접수된 환자입니다. 데스크에서 확인해주세요."
                    : "접수 저장에 실패했습니다. 데스크에서 확인해주세요.");
        }
        return chart;
    }
}
