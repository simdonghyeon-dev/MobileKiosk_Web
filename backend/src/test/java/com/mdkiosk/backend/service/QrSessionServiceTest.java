package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.QrSessionController;
import com.mdkiosk.backend.dto.QrDto.QrSessionCreateRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;

class QrSessionServiceTest {
    @Test void returningAfterCompletionCreatesFreshSessionAndRetriesReuseIt() {
        var service = new QrSessionService();
        var original = service.createTestSession("TABLET", 300);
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
        var expired = service.createTestSession("TABLET", -1);
        assertNull(service.continueMobileSession(expired.getToken()));
    }
    @Test void completingOnePhoneDoesNotConsumePublicQrOrOtherPhones() {
        var service = new QrSessionService();
        var qr = service.createSession("TABLET-A");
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
        var qr = service.createSession("TABLET");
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
        var privateSession = service.createTestSession("TEST", 10);
        assertTrue(service.validateToken(privateSession.getToken()));
        assertNull(service.openMobileSession(privateSession.getToken()));
        assertFalse(new QrSessionService().validateToken(privateSession.getToken()));
    }

    @Test void inFlightProcessingSurvivesExpiryUntilCompletedOrCancelled() {
        var service = new QrSessionService();
        var session = service.createTestSession("TEST", 10);
        assertEquals(QrSessionService.SessionClaimOutcome.CLAIMED, service.tryBeginProcessing(session.getToken()));
        assertEquals(QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING, service.tryBeginProcessing(session.getToken()));

        // Simulate DB procedure crossing the 5-minute boundary while still in flight.
        session.setExpiresAt(LocalDateTime.now().minusSeconds(1));
        service.cleanupExpiredSessions();
        assertNotNull(service.getSession(session.getToken()));
        assertTrue(service.completeSession(session.getToken(), "10001", "홍길동"));
        assertEquals(QrSessionService.SessionClaimOutcome.COMPLETED, service.tryBeginProcessing(session.getToken()));
        assertNotNull(service.continueMobileSession(session.getToken()));

        // If an in-flight transaction fails after expiry, cancelProcessing marks it EXPIRED.
        var failedSession = service.createTestSession("TEST", 10);
        assertEquals(QrSessionService.SessionClaimOutcome.CLAIMED, service.tryBeginProcessing(failedSession.getToken()));
        failedSession.setExpiresAt(LocalDateTime.now().minusSeconds(1));
        service.cancelProcessing(failedSession.getToken());
        assertEquals("EXPIRED", service.getSession(failedSession.getToken()).getStatus());
        assertEquals(QrSessionService.SessionClaimOutcome.INVALID_OR_EXPIRED, service.tryBeginProcessing(failedSession.getToken()));
    }

    @Test void controllerUsesConfiguredPublicBaseUrlAndFallsBackToDevPort() {
        var service = new QrSessionService();
        var req = new MockHttpServletRequest("POST", "/api/qr/session");
        req.setScheme("http");
        req.setServerName("localhost");

        var createReq = new QrSessionCreateRequest();
        createReq.setKioskId("KIOSK-01");

        var prodController = new QrSessionController(service, "https://kiosk.hospital.kr/");
        var prodSession = prodController.createSession(createReq, req).getBody();
        assertNotNull(prodSession);
        assertTrue(prodSession.getMobileUrl().startsWith("https://kiosk.hospital.kr/mobile/entry?qrToken="));

        var testEnabledController = new QrSessionController(service, "https://kiosk.hospital.kr/", true);
        var prodTestSession = testEnabledController.createTestSession(30, req).getBody();
        assertNotNull(prodTestSession);
        assertTrue(prodTestSession.getMobileUrl().startsWith("https://kiosk.hospital.kr/mobile/entry?token="));

        var devController = new QrSessionController(service, "");
        var devSession = devController.createSession(createReq, req).getBody();
        assertNotNull(devSession);
        assertTrue(devSession.getMobileUrl().startsWith("http://localhost:5173/mobile/entry?qrToken="));

        // Behind the Vite proxy the Host is localhost; the browser Origin is reachable by phones.
        var proxied = new MockHttpServletRequest("POST", "/api/qr/session");
        proxied.setServerName("localhost");
        proxied.addHeader("Origin", "http://192.168.0.10:5173");
        var lanSession = devController.createSession(createReq, proxied).getBody();
        assertNotNull(lanSession);
        assertTrue(lanSession.getMobileUrl().startsWith("http://192.168.0.10:5173/mobile/entry?qrToken="));

        var spoofed = new MockHttpServletRequest("POST", "/api/qr/session");
        spoofed.setServerName("localhost");
        spoofed.addHeader("Origin", "javascript:alert(1)");
        assertTrue(devController.createSession(createReq, spoofed).getBody().getMobileUrl().startsWith("http://localhost:5173/"));
    }

    @Test void testSessionEndpointIsDisabledByDefaultAndBoundsDuration() {
        var service = new QrSessionService();
        var req = new MockHttpServletRequest("POST", "/api/qr/test-session");
        assertEquals(404, new QrSessionController(service, "https://kiosk.hospital.kr").createTestSession(10, req).getStatusCode().value());

        var enabled = new QrSessionController(service, "https://kiosk.hospital.kr", true);
        assertEquals(400, enabled.createTestSession(0, req).getStatusCode().value());
        assertEquals(400, enabled.createTestSession(86_400, req).getStatusCode().value());
        assertEquals(200, enabled.createTestSession(300, req).getStatusCode().value());
    }
}
