package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.QrDto.QrSession;
import com.mdkiosk.backend.dto.QrDto.QrSessionCreateRequest;
import com.mdkiosk.backend.dto.QrDto.QrSessionResponse;
import com.mdkiosk.backend.service.QrSessionService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/qr")
public class QrSessionController {

    private static final int MAX_TEST_SESSION_SECONDS = 300;

    private final QrSessionService qrService;
    private final String publicBaseUrl;
    private final boolean testSessionEnabled;

    public QrSessionController(QrSessionService qrService) {
        this(qrService, "", false);
    }

    public QrSessionController(QrSessionService qrService, String publicBaseUrl) {
        this(qrService, publicBaseUrl, false);
    }

    @Autowired
    public QrSessionController(
            QrSessionService qrService,
            @Value("${app.public-base-url:}") String publicBaseUrl,
            @Value("${app.qr.test-session-enabled:false}") boolean testSessionEnabled) {
        this.qrService = qrService;
        this.publicBaseUrl = publicBaseUrl == null ? "" : publicBaseUrl.trim().replaceAll("/+$", "");
        this.testSessionEnabled = testSessionEnabled;
    }

    @PostMapping("/session")
    public ResponseEntity<QrSessionResponse> createSession(@RequestBody QrSessionCreateRequest req, HttpServletRequest request) {
        String baseUrl = resolveBaseUrl(request);
        QrSession session = qrService.createSession(req.getKioskId());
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
        // A test session is a valid mobile token issued without scanning the kiosk QR.
        // It must never be reachable in production, otherwise patient lookup APIs are unprotected.
        if (!testSessionEnabled) {
            return ResponseEntity.notFound().build();
        }
        if (seconds < 1 || seconds > MAX_TEST_SESSION_SECONDS) {
            return ResponseEntity.badRequest().body(QrSessionResponse.builder()
                    .success(false)
                    .message("테스트 세션 시간은 1~" + MAX_TEST_SESSION_SECONDS + "초 사이여야 합니다.")
                    .build());
        }
        String baseUrl = resolveBaseUrl(request);
        QrSession session = qrService.createTestSession("TEST-KIOSK", seconds);
        // createTestSession registers directly in sessions (continued via /api/qr/continue),
        // unlike /session which registers in displaySessions (?qrToken=).
        String mobileUrl = baseUrl + "/mobile/entry?token=" + session.getToken();

        QrSessionResponse response = QrSessionResponse.builder()
                .success(true)
                .message(seconds + "초 세션이 발급되었습니다.")
                .data(session)
                .mobileUrl(mobileUrl)
                .build();

        return ResponseEntity.ok(response);
    }

    private String resolveBaseUrl(HttpServletRequest request) {
        if (!publicBaseUrl.isEmpty()) {
            return publicBaseUrl;
        }
        // Dev fallback: the Vite proxy (changeOrigin=true) rewrites Host to localhost:5000,
        // so prefer the browser Origin (e.g. http://192.168.0.10:5173) that phones can reach.
        String origin = request.getHeader("Origin");
        if (origin != null && origin.matches("https?://[A-Za-z0-9.\\-\\[\\]:]+")) {
            return origin.replaceAll("/+$", "");
        }
        return request.getScheme() + "://" + request.getServerName() + ":5173";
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
