package com.mdkiosk.backend.service;

import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class NewPatientPersistenceTest {
    private final KioskReceiptRepository receipts = mock(KioskReceiptRepository.class);
    private final KioskBizService service = new KioskBizService(mock(PatientRepository.class), mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), receipts);
    private final Map<String, Object> parameters = Map.of("HOSPCODE", "A1", "PTNTNAME", "테스트");
    private final byte[] signature = {1, 2, 3};

    @Test void callsLegacyProceduresInOrderAndUsesAllocatedChart() {
        when(receipts.allocateChart("A1")).thenReturn("000123");
        when(receipts.patientExists("A1", "000123")).thenReturn(true);
        when(receipts.save("000123", "테스트", "진료 접수")).thenReturn(1);
        assertEquals("000123", service.saveNewPatient(parameters, signature, "marketing-code"));
        var order = inOrder(receipts);
        order.verify(receipts).validatePatientParameters(parameters);
        order.verify(receipts).allocateChart("A1");
        order.verify(receipts).saveSignature(eq("A1"), eq("000123"), matches("[0-9]{8}"),
                matches("[0-9]{6}"), same(signature), eq("marketing-code"));
        order.verify(receipts).savePatient(argThat(p -> "000123".equals(p.get("PTNTIDNO"))));
        order.verify(receipts).patientExists("A1", "000123");
        order.verify(receipts).save("000123", "테스트", "진료 접수");
    }

    @Test void emptyChartStopsBeforeAnySave() {
        when(receipts.allocateChart("A1")).thenReturn("");
        assertThrows(IllegalStateException.class, () -> service.saveNewPatient(parameters, signature, "marketing-code"));
        verify(receipts, never()).savePatient(any());
        verify(receipts, never()).save(anyString(), anyString(), anyString());
    }

    @Test void missingPatientStopsBeforeReceipt() {
        when(receipts.allocateChart("A1")).thenReturn("000123");
        assertThrows(IllegalStateException.class, () -> service.saveNewPatient(parameters, signature, "marketing-code"));
        verify(receipts, never()).save(anyString(), anyString(), anyString());
    }

    @Test void nonSuccessReceiptCodeThrowsForTransactionRollback() {
        when(receipts.allocateChart("A1")).thenReturn("000123");
        when(receipts.patientExists("A1", "000123")).thenReturn(true);
        for (int code : new int[]{100, 0, -1}) {
            when(receipts.save("000123", "테스트", "진료 접수")).thenReturn(code);
            assertThrows(IllegalStateException.class, () -> service.saveNewPatient(parameters, signature, "marketing-code"));
        }
    }
}
