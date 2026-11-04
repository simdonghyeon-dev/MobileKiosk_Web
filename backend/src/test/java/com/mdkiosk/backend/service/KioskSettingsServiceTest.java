package com.mdkiosk.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mdkiosk.backend.dto.KioskSettings;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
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
    }
    @TempDir Path directory;

    @Test void persistsAcrossServiceRestart() throws Exception {
        String file = directory.resolve("nested/settings.json").toString();
        var service = new KioskSettingsService(new ObjectMapper(), file);
        assertEquals(KioskSettings.defaults(), service.get());
        var changed = new KioskSettings("공유 병원", "blue", "EXISTING_ONLY", "STAFF01", "STAFF02");
        service.save(changed);
        assertEquals(changed, new KioskSettingsService(new ObjectMapper(), file).get());
    }

    @Test void rejectsInvalidSettingsWithoutOverwritingSavedValue() throws Exception {
        var service = new KioskSettingsService(new ObjectMapper(), directory.resolve("settings.json").toString());
        service.save(KioskSettings.defaults());
        assertThrows(IllegalArgumentException.class, () -> service.save(
                new KioskSettings("병원", "invalid", "ALL", "STAFF01", "STAFF02")));
        assertEquals(KioskSettings.defaults(), service.get());
    }
}
