package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.QrSessionController;
import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class QrCompletionResponseTest {
    @Test void completedSessionReturnsCompletionInsteadOfExpiryWithoutPatientData() {
        var service = new QrSessionService();
        var session = service.createTestSession("TEST", "", 300);
        service.completeSession(session.getToken(), "123", "Patient");
        var controller = new QrSessionController(service);
        var response = controller.validateSession(session.getToken());
        assertEquals(200, response.getStatusCode().value());
        var body = (Map<?, ?>) response.getBody();
        assertEquals("SESSION_COMPLETED", body.get("code"));
        assertEquals(false, body.get("success"));
        assertFalse(body.containsKey("data"));
        assertFalse(service.validateToken(session.getToken()));
        assertEquals(400, controller.validateSession("missing").getStatusCode().value());
    }
}
