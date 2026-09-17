package com.mdkiosk.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UnpaidItem {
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
