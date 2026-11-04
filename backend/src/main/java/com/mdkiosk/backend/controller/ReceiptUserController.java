package com.mdkiosk.backend.controller;

import com.mdkiosk.backend.repository.ReceiptUserRepository;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/settings/receipt-users")
public class ReceiptUserController {
    private final ReceiptUserRepository repository;
    public ReceiptUserController(ReceiptUserRepository repository) { this.repository = repository; }

    @GetMapping
    public ResponseEntity<?> list() {
        try {
            return ResponseEntity.ok().header("Cache-Control", "no-store").body(repository.findAll());
        } catch (DataAccessException e) {
            return ResponseEntity.status(503).body(Map.of("message", "접수 담당자 목록을 불러오지 못했습니다."));
        }
    }
}
