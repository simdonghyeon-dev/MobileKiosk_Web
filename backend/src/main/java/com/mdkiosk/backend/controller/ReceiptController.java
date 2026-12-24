package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.ReceiptDto.NewPatientReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptDto.VisitDatesRequest;
import org.springframework.dao.DataAccessException;
import com.mdkiosk.backend.dto.PatientDto.Patient;
import com.mdkiosk.backend.dto.PatientDto.PatientDuplicateRequest;
import com.mdkiosk.backend.dto.PatientDto.PatientSearchRequest;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptResult;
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

    @PostMapping("/visit-dates")
    public ResponseEntity<?> visitDates(@RequestBody VisitDatesRequest req) {
        if (!qrService.validateToken(req.token())) {
            return ResponseEntity.status(401).body(Map.of("message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."));
        }
        try {
            return ResponseEntity.ok().header("Cache-Control", "no-store")
                    .body(bizService.getVisitDates(req.chartNo()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (DataAccessException | IllegalStateException e) {
            return ResponseEntity.status(503).body(Map.of("message", "진료일 목록을 불러오지 못했습니다. 다시 시도하거나 데스크로 문의해주세요."));
        }
    }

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
        } catch (DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of(
                    "message", "등록 정보 중복 여부를 확인하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요."));
        }
    }

    @PostMapping("/patient-search")
    public ResponseEntity<?> searchPatient(@RequestBody PatientSearchRequest req) {
        if (!qrService.validateToken(req.getToken())) {
            return ResponseEntity.status(401).body(Map.of(
                    "success", false, "isNew", false,
                    "message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."));
        }
        List<Patient> patients;
        try {
            patients = bizService.searchPatients(req);
        } catch (DataAccessException e) {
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
        var claim = qrService.tryBeginProcessing(req.getToken());
        if (claim == null || claim == QrSessionService.SessionClaimOutcome.INVALID_OR_EXPIRED) {
            return ResponseEntity.status(401).body(Map.of(
                    "success", false,
                    "message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."
            ));
        }
        if (claim == QrSessionService.SessionClaimOutcome.COMPLETED) {
            return ResponseEntity.status(409).body(Map.of(
                    "success", false,
                    "message", "이미 접수가 완료된 QR 세션입니다."
            ));
        }
        if (claim == QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING) {
            return ResponseEntity.status(409).body(Map.of(
                    "success", false,
                    "message", "이미 접수 처리가 진행 중입니다."
            ));
        }

        boolean completed = false;
        try {
            ReceiptResult result = bizService.saveReceipt(req);
            if (result.isSuccess()) {
                qrService.completeSession(req.getToken(), req.getChartNo(), req.getName());
                completed = true;
            }
            return ResponseEntity.ok(result);
        } finally {
            if (!completed) {
                qrService.cancelProcessing(req.getToken());
            }
        }
    }

    @PostMapping("/new-patient")
    public ResponseEntity<?> submitNewPatient(@RequestBody NewPatientReceiptRequest req) {
        var claim = qrService.tryBeginProcessing(req.getToken());
        if (claim == null || claim == QrSessionService.SessionClaimOutcome.INVALID_OR_EXPIRED) {
            return newPatientError(401, "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요.");
        }
        if (claim == QrSessionService.SessionClaimOutcome.COMPLETED) {
            return newPatientError(409, "이미 접수가 완료된 QR 세션입니다.");
        }
        if (claim == QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING) {
            return newPatientError(409, "이미 접수 처리가 진행 중입니다.");
        }

        boolean completed = false;
        try {
            String chartNo = bizService.submitNewPatient(req);
            // The transactional service has committed before the QR session is consumed.
            qrService.completeSession(req.getToken(), chartNo, req.getName().trim());
            completed = true;
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(Map.of(
                    "success", true, "persisted", true, "chartNo", chartNo,
                    "message", req.getName().trim() + " 님의 접수가 정상적으로 완료되었습니다."));
        } catch (IllegalArgumentException e) {
            return newPatientError(400, e.getMessage());
        } catch (IllegalStateException e) {
            return newPatientError(409, e.getMessage());
        } catch (DataAccessException e) {
            return newPatientError(503, "접수 저장 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 접수 여부를 확인해주세요.");
        } finally {
            if (!completed) {
                qrService.cancelProcessing(req.getToken());
            }
        }
    }

    private ResponseEntity<?> newPatientError(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("success", false, "persisted", false, "message", message));
    }
}
