package com.mdkiosk.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QrSession {
    @Builder.Default
    private String token = UUID.randomUUID().toString().replace("-", "");
    @Builder.Default
    private String kioskId = "";
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
    @Builder.Default
    private LocalDateTime expiresAt = LocalDateTime.now().plusMinutes(5);
    @Builder.Default
    private boolean isUsed = false;
    @Builder.Default
    private String status = "PENDING"; // PENDING, ACTIVE, COMPLETED, EXPIRED
    private String activeChartNo;
    private String activePatientName;
}
