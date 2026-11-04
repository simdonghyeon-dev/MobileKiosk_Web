package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.dto.KioskSettings;
import com.mdkiosk.backend.service.KioskSettingsService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/settings")
public class KioskSettingsController {
    private final KioskSettingsService service;
    public KioskSettingsController(KioskSettingsService service) { this.service = service; }

    @GetMapping
    public ResponseEntity<KioskSettings> get() {
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.get());
    }

    @PutMapping
    public ResponseEntity<?> save(@RequestBody KioskSettings settings) {
        if (!settings.isValid()) return ResponseEntity.badRequest().body(Map.of("message", "설정 값을 확인해 주세요."));
        try {
            return ResponseEntity.ok(service.save(settings));
        } catch (IOException e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "서버에 설정을 저장하지 못했습니다."));
        }
    }
}
