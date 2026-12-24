package com.mdkiosk.backend.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalDateTime;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

public final class ReceiptDto {
    private ReceiptDto() {}

    public record VisitDatesRequest(String token, String chartNo) {}

    public enum DocumentType { RECEIPT, DETAILS, RECEIPT_AND_DETAILS }

    public record PrintRequest(String token, String chartNo, List<String> visitDates, DocumentType documentType) {}

    @Data
    public static class ReceiptRequest {
        private String token = "";
        private String chartNo = "";
        private String name = "";
        private String symptom = "";
    }

    @Getter
    @Setter
    public static class NewPatientReceiptRequest {
        private String token;
        private String name;
        private String juminNo;
        private String hpNo;
        private String address;
        private String addressDetail;
        private String postalCode;
        private boolean privacyAgree;
        private boolean marketingAgree;
        private String signatureBase64;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReceiptResult {
        private boolean success;
        private String message;
        private String receiptNo;
        private String waitingNum;

        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
        @Builder.Default
        private LocalDateTime receiptTime = LocalDateTime.now();
    }
}
