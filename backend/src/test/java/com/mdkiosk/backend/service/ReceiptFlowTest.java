package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.ReceiptController;
import com.mdkiosk.backend.dto.ReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptResult;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptFlowTest {
    @Test void existingPatientCanSubmitWithoutDepartmentOrSignature() {
        var repository = mock(PatientRepository.class);
        var writer = mock(KioskReceiptRepository.class);
        when(writer.save(anyString(), anyString(), anyString())).thenReturn(1);
        when(repository.findByChartNo("10001")).thenReturn(java.util.List.of(
                com.mdkiosk.backend.entity.PatientEntity.builder().chartNo("10001").name("Test patient").build()));
        var service = spy(new KioskBizService(repository, writer));
        var sessions = mock(QrSessionService.class);
        when(sessions.validateToken("token")).thenReturn(true);
        var request = new ReceiptRequest();
        request.setToken("token");
        request.setChartNo("10001");
        request.setName("Test patient");
        var response = new ReceiptController(service, sessions).submitReceipt(request);
        var result = (ReceiptResult) response.getBody();
        assertNotNull(result);
        assertTrue(result.isSuccess());
        assertEquals("", request.getDeptName());
        assertEquals("", request.getSignatureBase64());
        verify(service).saveReceipt(request);
        verify(sessions).completeSession("token", "10001", "Test patient");
    }
    @Test void duplicateAndFailureDoNotCompleteQrSession() {
        for (int code : new int[]{100, -1, 0}) {
            var patients = mock(PatientRepository.class);
            when(patients.findByChartNo("10001")).thenReturn(java.util.List.of(
                    com.mdkiosk.backend.entity.PatientEntity.builder().name("Test").build()));
            var writer = mock(KioskReceiptRepository.class);
            when(writer.save(anyString(), anyString(), anyString())).thenReturn(code);
            var sessions = mock(QrSessionService.class);
            when(sessions.validateToken("token")).thenReturn(true);
            var request = new ReceiptRequest();
            request.setToken("token"); request.setChartNo("10001");
            var response = new ReceiptController(new KioskBizService(patients, writer), sessions).submitReceipt(request);
            assertFalse(((ReceiptResult) response.getBody()).isSuccess());
            verify(sessions, never()).completeSession(any(), any(), any());
        }
    }

    @Test void unregisteredChartDoesNotWriteReceipt() {
        var patients = mock(PatientRepository.class);
        var writer = mock(KioskReceiptRepository.class);
        var request = new ReceiptRequest(); request.setChartNo("NEW1234");
        assertFalse(new KioskBizService(patients, writer).saveReceipt(request).isSuccess());
        verifyNoInteractions(writer);
    }
}
