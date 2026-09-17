package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.QrSession;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class QrSessionService {

    private final ConcurrentHashMap<String, QrSession> sessions = new ConcurrentHashMap<>();

    public QrSession createSession(String kioskId, String baseUrl) {
        return createTestSession(kioskId, baseUrl, 300); // 5분 (300초)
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

    public QrSession getSession(String token) {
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
        sessions.entrySet().removeIf(entry -> entry.getValue().getExpiresAt().isBefore(now));
    }
}
