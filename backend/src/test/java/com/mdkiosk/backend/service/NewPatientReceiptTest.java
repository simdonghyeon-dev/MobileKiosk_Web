package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.ReceiptController;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import com.mdkiosk.backend.dto.ReceiptDto.NewPatientReceiptRequest;
import com.mdkiosk.backend.dto.PatientDto.PatientDuplicateResult;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class NewPatientReceiptTest {
    private final PatientRepository patients = mock(PatientRepository.class);
    private final KioskReceiptRepository receipts = mock(KioskReceiptRepository.class);
    private final KioskSettingsService settings = mock(KioskSettingsService.class, RETURNS_DEEP_STUBS);
    private final KioskBizService biz = spy(new KioskBizService(patients, settings, receipts));
    private final QrSessionService qr = mock(QrSessionService.class);
    private final ReceiptController controller = new ReceiptController(biz, qr);

    @Test void skipAddressAllowsEmptyAddressAndDoesNotPersistHiddenValues() {
        when(settings.get().skipAddress()).thenReturn(true);
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        doReturn("000123").when(biz).saveNewPatient(anyMap(), any(), anyString());
        for (String address : new String[]{null, "", "hidden address"}) {
            var req = request();
            req.setAddress(address);
            req.setAddressDetail("hidden detail");
            req.setPostalCode("12345");
            assertEquals(200, controller.submitNewPatient(req).getStatusCode().value());
            assertEquals("", req.getAddress());
            assertEquals("", req.getAddressDetail());
            assertEquals("", req.getPostalCode());
        }
        verify(biz, times(3)).saveNewPatient(argThat(p -> "".equals(p.get("PTNTADDR1"))
                && "".equals(p.get("PTNTADDR2")) && "".equals(p.get("PTNTZIPF"))), any(), anyString());
    }

    @Test void addressRemainsRequiredWhenSkipAddressIsOff() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        for (String address : new String[]{null, "", "   "}) {
            var req = request();
            req.setAddress(address);
            assertEquals(400, controller.submitNewPatient(req).getStatusCode().value());
        }
        verify(qr, times(3)).cancelProcessing("session");
        verifyNoInteractions(patients, receipts);
    }

    private NewPatientReceiptRequest request() {
        var req = new NewPatientReceiptRequest();
        req.setToken("session"); req.setName("테스트"); req.setAddress("테스트 주소");
        req.setJuminNo("9001011234567"); req.setHpNo("01012345678");
        req.setPrivacyAgree(true); req.setSignatureBase64("data:image/png;base64,iVBORw0KGgoAAAAA");
        return req;
    }

    @Test void successfulSaveCompletesSessionOnlyAfterPersistence() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        doReturn(new PatientDuplicateResult(false, false)).when(biz).checkPatientDuplicate(anyString(), anyString());
        doReturn("000123").when(biz).saveNewPatient(anyMap(), any(), eq("2"));
        var response = controller.submitNewPatient(request());
        assertEquals(200, response.getStatusCode().value());
        assertEquals(true, ((Map<?, ?>) response.getBody()).get("persisted"));
        verify(biz).checkPatientDuplicate("9001011234567", "01012345678");
        var order = inOrder(biz, qr);
        order.verify(qr).tryBeginProcessing("session");
        order.verify(biz).saveNewPatient(anyMap(), any(), eq("2"));
        order.verify(qr).completeSession("session", "000123", "테스트");
    }

    @Test void expiredSessionIsRejectedBeforeLookup() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.INVALID_OR_EXPIRED);
        assertEquals(401, controller.submitNewPatient(request()).getStatusCode().value());
        verifyNoInteractions(patients, receipts);
    }

    @Test void concurrentDuplicateSubmissionReturns409() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.ALREADY_PROCESSING);
        assertEquals(409, controller.submitNewPatient(request()).getStatusCode().value());
        verifyNoInteractions(patients, receipts);
    }

    @Test void duplicateIsRejectedAtFinalSubmission() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        doReturn(new PatientDuplicateResult(true, false)).when(biz).checkPatientDuplicate(anyString(), anyString());
        assertEquals(409, controller.submitNewPatient(request()).getStatusCode().value());
        verify(qr).cancelProcessing("session");
    }

    @Test void failedPersistenceDoesNotConsumeSession() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        doReturn(new PatientDuplicateResult(false, false)).when(biz).checkPatientDuplicate(anyString(), anyString());
        doThrow(new IllegalStateException("failed")).when(biz).saveNewPatient(anyMap(), any(), anyString());
        assertEquals(409, controller.submitNewPatient(request()).getStatusCode().value());
        verify(qr, never()).completeSession(anyString(), anyString(), anyString());
        verify(qr).cancelProcessing("session");
    }

    @Test void mapsLegacyDefaultsAndForeignGenderCodes() {
        var service = biz;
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
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        doReturn(new PatientDuplicateResult(false, false)).when(biz).checkPatientDuplicate(anyString(), anyString());
        doReturn("000124").when(biz).saveNewPatient(anyMap(), any(), eq("1"));
        var req = request(); req.setMarketingAgree(true);
        assertEquals(200, controller.submitNewPatient(req).getStatusCode().value());
        verify(biz).saveNewPatient(anyMap(), any(), eq("1"));
    }

    @Test void missingConsentOrSignatureIsRejected() {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        var req = request(); req.setPrivacyAgree(false);
        assertEquals(400, controller.submitNewPatient(req).getStatusCode().value());
        req.setPrivacyAgree(true); req.setSignatureBase64("");
        assertEquals(400, controller.submitNewPatient(req).getStatusCode().value());
        verifyNoInteractions(patients, receipts);
    }

    @Test void transactionCommitsBeforeCompletingQrSession() {
        var transactions = new RecordingTransactions();
        var controller = transactionalController(transactions, 1);
        doAnswer(invocation -> {
            assertTrue(transactions.committed);
            assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
            return true;
        }).when(qr).completeSession(anyString(), anyString(), anyString());
        assertEquals(200, controller.submitNewPatient(request()).getStatusCode().value());
        assertTrue(transactions.committed);
        assertFalse(transactions.rolledBack);
        verify(qr).completeSession("session", "000123", "테스트");
    }

    @Test void failedReceiptRollsBackTransactionAndKeepsQrSession() {
        var transactions = new RecordingTransactions();
        var controller = transactionalController(transactions, 0);
        assertEquals(409, controller.submitNewPatient(request()).getStatusCode().value());
        assertTrue(transactions.rolledBack);
        assertFalse(transactions.committed);
        verify(qr, never()).completeSession(anyString(), anyString(), anyString());
    }

    private ReceiptController transactionalController(RecordingTransactions transactions, int receiptCode) {
        when(qr.tryBeginProcessing("session")).thenReturn(QrSessionService.SessionClaimOutcome.CLAIMED);
        when(receipts.allocateChart("A1")).thenAnswer(invocation -> {
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            return "000123";
        });
        when(receipts.patientExists("A1", "000123")).thenReturn(true);
        when(receipts.save("000123", "테스트", "진료 접수")).thenAnswer(invocation -> {
            assertTrue(TransactionSynchronizationManager.isActualTransactionActive());
            return receiptCode;
        });
        var proxy = new ProxyFactory(new KioskBizService(patients, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), receipts));
        proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
        return new ReceiptController((KioskBizService) proxy.getProxy(), qr);
    }

    private static class RecordingTransactions extends AbstractPlatformTransactionManager {
        boolean committed;
        boolean rolledBack;

        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) {}
        @Override protected void doCommit(DefaultTransactionStatus status) { committed = true; }
        @Override protected void doRollback(DefaultTransactionStatus status) { rolledBack = true; }
    }
}
