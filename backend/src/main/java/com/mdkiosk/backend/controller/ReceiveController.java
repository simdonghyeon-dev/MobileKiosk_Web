package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.PaymentRequest;
import com.mdkiosk.backend.dto.PaymentResult;
import com.mdkiosk.backend.dto.UnpaidItem;
import com.mdkiosk.backend.service.KioskBizService;
import com.mdkiosk.backend.service.QrSessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/receive")
@RequiredArgsConstructor
public class ReceiveController {

    private final KioskBizService bizService;
    private final QrSessionService qrService;

    @GetMapping("/unpaid/{chartNo}")
    public ResponseEntity<?> getUnpaidItem(@PathVariable("chartNo") String chartNo) {
        UnpaidItem item = bizService.getUnpaidItem(chartNo);
        if (item == null) {
            return ResponseEntity.status(404).body(Map.of(
                    "success", false,
                    "message", "미수납 내역이 없습니다."
            ));
        }

        return ResponseEntity.ok(Map.of(
                "success", true,
                "data", item
        ));
    }

    @PostMapping("/pay")
    public ResponseEntity<?> processPayment(@RequestBody PaymentRequest req) {
        if (!qrService.validateToken(req.getToken())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "세션이 만료되었습니다."
            ));
        }

        PaymentResult result = bizService.processPayment(req);
        if (result.isSuccess()) {
            qrService.completeSession(req.getToken(), req.getChartNo(), "수납완료");
        }

        return ResponseEntity.ok(result);
    }
}
