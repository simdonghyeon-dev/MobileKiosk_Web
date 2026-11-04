package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.QrSession;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class QrSessionService {

    private final ConcurrentHashMap<String, QrSession> sessions = new ConcurrentHashMap<>();

    private final ConcurrentHashMap<String, QrSession> displaySessions = new ConcurrentHashMap<>();

    public QrSession createSession(String kioskId, String baseUrl) {
        cleanupExpiredSessions();
        QrSession display = QrSession.builder().kioskId(kioskId).build();
        displaySessions.put(display.getToken(), display);
        return display;
    }

    // The public QR authorizes entry, never a receipt/payment directly.
    public QrSession openMobileSession(String qrToken) {
        if (qrToken == null || qrToken.isBlank()) return null;
        QrSession display = displaySessions.get(qrToken);
        if (display == null || !LocalDateTime.now().isBefore(display.getExpiresAt())) return null;
        return createTestSession(display.getKioskId(), "", 300);
    }

    public QrSession createTestSession(String kioskId, String baseUrl, int seconds) {
        String token = UUID.randomUUID().toString().replace("-", "");
        QrSession session = QrSession.builder()
                .token(token)
                .kioskId(kioskId)
                .createdAt(LocalDateTime.now())
                .expiresAt(LocalDateTime.now().plusSeconds(seconds))
                .isUsed(false)
                .status("PENDING")
                .build();

        sessions.put(token, session);
        return session;
    }

    private final ConcurrentHashMap<String, String> continuationTokens = new ConcurrentHashMap<>();

    // Retrying the same request must not create multiple sessions.
    public synchronized QrSession continueMobileSession(String token) {
        QrSession previous = getSession(token);
        if (previous == null) return null;
        if (validateToken(token)) return previous;
        if (!"COMPLETED".equals(previous.getStatus())) return null;
        String existing = continuationTokens.get(token);
        if (existing != null) return validateToken(existing) ? getSession(existing) : null;
        QrSession next = createTestSession(previous.getKioskId(), "", 300);
        continuationTokens.put(token, next.getToken());
        return next;
    }

    public QrSession getSession(String token) {
        if (token == null || token.isBlank()) return null;
        QrSession session = sessions.get(token);
        if (session != null) {
            if (LocalDateTime.now().isAfter(session.getExpiresAt()) && !"COMPLETED".equals(session.getStatus())) {
                session.setStatus("EXPIRED");
            }
            return session;
        }
        return null;
    }

    public boolean validateToken(String token) {
        QrSession session = getSession(token);
        if (session == null) return false;
        return "PENDING".equals(session.getStatus()) || "ACTIVE".equals(session.getStatus());
    }

    public boolean completeSession(String token, String chartNo, String patientName) {
        if (!validateToken(token)) return false;
        QrSession session = sessions.get(token);
        if (session != null) {
            session.setStatus("COMPLETED");
            session.setUsed(true);
            session.setActiveChartNo(chartNo);
            session.setActivePatientName(patientName);
            return true;
        }
        return false;
    }

    public void cleanupExpiredSessions() {
        LocalDateTime now = LocalDateTime.now();
        continuationTokens.entrySet().removeIf(entry -> !sessions.containsKey(entry.getKey()));
        displaySessions.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().getExpiresAt()));
        sessions.entrySet().removeIf(entry -> entry.getValue().getExpiresAt().isBefore(now));
    }
}
