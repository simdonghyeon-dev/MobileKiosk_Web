package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.Patient;
import com.mdkiosk.backend.dto.PatientDuplicateRequest;
import com.mdkiosk.backend.dto.PatientSearchRequest;
import com.mdkiosk.backend.dto.ReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptResult;
import com.mdkiosk.backend.service.KioskBizService;
import com.mdkiosk.backend.service.QrSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/receipt")
@RequiredArgsConstructor
public class ReceiptController {

    private final KioskBizService bizService;
    private final QrSessionService qrService;

    @PostMapping("/check-duplicate")
    public ResponseEntity<?> checkDuplicate(@RequestBody PatientDuplicateRequest req) {
        if (!qrService.validateToken(req.token())) {
            return ResponseEntity.status(401).body(Map.of(
                    "message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."));
        }
        try {
            return ResponseEntity.ok().header("Cache-Control", "no-store")
                    .body(bizService.checkPatientDuplicate(req.juminNo(), req.hpNo()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (org.springframework.dao.DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of(
                    "message", "등록 정보 중복 여부를 확인하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요."));
        }
    }

    @PostMapping("/patient-search")
    public ResponseEntity<?> searchPatient(@RequestBody PatientSearchRequest req) {
        List<Patient> patients;
        try {
            patients = bizService.searchPatients(req);
        } catch (org.springframework.dao.DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of(
                    "success", false, "isNew", false, "code", "PATIENT_SEARCH_FAILED",
                    "message", "환자 정보를 조회하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false, "isNew", false, "message", e.getMessage()));
        }
        if (patients.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "isNew", true,
                    "patients", List.of(),
                    "message", "조회된 환자 정보가 없습니다. 신환 등록을 진행합니다."
            ));
        }

        boolean isMultiple = patients.size() > 1;

        return ResponseEntity.ok(Map.of(
                "success", true,
                "isMultiple", isMultiple,
                "isNew", patients.get(0).isNew(),
                "data", patients.get(0),
                "patients", patients
        ));
    }

    @PostMapping("/submit")
    public ResponseEntity<?> submitReceipt(@RequestBody ReceiptRequest req) {
        if (!qrService.validateToken(req.getToken())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."
            ));
        }

        ReceiptResult result = bizService.saveReceipt(req);
        if (result.isSuccess()) {
            qrService.completeSession(req.getToken(), req.getChartNo(), req.getName());
        }

        return ResponseEntity.ok(result);
    }
}
