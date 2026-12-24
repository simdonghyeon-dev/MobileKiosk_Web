package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.QrDto.QrSession;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class QrSessionService {

    public enum SessionClaimOutcome {
        CLAIMED,
        INVALID_OR_EXPIRED,
        ALREADY_PROCESSING,
        COMPLETED
    }

    private final ConcurrentHashMap<String, QrSession> sessions = new ConcurrentHashMap<>();

    private final ConcurrentHashMap<String, QrSession> displaySessions = new ConcurrentHashMap<>();

    public QrSession createSession(String kioskId) {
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
        return createTestSession(display.getKioskId(), 300);
    }

    public QrSession createTestSession(String kioskId, int seconds) {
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
        QrSession next = createTestSession(previous.getKioskId(), 300);
        continuationTokens.put(token, next.getToken());
        return next;
    }

    public QrSession getSession(String token) {
        if (token == null || token.isBlank()) return null;
        QrSession session = sessions.get(token);
        if (session != null) {
            synchronized (session) {
                String status = session.getStatus();
                if (LocalDateTime.now().isAfter(session.getExpiresAt())
                        && !"COMPLETED".equals(status)
                        && !"PROCESSING".equals(status)) {
                    session.setStatus("EXPIRED");
                }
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

    public SessionClaimOutcome tryBeginProcessing(String token) {
        if (token == null || token.isBlank()) return SessionClaimOutcome.INVALID_OR_EXPIRED;
        QrSession session = getSession(token);
        if (session == null) return SessionClaimOutcome.INVALID_OR_EXPIRED;
        synchronized (session) {
            if ("COMPLETED".equals(session.getStatus())) return SessionClaimOutcome.COMPLETED;
            if ("EXPIRED".equals(session.getStatus()) || LocalDateTime.now().isAfter(session.getExpiresAt())) {
                session.setStatus("EXPIRED");
                return SessionClaimOutcome.INVALID_OR_EXPIRED;
            }
            if ("PROCESSING".equals(session.getStatus())) return SessionClaimOutcome.ALREADY_PROCESSING;
            if (!"PENDING".equals(session.getStatus()) && !"ACTIVE".equals(session.getStatus())) {
                return SessionClaimOutcome.INVALID_OR_EXPIRED;
            }
            session.setStatus("PROCESSING");
            return SessionClaimOutcome.CLAIMED;
        }
    }

    public void cancelProcessing(String token) {
        if (token == null || token.isBlank()) return;
        QrSession session = sessions.get(token);
        if (session == null) return;
        synchronized (session) {
            if ("PROCESSING".equals(session.getStatus())) {
                session.setStatus(LocalDateTime.now().isAfter(session.getExpiresAt()) ? "EXPIRED" : "PENDING");
            }
        }
    }

    public boolean completeSession(String token, String chartNo, String patientName) {
        if (token == null || token.isBlank()) return false;
        QrSession session = getSession(token);
        if (session == null) return false;
        synchronized (session) {
            String status = session.getStatus();
            if (!"PENDING".equals(status) && !"ACTIVE".equals(status) && !"PROCESSING".equals(status)) {
                return false;
            }
            session.setStatus("COMPLETED");
            session.setUsed(true);
            session.setActiveChartNo(chartNo);
            session.setActivePatientName(patientName);
            return true;
        }
    }

    public void cleanupExpiredSessions() {
        LocalDateTime now = LocalDateTime.now();
        displaySessions.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().getExpiresAt()));
        sessions.entrySet().removeIf(entry -> {
            QrSession session = entry.getValue();
            synchronized (session) {
                return session.getExpiresAt().isBefore(now) && !"PROCESSING".equals(session.getStatus());
            }
        });
        continuationTokens.entrySet().removeIf(entry ->
                !sessions.containsKey(entry.getKey()) && !sessions.containsKey(entry.getValue()));
    }
}
