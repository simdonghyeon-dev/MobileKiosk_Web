package com.mdkiosk.backend.dto;

import lombok.Data;

@Data
public class PatientSearchRequest {
    private String searchType = "JUMIN"; // JUMIN or HP
    private String searchValue = "";
    private String name = "";
}
