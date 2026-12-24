package com.mdkiosk.backend.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class PaymentDto {
    private PaymentDto() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UnpaidItem {
        private String chartNo;
        private String patientName;
        @Builder.Default
        private String date = LocalDate.now().toString();
        private String deptName;
        private int totalAmt;
        private int insuranceAmt;
        private int patientAmt;
        @Builder.Default
        private String status = "UNPAID";
    }

    @Data
    public static class PaymentRequest {
        private String token = "";
        private String chartNo = "";
        private int amount;
        private String payMethod = "CARD"; // CARD, KAKAO_PAY, TOSS
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PaymentResult {
        private boolean success;
        private String message;
        private String apprNo;
        @Builder.Default
        private String apprDate = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
        private int amount;
    }
}
