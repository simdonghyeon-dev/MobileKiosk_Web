package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.QrSession;
import com.mdkiosk.backend.dto.QrSessionCreateRequest;
import com.mdkiosk.backend.dto.QrSessionResponse;
import com.mdkiosk.backend.service.QrSessionService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/qr")
@RequiredArgsConstructor
public class QrSessionController {

    private final QrSessionService qrService;

    @PostMapping("/session")
    public ResponseEntity<QrSessionResponse> createSession(@RequestBody QrSessionCreateRequest req, HttpServletRequest request) {
        String baseUrl = request.getScheme() + "://" + request.getServerName() + ":" + request.getServerPort();
        QrSession session = qrService.createSession(req.getKioskId(), baseUrl);
        String mobileUrl = baseUrl + "/mobile/entry?token=" + session.getToken();

        QrSessionResponse response = QrSessionResponse.builder()
                .success(true)
                .message("동적 QR 세션이 발급되었습니다.")
                .data(session)
                .mobileUrl(mobileUrl)
                .build();

        return ResponseEntity.ok(response);
    }

    @PostMapping("/test-session")
    public ResponseEntity<QrSessionResponse> createTestSession(@RequestParam(value = "seconds", defaultValue = "10") int seconds, HttpServletRequest request) {
        String baseUrl = request.getScheme() + "://" + request.getServerName() + ":" + request.getServerPort();
        QrSession session = qrService.createTestSession("TEST-KIOSK", baseUrl, seconds);
        String mobileUrl = baseUrl + "/mobile/entry?token=" + session.getToken();

        QrSessionResponse response = QrSessionResponse.builder()
                .success(true)
                .message(seconds + "초 세션이 발급되었습니다.")
                .data(session)
                .mobileUrl(mobileUrl)
                .build();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/validate")
    public ResponseEntity<?> validateSession(@RequestParam("token") String token) {
        boolean isValid = qrService.validateToken(token);
        QrSession session = qrService.getSession(token);

        if (!isValid || session == null) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "만료되거나 유효하지 않은 QR 세션입니다."
            ));
        }

        return ResponseEntity.ok(Map.of(
                "success", true,
                "data", session
        ));
    }
}
