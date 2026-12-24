package com.mdkiosk.backend.service;

import com.mdkiosk.backend.controller.DocumentPrintController;
import com.mdkiosk.backend.dto.ReceiptDto.DocumentType;
import com.mdkiosk.backend.dto.ReceiptDto.PrintRequest;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;

import java.awt.print.PrinterException;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class DocumentPrintControllerTest {
    private final DocumentPrintService printing = mock(DocumentPrintService.class);
    private final QrSessionService sessions = mock(QrSessionService.class);
    private final DocumentPrintController controller = new DocumentPrintController(printing, sessions);
    private final PrintRequest request = new PrintRequest("token", "10001", List.of("2026-10-19"), DocumentType.RECEIPT);

    @Test void rejectsExpiredSessionWithoutPrinting() {
        assertEquals(401, controller.print(request).getStatusCode().value());
        verifyNoInteractions(printing);
    }

    @Test void detailsJsonRequestReachesPrintService() throws Exception {
        when(sessions.validateToken("token")).thenReturn(true);
        org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller).build()
                .perform(post("/api/receipt/print").contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"token","chartNo":"10001","visitDates":["2026-10-19"],"documentType":"DETAILS"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
        verify(printing).print(new PrintRequest("token", "10001", List.of("2026-10-19"), DocumentType.DETAILS));
    }

    @Test void returnsSpoolSubmissionWithoutCompletingQrSession() throws Exception {
        when(sessions.validateToken("token")).thenReturn(true);
        var response = controller.print(request);
        assertEquals(200, response.getStatusCode().value());
        assertEquals(true, ((Map<?, ?>) response.getBody()).get("success"));
        verify(printing).print(request);
        verify(sessions, never()).completeSession(any(), any(), any());
    }

    @Test void reportsValidationTemplateDatabaseAndPrinterErrors() throws Exception {
        when(sessions.validateToken("token")).thenReturn(true);
        for (var failure : List.of(
                new IllegalArgumentException("Invalid visit date"),
                new IllegalStateException("Missing template"),
                new DataAccessResourceFailureException("Offline"),
                new PrinterException("Offline"))) {
            doThrow(failure).when(printing).print(request);
            var response = controller.print(request);
            int expected = failure instanceof IllegalArgumentException ? 400
                    : failure instanceof IllegalStateException ? 409 : 503;
            assertEquals(expected, response.getStatusCode().value());
            assertEquals(false, ((Map<?, ?>) response.getBody()).get("success"));
        }
    }
}
