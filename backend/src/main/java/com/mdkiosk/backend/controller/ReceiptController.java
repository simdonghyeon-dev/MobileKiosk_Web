package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.Patient;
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

    @PostMapping("/patient-search")
    public ResponseEntity<?> searchPatient(@RequestBody PatientSearchRequest req) {
        List<Patient> patients = bizService.searchPatients(req);
        if (patients.isEmpty()) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "isNew", true,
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
