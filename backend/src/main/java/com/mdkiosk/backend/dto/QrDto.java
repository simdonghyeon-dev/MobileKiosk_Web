package com.mdkiosk.backend.dto;

import java.time.LocalDateTime;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class QrDto {
    private QrDto() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QrSession {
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

    @Data
    public static class QrSessionCreateRequest {
        private String kioskId = "KIOSK-01";
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QrSessionResponse {
        private boolean success;
        private String message;
        private QrSession data;
        private String mobileUrl;
    }
}
