package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.ReceiptController;
import com.mdkiosk.backend.controller.ReceiveController;
import com.mdkiosk.backend.dto.PaymentDto.PaymentRequest;
import com.mdkiosk.backend.dto.PaymentDto.PaymentResult;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptRequest;
import com.mdkiosk.backend.dto.ReceiptDto.ReceiptResult;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptFlowTest {
    @Test void visitDatesNormalizeDeduplicateAndSortWithoutWritingReceipt() {
        var repository = mock(KioskReceiptRepository.class);
        var service = new KioskBizService(mock(PatientRepository.class), mock(KioskSettingsService.class), repository);
        when(repository.findVisitDates("10001")).thenReturn(java.util.List.of("20260903", "2026-10-19", "2026-09-03", "2025-01-02"));
        assertEquals(java.util.List.of("2026-10-19", "2026-09-03", "2025-01-02"), service.getVisitDates("10001"));
        verify(repository, never()).save(anyString(), anyString(), anyString());
        when(repository.findVisitDates("10001")).thenReturn(java.util.List.of("20260230"));
        assertThrows(IllegalStateException.class, () -> service.getVisitDates("10001"));
        when(repository.findVisitDates("10001")).thenReturn(java.util.List.of());
        assertTrue(service.getVisitDates("10001").isEmpty());
        assertThrows(IllegalArgumentException.class, () -> service.getVisitDates(""));
    }

    @Test void visitDateEndpointRejectsExpiredSessionAndReportsDatabaseFailure() {
        var service = mock(KioskBizService.class);
        var sessions = mock(QrSessionService.class);
        var controller = new ReceiptController(service, sessions);
        var request = new com.mdkiosk.backend.dto.ReceiptDto.VisitDatesRequest("token", "10001");
        assertEquals(401, controller.visitDates(request).getStatusCode().value());
        verifyNoInteractions(service);
        when(sessions.validateToken("token")).thenReturn(true);
        when(service.getVisitDates("10001")).thenThrow(new org.springframework.dao.DataAccessResourceFailureException("offline"));
        assertEquals(503, controller.visitDates(request).getStatusCode().value());
        doReturn(java.util.List.of("2026-10-19")).when(service).getVisitDates("10001");
        assertEquals(java.util.List.of("2026-10-19"), controller.visitDates(request).getBody());
        verify(sessions, never()).completeSession(any(), any(), any());
    }

    @Test void existingPatientCanSubmitWithoutDepartmentOrSignature() {
        var repository = mock(PatientRepository.class);
        var writer = mock(KioskReceiptRepository.class);
        when(writer.save(anyString(), anyString(), anyString())).thenReturn(1);
        when(repository.findByChartNo("10001")).thenReturn(java.util.List.of(
                com.mdkiosk.backend.entity.PatientEntity.builder().chartNo("10001").name("Test patient").build()));
        var service = spy(new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), writer));
        var sessions = mock(QrSessionService.class);
        when(sessions.tryBeginProcessing("token")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        var request = new ReceiptRequest();
        request.setToken("token");
        request.setChartNo("10001");
        request.setName("Test patient");
        var response = new ReceiptController(service, sessions).submitReceipt(request);
        var result = (ReceiptResult) response.getBody();
        assertNotNull(result);
        assertTrue(result.isSuccess());
        verify(service).saveReceipt(request);
        verify(sessions).completeSession("token", "10001", "Test patient");
        verify(sessions, never()).cancelProcessing(any());
    }
    @Test void duplicateAndFailureDoNotCompleteQrSession() {
        for (int code : new int[]{100, -1, 0}) {
            var patients = mock(PatientRepository.class);
            when(patients.findByChartNo("10001")).thenReturn(java.util.List.of(
                    com.mdkiosk.backend.entity.PatientEntity.builder().name("Test").build()));
            var writer = mock(KioskReceiptRepository.class);
            when(writer.save(anyString(), anyString(), anyString())).thenReturn(code);
            var sessions = mock(QrSessionService.class);
            when(sessions.tryBeginProcessing("token")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
            var request = new ReceiptRequest();
            request.setToken("token"); request.setChartNo("10001");
            var response = new ReceiptController(new KioskBizService(patients, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), writer), sessions).submitReceipt(request);
            assertFalse(((ReceiptResult) response.getBody()).isSuccess());
            verify(sessions, never()).completeSession(any(), any(), any());
            verify(sessions).cancelProcessing("token");
        }
    }

    @Test void concurrentSubmitAndPayReturn409AndFailedPayCancelsProcessing() {
        var biz = mock(KioskBizService.class);
        var sessions = mock(QrSessionService.class);
        when(sessions.tryBeginProcessing("token")).thenReturn(QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING);

        var receiptReq = new ReceiptRequest();
        receiptReq.setToken("token");
        receiptReq.setChartNo("10001");
        assertEquals(409, new ReceiptController(biz, sessions).submitReceipt(receiptReq).getStatusCode().value());

        var payReq = new PaymentRequest();
        payReq.setToken("token");
        payReq.setChartNo("10001");
        assertEquals(409, new ReceiveController(biz, sessions, true).processPayment(payReq).getStatusCode().value());
        verifyNoInteractions(biz);

        when(sessions.tryBeginProcessing("token")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        assertEquals(400, new ReceiveController(biz, sessions, true).processPayment(payReq).getStatusCode().value());
        verify(sessions).cancelProcessing("token");

        payReq.setAmount(5400);
        when(biz.processPayment(payReq)).thenReturn(PaymentResult.builder().success(false).message("failed").build());
        var failRes = new ReceiveController(biz, sessions, true).processPayment(payReq);
        assertEquals(200, failRes.getStatusCode().value());
        verify(sessions, times(2)).cancelProcessing("token");
        verify(sessions, never()).completeSession(any(), any(), any());
    }

    @Test void unpaidLookupPropagatesDatabaseFailureAs503InsteadOf404() {
        var patients = mock(PatientRepository.class);
        when(patients.findByChartNo("10001")).thenThrow(new org.springframework.dao.DataAccessResourceFailureException("offline"));
        var biz = new KioskBizService(patients, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class));
        var sessions = mock(QrSessionService.class);
        when(sessions.validateToken("token")).thenReturn(true);

        var response = new ReceiveController(biz, sessions, true).getUnpaidItem("10001", "token");
        assertEquals(503, response.getStatusCode().value());
    }

    @Test void mockPaymentDisabledReturns501WithoutCallingBizOrConsumingSession() {
        var biz = mock(KioskBizService.class);
        var sessions = mock(QrSessionService.class);
        when(sessions.validateToken("token")).thenReturn(true);
        when(sessions.tryBeginProcessing("token")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);

        var controller = new ReceiveController(biz, sessions, false);
        assertEquals(501, controller.getUnpaidItem("10001", "token").getStatusCode().value());

        var payReq = new PaymentRequest();
        payReq.setToken("token");
        payReq.setChartNo("10001");
        payReq.setAmount(5400);
        assertEquals(501, controller.processPayment(payReq).getStatusCode().value());

        verifyNoInteractions(biz);
        verify(sessions).cancelProcessing("token");
        verify(sessions, never()).completeSession(any(), any(), any());
    }

    @Test void unregisteredChartDoesNotWriteReceipt() {
        var patients = mock(PatientRepository.class);
        var writer = mock(KioskReceiptRepository.class);
        var request = new ReceiptRequest(); request.setChartNo("NEW1234");
        assertFalse(new KioskBizService(patients, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), writer).saveReceipt(request).isSuccess());
        verifyNoInteractions(writer);
    }
}
