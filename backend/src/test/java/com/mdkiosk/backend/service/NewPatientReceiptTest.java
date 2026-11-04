package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.NewPatientReceiptController;
import com.mdkiosk.backend.dto.NewPatientReceiptRequest;
import com.mdkiosk.backend.dto.PatientDuplicateResult;
import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class NewPatientReceiptTest {
    private final KioskBizService biz = mock(KioskBizService.class);
    private final QrSessionService qr = mock(QrSessionService.class);
    private final NewPatientPersistenceService persistence = mock(NewPatientPersistenceService.class);
    private final NewPatientReceiptController controller = new NewPatientReceiptController(new NewPatientReceiptService(biz, persistence), qr);

    private NewPatientReceiptRequest request() {
        var req = new NewPatientReceiptRequest();
        req.setToken("session"); req.setName("테스트"); req.setAddress("테스트 주소");
        req.setJuminNo("9001011234567"); req.setHpNo("01012345678");
        req.setPrivacyAgree(true); req.setSignatureBase64("data:image/png;base64,iVBORw0KGgoAAAAA");
        return req;
    }

    @Test void successfulSaveCompletesSessionOnlyAfterPersistence() {
        when(qr.validateToken("session")).thenReturn(true);
        when(biz.checkPatientDuplicate(anyString(), anyString())).thenReturn(new PatientDuplicateResult(false, false));
        when(persistence.save(anyMap(), any(), eq("2"))).thenReturn("000123");
        var response = controller.submit(request());
        assertEquals(200, response.getStatusCode().value());
        assertEquals(true, ((Map<?, ?>) response.getBody()).get("persisted"));
        verify(biz).checkPatientDuplicate("9001011234567", "01012345678");
        verify(qr).validateToken("session");
        var order = inOrder(persistence, qr);
        order.verify(qr).validateToken("session");
        order.verify(persistence).save(anyMap(), any(), eq("2"));
        order.verify(qr).completeSession("session", "000123", "테스트");
    }

    @Test void expiredSessionIsRejectedBeforeLookup() {
        assertEquals(401, controller.submit(request()).getStatusCode().value());
        verifyNoInteractions(biz);
    }

    @Test void duplicateIsRejectedAtFinalSubmission() {
        when(qr.validateToken("session")).thenReturn(true);
        when(biz.checkPatientDuplicate(anyString(), anyString())).thenReturn(new PatientDuplicateResult(true, false));
        assertEquals(409, controller.submit(request()).getStatusCode().value());
    }

    @Test void failedPersistenceDoesNotConsumeSession() {
        when(qr.validateToken("session")).thenReturn(true);
        when(biz.checkPatientDuplicate(anyString(), anyString())).thenReturn(new PatientDuplicateResult(false, false));
        when(persistence.save(anyMap(), any(), anyString())).thenThrow(new IllegalStateException("failed"));
        assertEquals(409, controller.submit(request()).getStatusCode().value());
        verify(qr, never()).completeSession(anyString(), anyString(), anyString());
    }

    @Test void mapsLegacyDefaultsAndForeignGenderCodes() {
        var service = new NewPatientReceiptService(biz, persistence);
        var req = request();
        var p = service.patientParameters(req);
        assertEquals("M", p.get("PTNTSEXX"));
        assertEquals("19900101", p.get("PTNTBITH"));
        assertEquals("A", p.get("PTNTMAIN"));
        assertEquals(0, p.get("PTNTROOM"));
        assertNull(p.get("PTNTPHOTO"));
        assertEquals("", p.get("PTNTAGREE"));
        assertEquals("", p.get("PTNTENAME"));
        assertEquals(47, p.size());
        req.setJuminNo("0002298123456");
        p = service.patientParameters(req);
        assertEquals("F", p.get("PTNTSEXX"));
        assertEquals("20000229", p.get("PTNTBITH"));
        assertEquals("B", p.get("PTNTMAIN"));
        req.setJuminNo("0102293123456");
        assertThrows(IllegalArgumentException.class, () -> service.patientParameters(req));
    }

    @Test void marketingConsentMapsToOne() {
        when(qr.validateToken("session")).thenReturn(true);
        when(biz.checkPatientDuplicate(anyString(), anyString())).thenReturn(new PatientDuplicateResult(false, false));
        when(persistence.save(anyMap(), any(), eq("1"))).thenReturn("000124");
        var req = request(); req.setMarketingAgree(true);
        assertEquals(200, controller.submit(req).getStatusCode().value());
        verify(persistence).save(anyMap(), any(), eq("1"));
    }

    @Test void missingConsentOrSignatureIsRejected() {
        when(qr.validateToken("session")).thenReturn(true);
        var req = request(); req.setPrivacyAgree(false);
        assertEquals(400, controller.submit(req).getStatusCode().value());
        req.setPrivacyAgree(true); req.setSignatureBase64("");
        assertEquals(400, controller.submit(req).getStatusCode().value());
        verifyNoInteractions(biz);
    }
}
