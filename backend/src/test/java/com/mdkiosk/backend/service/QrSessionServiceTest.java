package com.mdkiosk.backend.service;

import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;

class QrSessionServiceTest {
    @Test void returningAfterCompletionCreatesFreshSessionAndRetriesReuseIt() {
        var service = new QrSessionService();
        var original = service.createTestSession("TABLET", "", 300);
        assertEquals(original.getToken(), service.continueMobileSession(original.getToken()).getToken());
        service.completeSession(original.getToken(), "123", "Patient");
        var next = service.continueMobileSession(original.getToken());
        assertNotEquals(original.getToken(), next.getToken());
        assertTrue(service.validateToken(next.getToken()));
        assertFalse(service.validateToken(original.getToken()));
        assertNull(next.getActiveChartNo());
        assertEquals(next.getToken(), service.continueMobileSession(original.getToken()).getToken());
        service.completeSession(next.getToken(), "123", "Patient");
        assertNotNull(service.continueMobileSession(next.getToken()));
        assertNull(service.continueMobileSession("missing"));
        var expired = service.createTestSession("TABLET", "", -1);
        assertNull(service.continueMobileSession(expired.getToken()));
    }
    @Test void completingOnePhoneDoesNotConsumePublicQrOrOtherPhones() {
        var service = new QrSessionService();
        var qr = service.createSession("TABLET-A", "");
        var phoneA = service.openMobileSession(qr.getToken());
        var phoneB = service.openMobileSession(qr.getToken());
        assertNotEquals(phoneA.getToken(), phoneB.getToken());
        assertFalse(service.validateToken(qr.getToken()));
        assertFalse(service.completeSession(qr.getToken(), "chart", "patient"));
        assertTrue(service.completeSession(phoneA.getToken(), "chart", "patient"));
        assertFalse(service.validateToken(phoneA.getToken()));
        assertTrue(service.validateToken(phoneB.getToken()));
        assertNotNull(service.openMobileSession(qr.getToken()));
        assertNull(phoneB.getActiveChartNo());
    }

    @Test void qrExpiryDoesNotExpireAlreadyOpenedPhone() {
        var service = new QrSessionService();
        var qr = service.createSession("TABLET", "");
        var phone = service.openMobileSession(qr.getToken());
        qr.setExpiresAt(LocalDateTime.now().minusSeconds(1));
        assertNull(service.openMobileSession(qr.getToken()));
        service.cleanupExpiredSessions();
        assertTrue(service.validateToken(phone.getToken()));
        phone.setExpiresAt(LocalDateTime.now().minusSeconds(1));
        assertFalse(service.validateToken(phone.getToken()));
    }

    @Test void missingOrPrivateTokensCannotCreatePhoneSessions() {
        var service = new QrSessionService();
        assertNull(service.openMobileSession(null));
        assertNull(service.openMobileSession("unknown"));
        var privateSession = service.createTestSession("TEST", "", 10);
        assertTrue(service.validateToken(privateSession.getToken()));
        assertNull(service.openMobileSession(privateSession.getToken()));
        assertFalse(new QrSessionService().validateToken(privateSession.getToken()));
    }
}
