package com.mdkiosk.backend.service;

import com.mdkiosk.backend.dto.PatientDto.PatientSearchRequest;
import com.mdkiosk.backend.repository.PatientRepository;
import com.mdkiosk.backend.repository.KioskReceiptRepository;
import org.junit.jupiter.api.Test;
import com.mdkiosk.backend.controller.ReceiptController;
import com.mdkiosk.backend.controller.ReceiveController;
import com.mdkiosk.backend.dto.PatientDto.Patient;
import com.mdkiosk.backend.entity.PatientEntity;
import org.springframework.dao.DataAccessResourceFailureException;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PatientSearchTest {
    @Test void invalidOrMissingTokenReturns401WithoutCallingRepository() {
        var repository = mock(PatientRepository.class);
        var qrService = mock(QrSessionService.class);
        var request = new PatientSearchRequest();
        request.setToken("expired-token");
        request.setSearchType("HP");
        request.setSearchValue("01012345678");
        var service = new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class));
        var response = new ReceiptController(service, qrService).searchPatient(request);
        assertEquals(401, response.getStatusCode().value());
        verifyNoInteractions(repository);
    }

    @Test void unpaidLookupRequiresValidSessionToken() {
        var biz = mock(KioskBizService.class);
        var qrService = mock(QrSessionService.class);
        var controller = new ReceiveController(biz, qrService);
        var response = controller.getUnpaidItem("10001", "expired");
        assertEquals(401, response.getStatusCode().value());
        verifyNoInteractions(biz);
    }

    @Test void databaseFailureReturnsErrorInsteadOfNewPatient() {
        var repository = mock(PatientRepository.class);
        var qrService = mock(QrSessionService.class);
        when(qrService.validateToken("valid-token")).thenReturn(true);
        var request = new PatientSearchRequest();
        request.setToken("valid-token");
        request.setSearchType("HP");
        request.setSearchValue("01012345678");
        when(repository.searchByHpNo(anyString())).thenThrow(new DataAccessResourceFailureException("offline"));
        var service = new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class));
        assertThrows(DataAccessResourceFailureException.class, () -> service.searchPatients(request));
        var response = new ReceiptController(service, qrService).searchPatient(request);
        assertEquals(503, response.getStatusCode().value());
        var body = (Map<?, ?>) response.getBody();
        assertEquals(false, body.get("success"));
        assertEquals(false, body.get("isNew"));
    }

    @Test void successfulSearchDistinguishesZeroOneAndMultiplePatients() {
        var repository = mock(PatientRepository.class);
        var qrService = mock(QrSessionService.class);
        when(qrService.validateToken("valid-token")).thenReturn(true);
        var request = new PatientSearchRequest();
        request.setToken("valid-token");
        request.setSearchType("HP");
        request.setSearchValue("01012345678");
        var entity = mock(PatientEntity.class);
        when(entity.toDto()).thenReturn(Patient.builder().isNew(false).build());
        var controller = new ReceiptController(
                new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class)), qrService);
        for (int count = 0; count <= 2; count++) {
            when(repository.searchByHpNo(anyString())).thenReturn(java.util.Collections.nCopies(count, entity));
            var response = controller.searchPatient(request);
            assertEquals(200, response.getStatusCode().value());
            var body = (Map<?, ?>) response.getBody();
            assertEquals(true, body.get("success"));
            assertEquals(count == 0, body.get("isNew"));
            assertEquals(count, ((List<?>) body.get("patients")).size());
            if (count > 0) assertEquals(count > 1, body.get("isMultiple"));
        }
    }

    @Test void routesFullJuminWithoutHyphenToRepository() {
        var repository = mock(PatientRepository.class);
        var request = new PatientSearchRequest();
        request.setSearchType("JUMIN");
        request.setSearchValue("900101-1234567");
        new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class)).searchPatients(request);
        verify(repository).searchByJuminNo("9001011234567");
        verifyNoMoreInteractions(repository);
    }

    @Test void routesFullPhoneWithoutHyphenToRepository() {
        var repository = mock(PatientRepository.class);
        var request = new PatientSearchRequest();
        request.setSearchType("HP");
        request.setSearchValue("010-1234-5678");
        new KioskBizService(repository, mock(KioskSettingsService.class, RETURNS_DEEP_STUBS), mock(KioskReceiptRepository.class)).searchPatients(request);
        verify(repository).searchByHpNo("01012345678");
        verifyNoMoreInteractions(repository);
    }
}
