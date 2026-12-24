package com.mdkiosk.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mdkiosk.backend.controller.KioskSettingsController;
import com.mdkiosk.backend.dto.KioskSettings;
import com.mdkiosk.backend.repository.ReceiptUserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import javax.print.PrintService;
import javax.print.PrintServiceLookup;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

class KioskSettingsServiceTest {
    @Test void oldSettingsFileLoadsWithoutRemovedCrmFields() throws Exception {
        var file = directory.resolve("legacy.json");
        java.nio.file.Files.writeString(file, """
                {"hospitalName":"Hospital","themeColor":"blue","patientType":"ALL",
                 "crmType":"SOFTCRM","usePreQuestionnaire":true,"maxPaymentAmount":1000000}
                """);
        var service = new KioskSettingsService(new ObjectMapper(), file.toString());
        assertEquals("", service.get().receiptUserId());
        assertEquals("", service.get().paymentUserId());
        assertEquals("blue", service.get().themeColor());
        assertFalse(service.get().skipAddress());
        assertEquals("", service.get().printerName());
        assertEquals("PAPER", service.get().printOutputMode());
    }
    @Test void listsServerPrintersAndMarksDefaultWithoutPrinting() throws Exception {
        var service = new KioskSettingsService(new ObjectMapper(), directory.resolve("printers.json").toString());
        var office = mock(PrintService.class);
        var desk = mock(PrintService.class);
        when(office.getName()).thenReturn("Office Printer");
        when(desk.getName()).thenReturn("Desk Printer");
        try (var lookup = mockStatic(PrintServiceLookup.class)) {
            lookup.when(PrintServiceLookup::lookupDefaultPrintService).thenReturn(office);
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null))
                    .thenReturn(new PrintService[]{office, desk});
            assertEquals(java.util.List.of(new KioskSettingsService.Printer("Desk Printer", false),
                    new KioskSettingsService.Printer("Office Printer", true)), service.getPrinters());
            verify(office, never()).createPrintJob();
            verify(desk, never()).createPrintJob();
        }
    }

    @Test void noInstalledPrintersReturnsEmptyList() throws Exception {
        var service = new KioskSettingsService(new ObjectMapper(), directory.resolve("empty.json").toString());
        try (var lookup = mockStatic(PrintServiceLookup.class)) {
            lookup.when(() -> PrintServiceLookup.lookupPrintServices(null, null)).thenReturn(new PrintService[0]);
            assertTrue(service.getPrinters().isEmpty());
        }
    }

    @TempDir Path directory;

    @Test void persistsAcrossServiceRestart() throws Exception {
        String file = directory.resolve("nested/settings.json").toString();
        var service = new KioskSettingsService(new ObjectMapper(), file);
        assertEquals(KioskSettings.defaults(), service.get());
        var changed = new KioskSettings("공유 병원", "blue", "EXISTING_ONLY", "STAFF01", "STAFF02", true, "Office Printer", "PDF_AND_PAPER");
        service.save(changed);
        assertEquals(changed, new KioskSettingsService(new ObjectMapper(), file).get());
    }

    @Test void rejectsInvalidSettingsWithoutOverwritingSavedValue() throws Exception {
        var service = new KioskSettingsService(new ObjectMapper(), directory.resolve("settings.json").toString());
        service.save(KioskSettings.defaults());
        assertThrows(IllegalArgumentException.class, () -> service.save(
                new KioskSettings("병원", "invalid", "ALL", "STAFF01", "STAFF02", false, "", "PAPER")));
        assertEquals(KioskSettings.defaults(), service.get());
    }

    @Test void persistsEveryOutputModeAndRejectsUnsupportedModes() throws Exception {
        String file = directory.resolve("output-mode.json").toString();
        var service = new KioskSettingsService(new ObjectMapper(), file);
        for (String mode : java.util.List.of("PDF", "PAPER", "PDF_AND_PAPER")) {
            var value = new KioskSettings("Hospital", "orange", "ALL", "STAFF01", "", false, "Office Printer", mode);
            service.save(value);
            assertEquals(value, new KioskSettingsService(new ObjectMapper(), file).get());
        }
        var saved = service.get();
        for (String mode : java.util.List.of("", "INVALID")) {
            assertThrows(IllegalArgumentException.class, () -> service.save(
                    new KioskSettings("Hospital", "orange", "ALL", "STAFF01", "", false, "Office Printer", mode)));
            assertEquals(saved, service.get());
        }
    }

    @Test void settingsControllerEnforcesAdminKeyOnlyWhenConfigured() throws Exception {
        var service = new KioskSettingsService(new ObjectMapper(), directory.resolve("ctrl.json").toString());
        var repo = mock(ReceiptUserRepository.class);
        when(repo.findAll()).thenReturn(java.util.List.of());

        var openController = new KioskSettingsController(service, repo, "");
        assertEquals(200, openController.listReceiptUsers(null).getStatusCode().value());
        assertEquals(200, openController.save(null, KioskSettings.defaults()).getStatusCode().value());

        var protectedController = new KioskSettingsController(service, repo, "secret-pin");
        assertEquals(200, protectedController.get().getStatusCode().value());
        assertEquals(401, protectedController.printers(null).getStatusCode().value());
        assertEquals(401, protectedController.listReceiptUsers("wrong-pin").getStatusCode().value());
        assertEquals(401, protectedController.save("wrong-pin", KioskSettings.defaults()).getStatusCode().value());

        assertEquals(200, protectedController.listReceiptUsers("secret-pin").getStatusCode().value());
        assertEquals(200, protectedController.save("secret-pin", KioskSettings.defaults()).getStatusCode().value());
    }
}
