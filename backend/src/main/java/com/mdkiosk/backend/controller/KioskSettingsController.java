package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.KioskSettings;
import com.mdkiosk.backend.repository.ReceiptUserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import com.mdkiosk.backend.service.KioskSettingsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

@RestController
@RequestMapping("/api/settings")
public class KioskSettingsController {
    private final KioskSettingsService service;
    private final ReceiptUserRepository repository;
    private final String adminKey;

    public KioskSettingsController(
            KioskSettingsService service,
            ReceiptUserRepository repository,
            @Value("${app.settings-admin-key:}") String adminKey) {
        this.service = service;
        this.repository = repository;
        this.adminKey = adminKey == null ? "" : adminKey;
    }

    @GetMapping("/printers")
    public ResponseEntity<?> printers(@RequestHeader(value = "X-Admin-Key", required = false) String providedKey) {
        if (!isAuthorized(providedKey)) {
            return ResponseEntity.status(401).body(Map.of("message", "관리자 인증이 필요합니다."));
        }
        try {
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.getPrinters());
        } catch (RuntimeException e) {
            return ResponseEntity.status(503).body(Map.of("message", "서버의 프린터 목록을 불러오지 못했습니다. Windows 인쇄 서비스와 실행 계정을 확인해주세요."));
        }
    }

    @GetMapping
    public ResponseEntity<KioskSettings> get() {
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.get());
    }

    @PutMapping
    public ResponseEntity<?> save(
            @RequestHeader(value = "X-Admin-Key", required = false) String providedKey,
            @RequestBody KioskSettings settings) {
        if (!isAuthorized(providedKey)) {
            return ResponseEntity.status(401).body(Map.of("message", "관리자 인증이 필요합니다."));
        }
        if (!settings.isValid()) return ResponseEntity.badRequest().body(Map.of("message", "설정 값을 확인해 주세요."));
        try {
            return ResponseEntity.ok(service.save(settings));
        } catch (IOException e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "서버에 설정을 저장하지 못했습니다."));
        }
    }

    @GetMapping("/receipt-users")
    public ResponseEntity<?> listReceiptUsers(@RequestHeader(value = "X-Admin-Key", required = false) String providedKey) {
        if (!isAuthorized(providedKey)) {
            return ResponseEntity.status(401).body(Map.of("message", "관리자 인증이 필요합니다."));
        }
        try {
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(repository.findAll());
        } catch (DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of("message", "접수 담당자 목록을 불러오지 못했습니다."));
        }
    }

    private boolean isAuthorized(String providedKey) {
        if (adminKey == null || adminKey.isBlank()) return true;
        if (providedKey == null || providedKey.isBlank()) return false;
        return MessageDigest.isEqual(
                adminKey.trim().getBytes(StandardCharsets.UTF_8),
                providedKey.trim().getBytes(StandardCharsets.UTF_8));
    }
}
