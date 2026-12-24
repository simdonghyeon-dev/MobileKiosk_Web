package com.mdkiosk.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.mdkiosk.backend.dto.KioskSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import java.io.IOException;
import javax.print.PrintServiceLookup;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.nio.file.*;

@Service
public class KioskSettingsService {
    private final ObjectMapper mapper;
    private final Path file;
    private KioskSettings settings;

    public KioskSettingsService(ObjectMapper mapper,
            @Value("${app.settings-file:${user.home}/.md-kiosk/settings.json}") String filename) throws IOException {
        this.mapper = mapper;
        this.file = Path.of(filename).toAbsolutePath();
        settings = Files.exists(file) ? mapper.readValue(file.toFile(), KioskSettings.class) : KioskSettings.defaults();
        if (settings == null || !settings.isValid()) throw new IOException("Invalid kiosk settings file: " + file);
    }

    public record Printer(String name, boolean isDefault) {}

    public List<Printer> getPrinters() {
        var defaultPrinter = PrintServiceLookup.lookupDefaultPrintService();
        String defaultName = defaultPrinter == null ? "" : defaultPrinter.getName();
        return Arrays.stream(PrintServiceLookup.lookupPrintServices(null, null))
                .map(printer -> new Printer(printer.getName(), printer.getName().equals(defaultName)))
                .distinct()
                .sorted(Comparator.comparing(Printer::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public synchronized KioskSettings get() { return settings; }

    public synchronized KioskSettings save(KioskSettings value) throws IOException {
        if (value == null || !value.isValid()) throw new IllegalArgumentException("Invalid settings");
        Files.createDirectories(file.getParent());
        Path temp = Files.createTempFile(file.getParent(), "settings-", ".tmp");
        try {
            mapper.writeValue(temp.toFile(), value);
            try {
                Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
            }
            settings = value;
            return settings;
        } finally {
            Files.deleteIfExists(temp);
        }
    }
}
