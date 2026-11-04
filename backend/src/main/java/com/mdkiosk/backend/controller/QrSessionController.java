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
        String baseUrl = request.getScheme() + "://" + request.getServerName() + ":5173";
        QrSession session = qrService.createSession(req.getKioskId(), baseUrl);
        String mobileUrl = baseUrl + "/mobile/entry?qrToken=" + session.getToken();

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
        String baseUrl = request.getScheme() + "://" + request.getServerName() + ":5173";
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

    @PostMapping("/mobile-session")
    public ResponseEntity<?> openMobileSession(@RequestBody Map<String, String> request) {
        QrSession session = qrService.openMobileSession(request.get("qrToken"));
        if (session == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false,
                    "message", "QR 코드가 만료되었습니다. 태블릿의 새 QR 코드를 스캔해 주세요."));
        }
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .body(Map.of("success", true, "data", session));
    }

    @PostMapping("/continue")
    public ResponseEntity<?> continueMobileSession(@RequestBody Map<String, String> request) {
        QrSession session = qrService.continueMobileSession(request.get("token"));
        if (session == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false,
                    "message", "세션이 만료되었습니다. 태블릿의 QR 코드를 다시 스캔해 주세요."));
        }
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .body(Map.of("success", true, "data", session));
    }

    @GetMapping("/validate")
    public ResponseEntity<?> validateSession(@RequestParam("token") String token) {
        boolean isValid = qrService.validateToken(token);
        QrSession session = qrService.getSession(token);

        if (session != null && "COMPLETED".equals(session.getStatus())) {
            return ResponseEntity.ok(Map.of(
                    "success", false,
                    "code", "SESSION_COMPLETED",
                    "message", "이용이 완료되었습니다. 추가 이용은 태블릿의 QR 코드를 다시 스캔해 주세요."
            ));
        }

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
