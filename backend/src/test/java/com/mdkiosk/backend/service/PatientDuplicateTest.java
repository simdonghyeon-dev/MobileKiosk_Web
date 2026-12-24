package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.ReceiptController;
import com.mdkiosk.backend.dto.PatientDto.PatientDuplicateRequest;
import com.mdkiosk.backend.entity.PatientEntity;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import com.mdkiosk.backend.repository.PatientRepository;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PatientDuplicateTest {
    private final PatientRepository repository = mock(PatientRepository.class);
    private final KioskBizService service = new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class));
    private final QrSessionService sessions = mock(QrSessionService.class);
    private final ReceiptController controller = new ReceiptController(service, sessions);
    private final PatientDuplicateRequest request = new PatientDuplicateRequest("session", "900101-1234567", "010-1234-5678");

    @Test void reportsEachDuplicateIndependently() {
        for (boolean jumin : List.of(false, true)) {
            for (boolean phone : List.of(false, true)) {
                when(repository.searchByJuminNo("9001011234567"))
                        .thenReturn(jumin ? List.of(mock(PatientEntity.class)) : List.of());
                when(repository.searchByHpNo("01012345678"))
                        .thenReturn(phone ? List.of(mock(PatientEntity.class)) : List.of());
                var result = service.checkPatientDuplicate(request.juminNo(), request.hpNo());
                assertEquals(jumin, result.duplicateJumin());
                assertEquals(phone, result.duplicatePhone());
            }
        }
    }

    @Test void invalidInputDoesNotQueryDatabase() {
        assertThrows(IllegalArgumentException.class, () -> service.checkPatientDuplicate(null, "01012345678"));
        assertThrows(IllegalArgumentException.class, () -> service.checkPatientDuplicate("9001011234567", "0101234567"));
        verifyNoInteractions(repository);
    }

    @Test void expiredSessionDoesNotQueryDatabase() {
        assertEquals(401, controller.checkDuplicate(request).getStatusCode().value());
        verifyNoInteractions(repository);
    }

    @Test void databaseFailureIsNotReportedAsNoDuplicate() {
        when(sessions.validateToken("session")).thenReturn(true);
        when(repository.searchByJuminNo(anyString())).thenThrow(new DataAccessResourceFailureException("offline"));
        assertEquals(503, controller.checkDuplicate(request).getStatusCode().value());
    }

    @Test void invalidInputReturnsBadRequest() {
        when(sessions.validateToken("session")).thenReturn(true);
        assertEquals(400, controller.checkDuplicate(new PatientDuplicateRequest("session", "", "")).getStatusCode().value());
        verifyNoInteractions(repository);
    }
}
