package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.NewPatientReceiptRequest;
import com.mdkiosk.backend.service.NewPatientReceiptService;
import com.mdkiosk.backend.service.QrSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/receipt")
@RequiredArgsConstructor
public class NewPatientReceiptController {
    private final NewPatientReceiptService service;
    private final QrSessionService qrService;

    @PostMapping("/new-patient")
    public synchronized ResponseEntity<?> submit(@RequestBody NewPatientReceiptRequest req) {
        if (!qrService.validateToken(req.getToken())) {
            return error(401, "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요.");
        }
        try {
            String chartNo = service.submit(req);
            // The transactional service has committed before the QR session is consumed.
            qrService.completeSession(req.getToken(), chartNo, req.getName().trim());
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(Map.of(
                    "success", true, "persisted", true, "chartNo", chartNo,
                    "message", req.getName().trim() + " 님의 접수가 정상적으로 완료되었습니다."));
        } catch (IllegalArgumentException e) {
            return error(400, e.getMessage());
        } catch (IllegalStateException e) {
            return error(409, e.getMessage());
        } catch (DataAccessException e) {
            return error(503, "접수 저장 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 접수 여부를 확인해주세요.");
        }
    }

    private ResponseEntity<?> error(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("success", false, "persisted", false, "message", message));
    }
}
