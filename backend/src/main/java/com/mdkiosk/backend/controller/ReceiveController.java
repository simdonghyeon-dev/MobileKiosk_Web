package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.PaymentDto.PaymentRequest;
import com.mdkiosk.backend.dto.PaymentDto.PaymentResult;
import com.mdkiosk.backend.dto.PaymentDto.UnpaidItem;
import com.mdkiosk.backend.service.KioskBizService;
import com.mdkiosk.backend.service.QrSessionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/receive")
public class ReceiveController {

    private final KioskBizService bizService;
    private final QrSessionService qrService;
    private final boolean mockPaymentEnabled;

    public ReceiveController(KioskBizService bizService, QrSessionService qrService) {
        this(bizService, qrService, false);
    }

    @Autowired
    public ReceiveController(
            KioskBizService bizService,
            QrSessionService qrService,
            @Value("${app.payment.mock-enabled:false}") boolean mockPaymentEnabled) {
        this.bizService = bizService;
        this.qrService = qrService;
        this.mockPaymentEnabled = mockPaymentEnabled;
    }

    @GetMapping("/unpaid/{chartNo}")
    public ResponseEntity<?> getUnpaidItem(
            @PathVariable("chartNo") String chartNo,
            @RequestParam(value = "token", required = false) String token) {
        if (!qrService.validateToken(token)) {
            return ResponseEntity.status(401).body(Map.of(
                    "success", false,
                    "message", "세션이 만료되었습니다. QR 코드를 다시 스캔해주세요."
            ));
        }

        if (!mockPaymentEnabled) {
            return ResponseEntity.status(501).body(Map.of(
                    "success", false,
                    "message", "모바일 진료비 수납 기능은 현재 준비 중입니다. 원무 데스크를 이용해 주세요."
            ));
        }

        UnpaidItem item;
        try {
            item = bizService.getUnpaidItem(chartNo);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", e.getMessage()
            ));
        } catch (DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of(
                    "success", false,
                    "message", "미수납 내역을 조회하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요."
            ));
        }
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
        var claim = qrService.tryBeginProcessing(req.getToken());
        if (claim == null || claim == QrSessionService.SessionClaimOutcome.INVALID_OR_EXPIRED) {
            return ResponseEntity.status(401).body(Map.of(
                    "success", false,
                    "message", "세션이 만료되었습니다."
            ));
        }
        if (claim == QrSessionService.SessionClaimOutcome.COMPLETED) {
            return ResponseEntity.status(409).body(Map.of(
                    "success", false,
                    "message", "이미 수납이 완료된 QR 세션입니다."
            ));
        }
        if (claim == QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING) {
            return ResponseEntity.status(409).body(Map.of(
                    "success", false,
                    "message", "이미 수납 처리가 진행 중입니다."
            ));
        }

        boolean completed = false;
        try {
            if (!mockPaymentEnabled) {
                return ResponseEntity.status(501).body(Map.of(
                        "success", false,
                        "message", "모바일 진료비 수납 기능은 현재 준비 중입니다. 원무 데스크를 이용해 주세요."
                ));
            }
            if (req.getChartNo() == null || req.getChartNo().isBlank() || req.getChartNo().length() > 13 || req.getAmount() <= 0) {
                return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "message", "유효한 차트번호와 결제 금액이 필요합니다."
                ));
            }
            PaymentResult result = bizService.processPayment(req);
            if (result.isSuccess()) {
                qrService.completeSession(req.getToken(), req.getChartNo(), "수납완료");
                completed = true;
            }
            return ResponseEntity.ok(result);
        } finally {
            if (!completed) {
                qrService.cancelProcessing(req.getToken());
            }
        }
    }
}
