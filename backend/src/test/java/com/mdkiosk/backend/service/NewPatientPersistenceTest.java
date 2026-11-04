package com.mdkiosk.backend.service;

import com.mdkiosk.backend.repository.NewPatientProcedureRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class NewPatientPersistenceTest {
    private final NewPatientProcedureRepository procedures = mock(NewPatientProcedureRepository.class);
    private final KioskReceiptRepository receipts = mock(KioskReceiptRepository.class);
    private final NewPatientPersistenceService service = new NewPatientPersistenceService(procedures, receipts);
    private final Map<String, Object> parameters = Map.of("HOSPCODE", "A1", "PTNTNAME", "테스트");
    private final byte[] signature = {1, 2, 3};

    @Test void callsLegacyProceduresInOrderAndUsesAllocatedChart() {
        when(procedures.allocateChart("A1")).thenReturn("000123");
        when(procedures.patientExists("A1", "000123")).thenReturn(true);
        when(receipts.save("000123", "테스트", "진료 접수")).thenReturn(1);
        assertEquals("000123", service.save(parameters, signature, "marketing-code"));
        var order = inOrder(procedures, receipts);
        order.verify(procedures).validatePatientParameters(parameters);
        order.verify(procedures).allocateChart("A1");
        order.verify(procedures).saveSignature(eq("A1"), eq("000123"), matches("[0-9]{8}"),
                matches("[0-9]{6}"), same(signature), eq("marketing-code"));
        order.verify(procedures).savePatient(argThat(p -> "000123".equals(p.get("PTNTIDNO"))));
        order.verify(procedures).patientExists("A1", "000123");
        order.verify(receipts).save("000123", "테스트", "진료 접수");
    }

    @Test void emptyChartStopsBeforeAnySave() {
        when(procedures.allocateChart("A1")).thenReturn("");
        assertThrows(IllegalStateException.class, () -> service.save(parameters, signature, "marketing-code"));
        verify(procedures, never()).savePatient(any());
        verifyNoInteractions(receipts);
    }

    @Test void missingPatientStopsBeforeReceipt() {
        when(procedures.allocateChart("A1")).thenReturn("000123");
        assertThrows(IllegalStateException.class, () -> service.save(parameters, signature, "marketing-code"));
        verifyNoInteractions(receipts);
    }

    @Test void nonSuccessReceiptCodeThrowsForTransactionRollback() {
        when(procedures.allocateChart("A1")).thenReturn("000123");
        when(procedures.patientExists("A1", "000123")).thenReturn(true);
        for (int code : new int[]{100, 0, -1}) {
            when(receipts.save("000123", "테스트", "진료 접수")).thenReturn(code);
            assertThrows(IllegalStateException.class, () -> service.save(parameters, signature, "marketing-code"));
        }
    }
}
