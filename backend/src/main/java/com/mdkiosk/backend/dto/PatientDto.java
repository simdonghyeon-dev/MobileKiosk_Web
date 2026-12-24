package com.mdkiosk.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class PatientDto {
    private PatientDto() {}

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Patient {
        private String chartNo;
        private String name;
        private String juminNo;
        private String hpNo;
        private String birthDate;
        private String address;

        @JsonProperty("isNew")
        private boolean isNew;

    }

    @Data
    public static class PatientSearchRequest {
        private String token = "";
        private String searchType = "JUMIN"; // JUMIN or HP
        private String searchValue = "";
    }

    public record PatientDuplicateRequest(String token, String juminNo, String hpNo) {}

    public record PatientDuplicateResult(boolean duplicateJumin, boolean duplicatePhone) {}
}
